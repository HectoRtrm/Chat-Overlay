/*
 * kick chat bağlantısı. main.js sadece şu ikisini biliyo:
 *   resolveChannel(slug)  -> { chatroomId, channelId }
 *   connectKick(opts)     -> kapatma fonksiyonu
 *
 * dikkat: kick'in websocket'i ve kick.com/api/v2 resmi api değil, haber vermeden değişebilir
 * bozulursa sadece bu dosyayı düzeltmek yetiyo. ham mesajları görmek için DEBUG_RAW=1 ile aç
 */

const DEBUG_RAW = process.env.DEBUG_RAW === '1';

const { net, BrowserWindow } = require('electron');
const fs = require('fs');
const WebSocket = require('ws');   // electron'un node'unda hazır websocket yok

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tr = (k) => k;   // main.js çeviri fonksiyonunu buraya verir
function setTranslator(fn) { tr = fn; }

function extractIds(data) {
  const chatroomId = data?.chatroom?.id;
  const channelId = data?.id;
  if (!chatroomId || !channelId) throw new Error(tr('kick.noChannel'));
  // 7tv kick emote'ları kanal sahibinin kullanıcı id'siyle çalışıyo
  const userId = data?.user_id ?? data?.user?.id ?? '';
  return { chatroomId, channelId, userId: userId ? String(userId) : '' };
}

// 1. yol: chromium'un kendi ağı (sistem proxysini kullanıyo)
async function viaNet(url) {
  const res = await net.fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// 2. yol: gizli pencere açıp yüklüyo (cloudflare kontrolünü geçebilir)
async function viaHiddenWindow(url) {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    await w.loadURL(url);
    for (let i = 0; i < 4; i++) {
      const text = await w.webContents.executeJavaScript('document.body ? document.body.innerText : ""');
      try { return JSON.parse(text); } catch { await sleep(2000); }  // doğrulama sayfası olabilir, bekle
    }
    throw new Error(tr('kick.challenge'));
  } finally {
    w.destroy();
  }
}

async function resolveChannel(slug) {
  const url = `https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`;
  const errors = [];
  for (const [name, fn] of [['net', viaNet], ['pencere', viaHiddenWindow]]) {
    try {
      return extractIds(await fn(url));
    } catch (e) {
      errors.push(`${name}: ${e.message}${e.cause?.code ? ' (' + e.cause.code + ')' : ''}`);
    }
  }
  throw new Error(tr('kick.noInfo', { errors: errors.join(' | ') }));
}

// kick'in mesaj şekli sürüme göre değişiyo, hepsini tek şekle çeviriyoruz
function normalize(ev) {
  const e = ev?.data ?? ev;
  const sender = e.sender ?? e.user ?? {};
  const identity = sender.identity ?? {};
  const text = e.content ?? e.text ?? e.message;
  if (typeof text !== 'string') return null;
  return {
    id: String(e.id ?? e.message_id ?? Math.random()),
    username: sender.username ?? sender.slug ?? e.username ?? 'anonim',
    color: identity.color ?? sender.color ?? null,
    badges: (identity.badges ?? e.badges ?? []).map((b) => b.type ?? b.name ?? b).filter(Boolean),
    text
  };
}

const KICK_JS_VERSION = 'v3';

// hangi adımda patladığı hata mesajında görünsün
async function step(name, fn) {
  try { return await fn(); }
  catch (e) {
    const code = e?.cause?.code || e?.cause?.message;
    throw new Error(`[${KICK_JS_VERSION}] ${name}: ${e.message}${code ? ' (' + code + ')' : ''}`);
  }
}

// kick'in abonelik/hediye/silme gibi olayları. adlar sürüme göre değişebilir, o yüzden gevşek eşleştiriyoz
// DEBUG_RAW=1 ile açıp ham olay adlarına bakabilirsin
function parseData(d) {
  if (typeof d !== 'string') return d ?? {};
  try { return JSON.parse(d); } catch { return {}; }
}

function handleOther({ name, data, event }, { onEvent, onDelete }) {
  const key = `${name}|${event?.type ?? ''}`.toLowerCase().replace(/[\\_.\s]/g, '');
  const d = parseData(data);
  if (key.includes('messagedeleted')) {
    const id = d.message?.id ?? d.id;
    if (id) onDelete?.({ id: String(id) });
  } else if (key.includes('userbanned')) {
    const u = d.user?.username ?? d.user?.slug;
    if (u) onDelete?.({ username: String(u) });
  } else if (key.includes('giftedsubscriptions')) {
    const count = Array.isArray(d.gifted_usernames) ? d.gifted_usernames.length : Number(d.count) || 1;
    onEvent?.({ type: 'gift', username: d.gifter_username ?? 'anonim', count });
  } else if (key.includes('subscription')) {
    onEvent?.({ type: 'sub', username: d.username ?? 'anonim', months: Number(d.months) || 1 });
  } else if (key.includes('kicksgifted')) {
    const amount = d.gift?.amount ?? d.amount;
    onEvent?.({ type: 'donation', username: d.sender?.username ?? 'anonim', amount: `${amount ?? ''} Kicks`.trim(), text: d.message ?? '' });
  } else if (key.includes('streamhost')) {
    onEvent?.({ type: 'raid', username: d.host_username ?? 'anonim', count: Number(d.number_viewers) || 0 });
  }
}

async function connectKick({ chatroomId, channelId, onMessage, onStatus, onEvent, onDelete }) {
  const kick = await step('SDK yükleme', () => import('kicksdk-js'));
  // electron'da .wasm fetch ile çekilemiyo ("fetch failed"), o yüzden dosyayı biz okuyup veriyoruz
  await step('wasm yükleme', async () => {
    const wasmPath = require.resolve('kicksdk-js/kicksdk_bg.wasm');
    await kick.init(fs.readFileSync(wasmPath));
  });

  const chat = await step('chat bağlantısı', async () => kick.connectChat({
    chatroomId: Number(chatroomId),
    channelId: Number(channelId),
    WebSocket,
    onEvent: (ev) => {
      const { event } = ev;
      if (DEBUG_RAW) console.log('[kick raw]', ev.name, JSON.stringify(event));
      if (event?.type !== 'chat_message') { handleOther(ev, { onEvent, onDelete }); return; }
      const msg = normalize(event);
      if (msg) onMessage(msg);
    },
    onError: (e) => {
      console.error('[kick]', e);
      onStatus?.({ state: 'error', text: `[${KICK_JS_VERSION}] ${tr('kick.connError', { msg: e?.message || e })}` });
    },
    onState: (s) => {
      if (DEBUG_RAW) console.log('[kick state]', s);
    }
  }));

  onStatus?.({ state: 'connected', text: `${tr('status.connected')} [${KICK_JS_VERSION}]` });
  return () => { try { chat?.close?.(); } catch {} };
}

module.exports = { resolveChannel, connectKick, handleOther, setTranslator };

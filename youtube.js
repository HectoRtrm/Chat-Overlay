/*
 * youtube canlı yayın chati
 *
 * dikkat: youtube'un anahtarsız resmi bi yolu yok, sitenin kendi kullandığı (innertube) istekleri
 * kullanıyoz. değiştirirlerse bozulabilir, bozulursa sadece bu dosyayı düzeltmek yetiyo
 *
 *   connectYouTube({ target, onMessage, onStatus }) -> kapatma fonksiyonu
 *   target: @kanaladi, kanal linki, video linki ya da 11 haneli video id
 */

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
// istek bu kadar sürede cevap vermezse hata ver, sonsuza kadar bekleme
const PAGE_TIMEOUT_MS = 12000;
const CHAT_TIMEOUT_MS = 15000;

// chati kaç ms'de bi soracağız. youtube 5-10 sn diyo ama çok geç oluyo
// çok sık sorarsan yavaşlatabilir, sorun olursa bunu büyüt
const POLL_MIN_MS = 800;
const POLL_MAX_MS = 2500;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tr = (k) => k;   // main.js çeviri fonksiyonunu buraya verir
function setTranslator(fn) { tr = fn; }

function withTimeout(promise, ms, whatKey) {
  let t;
  const timeout = new Promise((_, reject) => {
    t = setTimeout(() => reject(new Error(tr('yt.timeout', { what: tr(whatKey), sec: ms / 1000 }))), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
}

function httpError(status) {
  const e = new Error(`HTTP ${status}`);
  e.status = status;
  return e;
}

// yazılan şeyden denenecek adresleri çıkarıyo, sırayla deniyo
function watchCandidates(target) {
  const t = String(target ?? '').trim();
  if (!t) throw new Error(tr('yt.needTarget'));

  const out = [];
  const add = (u) => { if (!out.includes(u)) out.push(u); };
  const watch = (id) => `https://www.youtube.com/watch?v=${id}`;

  if (/^https?:\/\//i.test(t) || /^(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(t)) {
    let u;
    try { u = new URL(/^https?:/i.test(t) ? t : `https://${t}`); }
    catch { throw new Error(tr('yt.badLink')); }

    const v = u.searchParams.get('v');
    if (v) { add(watch(v)); return out; }
    const m = /^\/(?:live|embed|shorts)\/([\w-]{11})/.exec(u.pathname);
    if (m) { add(watch(m[1])); return out; }
    if (u.hostname === 'youtu.be' && /^\/[\w-]{11}/.test(u.pathname)) { add(watch(u.pathname.slice(1, 12))); return out; }
    const ch = /^\/(@[^/?#]+|channel\/[\w-]+|c\/[^/?#]+|user\/[^/?#]+)/.exec(u.pathname);
    if (ch) { add(`https://www.youtube.com/${ch[1]}/live`); return out; }
    throw new Error(tr('yt.badLink'));
  }

  const handle = t.replace(/^@/, '');
  // boşluklu ya da özel karakterli adlar adres olamaz, onları loadInfo'da aramayla buluyoruz
  if (!/^[\p{L}\p{N}._-]+$/u.test(handle)) return out;

  // 11 harfli kanal adı video id sanılmasın diye id'yi sadece @ yoksa deniyoruz
  // 404 gelirse kanal adı olarak devam
  if (!t.startsWith('@') && /^[\w-]{11}$/.test(t)) add(watch(t));
  const h = encodeURIComponent(handle);
  add(`https://www.youtube.com/@${h}/live`);
  add(`https://www.youtube.com/c/${h}/live`);
  add(`https://www.youtube.com/user/${h}/live`);
  return out;
}

function toWatchUrl(target) { return watchCandidates(target)[0]; }

async function getText(url, what = 'yt.what.page') {
  const { net } = require('electron');
  return withTimeout((async () => {
    const res = await net.fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'tr,en;q=0.8' } });
    if (!res.ok) throw httpError(res.status);
    return res.text();
  })(), PAGE_TIMEOUT_MS, what);
}

// chat görünümü tokenları: canlı sohbet (filtresiz, hızlı) ve top chat (ilk sürümde çalışan)
function pickContinuations(chat) {
  const items = chat?.header?.liveChatHeaderRenderer?.viewSelector?.sortFilterSubMenuRenderer?.subMenuItems ?? [];
  const tok = (i) => i?.continuation?.reloadContinuationData?.continuation;
  const liveItem =
    items.find((i) => /live|canl/i.test(i?.title ?? '') && tok(i)) ??
    (items.length > 1 ? items.filter(tok).at(-1) : null);
  const top = chat.continuations?.[0]?.reloadContinuationData?.continuation ?? null;
  return { live: tok(liveItem) ?? null, top };
}

// sayfadan chatin başlangıç bilgisini alıyo
function readPage(html) {
  const key = /"INNERTUBE_API_KEY":"([^"]+)"/.exec(html)?.[1];
  const version = /"INNERTUBE_CONTEXT_CLIENT_VERSION":"([^"]+)"/.exec(html)?.[1] ?? '2.20240101.00.00';
  const raw = /ytInitialData\s*=\s*(\{.+?\});\s*<\/script>/s.exec(html)?.[1];
  if (!key || !raw) throw new Error(tr('yt.pageUnreadable'));
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error(tr('yt.dataParse')); }
  const chat = data?.contents?.twoColumnWatchNextResults?.conversationBar?.liveChatRenderer;
  if (!chat) throw new Error(tr('yt.noLive'));
  if (chat.isReplay) throw new Error(tr('yt.ended'));
  const { live, top } = pickContinuations(chat);
  const continuation = live ?? top;
  if (!continuation) throw new Error(tr('yt.noChatInfo'));
  // canlı görünüm olmazsa eskisine dön
  return { key, version, continuation, fallback: live && top && live !== top ? top : null };
}

// "Ahmet ✨ Oyun TV" ile "ahmetoyuntv" aynı sayılsın diye
const norm = (x) => String(x ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// json içinde o anahtarı taşıyan her şeyi toplar
function collect(node, key, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { for (const n of node) collect(n, key, out); return out; }
  if (node[key]) out.push(node[key]);
  for (const v of Object.values(node)) if (v && typeof v === 'object') collect(v, key, out);
  return out;
}

// youtube'da kanal arar, adı en çok tutanın /live adresini verir (yoksa null)
async function searchChannelLive(name) {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(name)}&sp=EgIQAg%253D%253D`;   // sp: sadece kanallar
  const html = await getText(url, 'yt.what.search');
  const raw = /ytInitialData\s*=\s*(\{.+?\});\s*<\/script>/s.exec(html)?.[1];
  if (!raw) return null;
  let data;
  try { data = JSON.parse(raw); } catch { return null; }

  const channels = collect(data, 'channelRenderer').map((c) => ({
    title: c.title?.simpleText ?? c.title?.runs?.map((r) => r.text).join('') ?? '',
    path: c.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl
      ?? (c.channelId ? `/channel/${c.channelId}` : null)
  })).filter((c) => c.path && /^\/(@|channel\/)/.test(c.path));

  const want = norm(name);
  if (!want) return null;
  // yanlış kanala bağlanmayalım diye önce tam eşleşme, sonra içeren
  const hit = channels.find((c) => norm(c.title) === want)
    ?? channels.find((c) => norm(c.title).includes(want) || (norm(c.title).length > 2 && want.includes(norm(c.title))));
  return hit ? { url: `https://www.youtube.com${hit.path}/live`, title: hit.title } : null;
}

// adresleri sırayla dener, 404 olursa ya da özel karakter varsa aramaya geçer
async function loadInfo(target, say = () => {}) {
  const name = String(target ?? '').trim().replace(/^@/, '');
  const isLink = /^https?:\/\//i.test(name) || /^(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(name);
  let notFound = false;

  for (const url of watchCandidates(target)) {
    try {
      say(tr('yt.openingPage'));
      return readPage(await getText(url));
    } catch (e) {
      if (e.status === 404) { notFound = true; continue; }
      if (e.status) throw new Error(tr('yt.pageHttp', { status: e.status }));
      throw e;
    }
  }

  if (!isLink) {
    let found = null;
    say(tr('yt.searching', { name }));
    try { found = await searchChannelLive(name); }
    catch (e) { if (e.status) throw new Error(tr('yt.searchHttp', { status: e.status })); throw e; }
    if (found) {
      say(tr('yt.found', { title: found.title }));
      try { return readPage(await getText(found.url)); }
      catch (e) {
        if (e.status === 404) throw new Error(tr('yt.found404', { title: found.title }));
        if (!e.status) throw new Error(tr('yt.foundErr', { title: found.title, msg: e.message }));
        throw new Error(tr('yt.pageHttp', { status: e.status }));
      }
    }
  }
  throw new Error(
    notFound || !isLink
      ? tr('yt.notFoundChannel', { name: String(target).trim() })
      : tr('yt.noAddress')
  );
}

function cleanName(s) { return String(s).replace(/[\[\]:]/g, '').trim() || 'emoji'; }

function runsToText(runs = []) {
  return runs.map((run) => {
    if (typeof run.text === 'string') return run.text;
    const em = run.emoji;
    if (!em) return '';
    if (em.isCustomEmoji) {
      const url = em.image?.thumbnails?.[0]?.url;
      return url ? `[ytemote:${encodeURIComponent(url)}:${cleanName(em.shortcuts?.[0] ?? 'emoji')}]` : cleanName(em.shortcuts?.[0] ?? '');
    }
    return em.emojiId || '';       // normal emojide emojiId karakterin kendisi
  }).join('');
}

function badgesOf(list = []) {
  const out = [];
  for (const b of list) {
    const r = b.liveChatAuthorBadgeRenderer;
    if (!r) continue;
    if (r.icon?.iconType === 'OWNER') out.push('broadcaster');
    else if (r.icon?.iconType === 'MODERATOR') out.push('moderator');
    else if (r.customThumbnail) out.push('subscriber');    // kanal üyesi
  }
  return out;
}

function toMessage(action) {
  const item = action?.addChatItemAction?.item;
  const r = item?.liveChatTextMessageRenderer ?? item?.liveChatPaidMessageRenderer;
  if (!r) return null;
  const text = runsToText(r.message?.runs);
  if (!text) return null;
  return {
    id: String(r.id ?? Math.random()),
    authorId: r.authorExternalChannelId ?? null,
    username: r.authorName?.simpleText ?? 'anonim',
    color: null,
    badges: badgesOf(r.authorBadges),
    text
  };
}

// süper chat, üyelik ve üyelik hediyesi bildirimleri (ilgisizse null)
function toEvent(action) {
  const item = action?.addChatItemAction?.item;
  if (!item) return null;
  const paid = item.liveChatPaidMessageRenderer ?? item.liveChatPaidStickerRenderer;
  if (paid) {
    return {
      id: String(paid.id ?? Math.random()), type: 'donation',
      username: paid.authorName?.simpleText ?? 'anonim',
      amount: paid.purchaseAmountText?.simpleText ?? '',
      text: runsToText(paid.message?.runs)
    };
  }
  const member = item.liveChatMembershipItemRenderer;
  if (member) {
    return { id: String(member.id ?? Math.random()), type: 'member', username: member.authorName?.simpleText ?? 'anonim' };
  }
  const gift = item.liveChatSponsorshipsGiftPurchaseAnnouncementRenderer;
  if (gift) {
    const h = gift.header?.liveChatSponsorshipsHeaderRenderer;
    const line = (h?.primaryText?.runs ?? []).map((x) => x.text ?? '').join('');
    return {
      id: String(gift.id ?? Math.random()), type: 'memberGift',
      username: h?.authorName?.simpleText ?? gift.authorName?.simpleText ?? 'anonim',
      count: Number(/\d+/.exec(line)?.[0]) || 1
    };
  }
  return null;
}

// silinen mesaj ya da banlanan yazar
function toDelete(action) {
  const id = action?.removeChatItemAction?.targetItemId;
  if (id) return { id: String(id) };
  const by = action?.removeChatItemByAuthorAction?.externalChannelId ?? action?.markChatItemsByAuthorAsDeletedAction?.externalChannelId;
  return by ? { authorId: String(by) } : null;
}

function connectYouTube({ target, onMessage, onStatus, onEvent, onDelete }) {
  let closed = false;
  const timers = new Set();
  const say = (text) => { if (!closed) onStatus?.({ state: 'connecting', text }); };

  // mesajları aralığa yayıyoruz yoksa hepsi bi anda geliyo
  const emitSpread = (msgs, spanMs) => {
    const gap = Math.min(300, spanMs / Math.max(msgs.length, 1));
    msgs.forEach((m, i) => {
      if (i === 0) { onMessage(m); return; }
      const t = setTimeout(() => { timers.delete(t); if (!closed) onMessage(m); }, i * gap);
      timers.add(t);
    });
  };

  (async () => {
    try {
      const { net } = require('electron');
      let info = await loadInfo(target, say);
      if (closed) return;
      onStatus?.({ state: 'connected', text: tr('status.connected') });

      let useFallback = false;           // canlı görünüm 400 verirse true oluyo
      const startToken = () => (useFallback && info.fallback) || info.continuation;
      let continuation = startToken();
      let first = true;                  // ilk cevaptaki eski mesajları gösterme
      let failures = 0;
      let reloads = 0;
      const seen = new Set();

      while (!closed) {
        let json;
        try {
          json = await withTimeout((async () => {
            const res = await net.fetch(`https://www.youtube.com/youtubei/v1/live_chat/get_live_chat?key=${info.key}&prettyPrint=false`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
              body: JSON.stringify({
                context: { client: { clientName: 'WEB', clientVersion: info.version, hl: 'tr', gl: 'TR' } },
                continuation
              })
            });
            if (!res.ok) throw httpError(res.status);
            return res.json();
          })(), CHAT_TIMEOUT_MS, 'yt.what.chat');
          failures = 0;
        } catch (e) {
          if (closed) return;
          // canlı görünüm tokenı reddedildi, varsayılana geç
          if (e.status === 400 && !useFallback && info.fallback) {
            console.warn('[youtube] canlı görünüm 400 verdi, varsayılan chat görünümüne geçiliyor');
            useFallback = true;
            continuation = startToken();
            first = true;
            failures = 0;
            continue;
          }
          if (++failures >= 3) {
            // token bayatlamış olabilir, sayfayı tekrar okuyup yenisini al
            if (reloads >= 3) throw new Error(tr('yt.dropped', { msg: e.message, fallback: useFallback ? tr('yt.fallbackView') : '' }));
            reloads++;
            failures = 0;
            info = await loadInfo(target, say);
            continuation = startToken();
            first = true;
            continue;
          }
          await sleep(1500);
          continue;
        }
        if (closed) return;
        reloads = 0;

        const lc = json?.continuationContents?.liveChatContinuation;
        const next = lc?.continuations?.[0];
        const cont = next?.invalidationContinuationData ?? next?.timedContinuationData ?? next?.reloadContinuationData;
        if (!lc || !cont?.continuation) {
          onStatus?.({ state: 'error', text: tr('yt.chatClosed') });
          return;
        }
        continuation = cont.continuation;

        const wait = Math.min(POLL_MAX_MS, Math.max(POLL_MIN_MS, Number(cont.timeoutMs) || 2000));

        const batch = [];
        for (const action of lc.actions ?? []) {
          if (!first) {
            const del = toDelete(action);
            if (del) { onDelete?.(del); continue; }
          }
          const ev = toEvent(action);
          if (ev && !seen.has('e' + ev.id)) {
            seen.add('e' + ev.id);
            if (!first) onEvent?.(ev);
          }
          const msg = toMessage(action);
          if (!msg || seen.has(msg.id)) continue;
          seen.add(msg.id);
          if (seen.size > 500) seen.delete(seen.values().next().value);
          if (!first) batch.push(msg);
        }
        first = false;
        if (batch.length) emitSpread(batch, wait);
        await sleep(wait);
      }
    } catch (e) {
      console.error('[youtube]', e);
      if (!closed) onStatus?.({ state: 'error', text: e.message });
    }
  })();

  return () => { closed = true; for (const t of timers) clearTimeout(t); timers.clear(); };
}

module.exports = { connectYouTube, toWatchUrl, watchCandidates, readPage, toMessage, toEvent, toDelete, runsToText, setTranslator };

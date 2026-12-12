/*
 * x (twitter) canlı yayın chat bağlantısı
 *
 * dikkat: x'in resmi bi chat apisi yok. x canlı yayınları eski periscope altyapısını kullanıyo,
 * burdaki bağlantı onun herkese açık (girişsiz) uçlarını kullanıyo. x değiştirirse bozulabilir
 * kullanıcı adından yayını bulmak için giriş lazım, o yüzden yayın linki istiyoruz:
 *   https://x.com/i/broadcasts/1AbCdEfGhIjKl   (ya da sadece sondaki id)
 *
 *   connectX({ channel, onMessage, onStatus }) -> kapatma fonksiyonu
 */

const API = 'https://proxsee.pscp.tv/api/v2';
const RETRY_MS = 20000;
let tr = (k) => k;   // main.js çeviri fonksiyonunu buraya verir
function setTranslator(fn) { tr = fn; }

// link, twitter.com linki ya da çıplak id -> yayın id'si
function parseBroadcastId(input) {
  const s = String(input || '').trim();
  const m = /\/broadcasts\/([A-Za-z0-9_-]{8,32})/.exec(s);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{8,32}$/.test(s)) return s;
  return null;
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function toMessage(raw) {
  let outer;
  try { outer = JSON.parse(raw); } catch { return null; }
  if (outer.kind !== 1 || typeof outer.payload !== 'string') return null;
  let payload;
  try { payload = JSON.parse(outer.payload); } catch { return null; }
  if (payload.kind !== 1 || typeof payload.body !== 'string') return null;   // 1 = chat mesajı
  let body;
  try { body = JSON.parse(payload.body); } catch { return null; }
  const text = typeof body.body === 'string' ? body.body.trim() : '';
  if (!text) return null;
  const sender = payload.sender || {};
  return {
    id: String(body.uuid || payload.timestamp || Math.random()),
    username: sender.display_name || body.displayName || sender.username || body.username || 'anonim',
    color: null,
    badges: [],
    text
  };
}

function connectX({ channel, onMessage, onStatus }) {
  const broadcastId = parseBroadcastId(channel);
  if (!broadcastId) {
    throw new Error(tr('x.needLink'));
  }
  const WebSocket = require('ws');
  let closed = false;
  let timer = null;
  let ws = null;

  const tekrarDene = (mesaj) => {
    if (closed) return;
    onStatus?.({ state: 'connecting', text: mesaj });
    clearTimeout(timer);
    timer = setTimeout(open, RETRY_MS);
  };

  const open = async () => {
    if (closed) return;
    onStatus?.({ state: 'connecting', text: tr('x.connecting') });
    try {
      // 1) yayının chat anahtarını al
      const video = await (await fetch(`${API}/accessVideoPublic?broadcast_id=${encodeURIComponent(broadcastId)}`)).json();
      if (!video.chatToken) return tekrarDene(tr('x.notFound'));
      // 2) chat sunucusunun adresini ve odayı al
      const chat = await postJson(`${API}/accessChatPublic`, { chat_token: video.chatToken });
      if (!chat.endpoint || !chat.access_token || !chat.room_id) throw new Error(tr('x.noChatInfo'));

      const url = chat.endpoint.replace(/^http/, 'ws') + '/chatapi/v1/chatnow';
      ws = new WebSocket(url, { origin: 'https://x.com' });
      ws.on('open', () => {
        // önce giriş, sonra odaya katıl
        ws.send(JSON.stringify({ payload: JSON.stringify({ access_token: chat.access_token }), kind: 3 }));
        ws.send(JSON.stringify({
          payload: JSON.stringify({ body: JSON.stringify({ room: chat.room_id }), kind: 1 }),
          kind: 2
        }));
        onStatus?.({ state: 'connected', text: tr('status.connected') });
      });
      ws.on('message', (data) => {
        const msg = toMessage(data.toString());
        if (msg) onMessage(msg);
      });
      ws.on('error', (e) => console.error('x hata:', e?.message || e));
      ws.on('close', () => tekrarDene(tr('x.lost')));
    } catch (e) {
      tekrarDene(tr('x.failed', { msg: e?.message || tr('x.unknownError') }));
    }
  };

  open();

  return () => {
    closed = true;
    clearTimeout(timer);
    try { ws?.close(); } catch {}
  };
}

module.exports = { connectX, parseBroadcastId, toMessage, setTranslator };

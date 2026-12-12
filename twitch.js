/*
 * twitch chat bağlantısı. giriş yapmadan anonim (justinfan) olarak irc'ye bağlanıyo
 * token ya da api anahtarı lazım değil, sadece okuyo mesaj yazamaz
 *
 *   connectTwitch({ channel, onMessage, onStatus }) -> kapatma fonksiyonu
 */

const TWITCH_URL = 'wss://irc-ws.chat.twitch.tv:443';
let tr = (k) => k;   // main.js çeviri fonksiyonunu buraya verir
function setTranslator(fn) { tr = fn; }

function unescapeTag(v) {
  return v.replace(/\\(.)/g, (_, c) => ({ s: ' ', ':': ';', r: '\r', n: '\n', '\\': '\\' }[c] ?? c));
}

// "@tags :prefix COMMAND params :trailing" satırını parçalıyo
function parseLine(line) {
  let rest = line;
  const tags = {};
  if (rest.startsWith('@')) {
    const sp = rest.indexOf(' ');
    for (const part of rest.slice(1, sp).split(';')) {
      const eq = part.indexOf('=');
      if (eq < 0) tags[part] = '';
      else tags[part.slice(0, eq)] = unescapeTag(part.slice(eq + 1));
    }
    rest = rest.slice(sp + 1);
  }
  let prefix = '';
  if (rest.startsWith(':')) {
    const sp = rest.indexOf(' ');
    prefix = rest.slice(1, sp);
    rest = rest.slice(sp + 1);
  }
  let trailing = null;
  const t = rest.indexOf(' :');
  if (t >= 0) { trailing = rest.slice(t + 2); rest = rest.slice(0, t); }
  const [command, ...params] = rest.split(' ');
  return { tags, prefix, command, params, trailing };
}

// emotes=25:0-4,12-16/1902:6-10 -> mesajdaki yerleri [twemote:id:isim] yapıyo
function applyEmotes(text, emotesTag) {
  if (!emotesTag) return text;
  const ranges = [];
  for (const group of emotesTag.split('/')) {
    const [id, positions] = group.split(':');
    if (!id || !positions) continue;
    for (const p of positions.split(',')) {
      const [s, e] = p.split('-').map(Number);
      if (Number.isInteger(s) && Number.isInteger(e)) ranges.push({ id, start: s, end: e });
    }
  }
  ranges.sort((a, b) => a.start - b.start);
  const chars = Array.from(text);      // twitch konumları karakter sayıyo
  let out = '';
  let pos = 0;
  for (const r of ranges) {
    if (r.start < pos || r.end >= chars.length) continue;
    out += chars.slice(pos, r.start).join('');
    const name = chars.slice(r.start, r.end + 1).join('').replace(/[\[\]]/g, '');
    out += `[twemote:${r.id}:${name}]`;
    pos = r.end + 1;
  }
  return out + chars.slice(pos).join('');
}

function toMessage({ tags, prefix, trailing }) {
  let text = trailing ?? '';
  const action = /^\u0001ACTION (.*?)\u0001?$/.exec(text);
  if (action) text = action[1];
  if (!text) return null;
  return {
    id: tags.id || String(Math.random()),
    authorId: tags['user-id'] || null,
    username: tags['display-name'] || prefix.split('!')[0] || 'anonim',
    color: /^#[0-9a-f]{6}$/i.test(tags.color || '') ? tags.color : null,
    badges: (tags.badges || '').split(',').filter(Boolean).map((b) => b.split('/')[0]),
    text: applyEmotes(text, tags.emotes)
  };
}

// abonelik, hediye, baskın gibi USERNOTICE satırlarını bildirime çeviriyo (ilgisizse null)
function toEvent({ tags, prefix, trailing }) {
  const user = tags['display-name'] || tags.login || prefix.split('!')[0] || 'anonim';
  switch (tags['msg-id']) {
    case 'sub':
    case 'resub':
      return { type: 'sub', username: user, months: Number(tags['msg-param-cumulative-months']) || 1, text: trailing || '' };
    case 'submysterygift':
      return { type: 'gift', username: user, count: Number(tags['msg-param-mass-gift-count']) || 1 };
    case 'subgift':
    case 'anonsubgift':
      // toplu hediyede her alıcı için ayrıca satır geliyo, onları göstermiyoruz (zaten toplu bildirim var)
      if (tags['msg-param-community-gift-id']) return null;
      return { type: 'gift', username: user, count: 1 };
    case 'raid':
      return { type: 'raid', username: tags['msg-param-displayName'] || user, count: Number(tags['msg-param-viewerCount']) || 0 };
    default:
      return null;
  }
}

function connectTwitch({ channel, onMessage, onStatus, onEvent, onDelete, onRoom }) {
  if (!/^[a-z0-9_]{1,25}$/.test(channel)) throw new Error(tr('tw.badName'));
  const WebSocket = require('ws');     // electron'un node'unda hazır websocket yok
  let ws = null;
  let closed = false;
  let retry = 0;
  let timer = null;
  let roomSent = false;
  // 7tv/bttv/ffz kanal emote'ları için kanalın sayısal id'si lazım, mesaj etiketlerinden alıyoz
  const room = (tags) => { if (!roomSent && tags['room-id']) { roomSent = true; onRoom?.(tags['room-id']); } };

  const open = () => {
    ws = new WebSocket(TWITCH_URL);
    ws.on('open', () => {
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send('PASS SCHMOOPIIE');
      ws.send(`NICK justinfan${10000 + Math.floor(Math.random() * 80000)}`);
      ws.send(`JOIN #${channel}`);
    });
    ws.on('message', (data) => {
      for (const line of data.toString().split('\r\n')) {
        if (!line) continue;
        const m = parseLine(line);
        switch (m.command) {
          case 'PING': ws.send(`PONG :${m.trailing ?? 'tmi.twitch.tv'}`); break;
          case '366': retry = 0; onStatus?.({ state: 'connected', text: tr('status.connected') }); break;
          case 'PRIVMSG': {
            room(m.tags);
            const msg = toMessage(m);
            if (!msg) break;
            onMessage(msg);
            const bits = Number(m.tags.bits);
            if (bits > 0) onEvent?.({ type: 'bits', username: msg.username, count: bits, text: msg.text });
            break;
          }
          case 'ROOMSTATE': room(m.tags); break;
          case 'USERNOTICE': { room(m.tags); const ev = toEvent(m); if (ev) onEvent?.(ev); break; }
          case 'CLEARMSG': if (m.tags['target-msg-id']) onDelete?.({ id: m.tags['target-msg-id'] }); break;
          case 'CLEARCHAT':
            // kullanıcı adı varsa ban/timeout, yoksa tüm chat temizlendi
            if (m.trailing) onDelete?.({ username: m.trailing }); else onDelete?.({ all: true });
            break;
          case 'RECONNECT': ws.close(); break;
          case 'NOTICE': onStatus?.({ state: 'error', text: m.trailing || tr('tw.notice') }); break;
        }
      }
    });
    ws.on('error', (e) => onStatus?.({ state: 'error', text: tr('tw.error', { msg: e.message }) }));
    ws.on('close', () => {
      if (closed) return;
      retry++;
      onStatus?.({ state: 'connecting', text: tr('tw.lost') });
      timer = setTimeout(open, Math.min(30000, 1000 * 2 ** Math.min(retry, 5)));
    });
  };

  open();
  return () => { closed = true; clearTimeout(timer); try { ws?.close(); } catch {} };
}

module.exports = { connectTwitch, parseLine, applyEmotes, toMessage, toEvent, setTranslator };

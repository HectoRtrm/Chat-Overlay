const chatEl = document.getElementById('chat');
const statusEl = document.getElementById('status');
const panel = document.getElementById('panel');
const root = document.documentElement;
const OBS = !!window.OBS_MODE;     // obs tarayıcı kaynağında mı çalışıyoz

let cfg = null;
let editMode = false;
let emoteMaps = { global: {}, twitch: {}, kick: {} };

const t = (key, vars) => I18N.t(cfg?.lang || 'tr', key, vars);

const EMOTE_RE = /\[(emote|twemote|ytemote):([^:\]]+):([^\]]+)\]/g;
const THIRD_PARTY_HOSTS = new Set(['cdn.7tv.app', 'cdn.betterttv.net', 'cdn.frankerfacez.com']);

// emote adresini sadece bildiğimiz sitelerden alıyoz, chate sahte etiket yazanlar olmasın
function emoteUrl(kind, id) {
  if (kind === 'emote') return /^\d+$/.test(id) ? `https://files.kick.com/emotes/${id}/fullsize` : null;
  if (kind === 'twemote') return /^[\w-]+$/.test(id) ? `https://static-cdn.jtvnw.net/emoticons/v2/${id}/default/dark/2.0` : null;
  try {
    const u = new URL(decodeURIComponent(id));
    const okHost = /(^|\.)(ggpht\.com|googleusercontent\.com)$/.test(u.hostname) || u.hostname === 'www.gstatic.com';
    return u.protocol === 'https:' && okHost ? u.href : null;
  } catch { return null; }
}

function thirdPartyUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && THIRD_PARTY_HOSTS.has(u.hostname) ? u.href : null;
  } catch { return null; }
}

const PLATFORMS = ['kick', 'twitch', 'youtube', 'x'];
const PLATFORM_NAMES = { kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube', x: 'X' };
const statuses = {};   // her platformun son durumu

// bağlı olanı yazmıyoruz, sorun varsa platformun adıyla yazıyoruz
function renderStatus() {
  statusEl.textContent = PLATFORMS
    .filter((p) => statuses[p] && !['connected', 'off'].includes(statuses[p].state) && statuses[p].text)
    .map((p) => `${PLATFORM_NAMES[p]}: ${statuses[p].text}`)
    .join('\n');
}

function applyStyle() {
  root.style.setProperty('--fs', cfg.fontSize + 'px');
  chatEl.style.opacity = cfg.opacity;
}

// arayüzdeki sabit yazıları seçili dile çevir
function applyLang() {
  root.lang = cfg.lang;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-ph]')) el.placeholder = t(el.dataset.i18nPh);
  refreshProfiles();
  renderObs(lastObs);
}

// ---- mesajları çizme (innerHTML yok, hepsi textContent) ----
// düz yazıdaki kelimeleri 7tv/bttv/ffz emote'larıyla değiştir
function appendWithThirdParty(parent, text, platform) {
  if (!cfg.show3pEmotes) { parent.append(text); return; }
  const own = emoteMaps[platform] || {};
  for (const part of text.split(/(\s+)/)) {
    const e = !part || /^\s+$/.test(part) ? null : (Object.hasOwn(own, part) ? own[part] : (Object.hasOwn(emoteMaps.global, part) ? emoteMaps.global[part] : null));
    const url = e && thirdPartyUrl(e.u);
    if (!url) { if (part) parent.append(part); continue; }
    const img = document.createElement('img');
    img.className = e.z ? 'emote zw' : 'emote';
    img.alt = part;
    img.src = url;
    parent.append(img);
  }
}

function renderText(parent, text, platform) {
  let last = 0, m;
  EMOTE_RE.lastIndex = 0;
  while ((m = EMOTE_RE.exec(text))) {
    if (m.index > last) appendWithThirdParty(parent, text.slice(last, m.index), platform);
    const url = emoteUrl(m[1], m[2]);
    if (url) {
      const img = document.createElement('img');
      img.className = 'emote';
      img.alt = m[3];
      img.src = url;
      parent.append(img);
    } else {
      parent.append(m[3]);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) appendWithThirdParty(parent, text.slice(last), platform);
}

const lower = (s) => String(s ?? '').toLowerCase();
const plainText = (text) => text.replace(EMOTE_RE, '');

function shouldHide(msg) {
  if (cfg.hideCommands && msg.text.trim().startsWith('!')) return true;
  const user = lower(msg.username);
  if (cfg.hideBots && cfg.bots.includes(user)) return true;
  if ((cfg.blockedUsers || []).some((u) => lower(u).replace(/^@/, '') === user)) return true;
  const body = lower(plainText(msg.text));
  if ((cfg.blockedWords || []).some((w) => w && body.includes(lower(w)))) return true;
  return false;
}

function isHighlighted(msg) {
  const body = lower(plainText(msg.text));
  return (cfg.highlightWords || []).some((w) => w && body.includes(lower(w)));
}

// ---- sesli okuma (obs sayfasında okumaz, yoksa iki kere duyarsın) ----
let ttsPending = 0;
function speak(text) {
  if (OBS || !cfg || cfg.ttsMode === 'off' || !('speechSynthesis' in window)) return;
  if (ttsPending >= 5) return;     // kuyruk birikip geriden gelmesin, yeni mesajı atla
  const clean = text.replace(/https?:\/\/\S+/g, ' link ').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!clean) return;
  const u = new SpeechSynthesisUtterance(clean);
  u.volume = cfg.ttsVolume / 100;
  u.rate = cfg.ttsRate / 100;
  u.lang = cfg.lang === 'en' ? 'en-US' : 'tr-TR';
  ttsPending++;
  u.onend = u.onerror = () => { ttsPending = Math.max(0, ttsPending - 1); };
  window.speechSynthesis.speak(u);
}

// kaybolma zamanlayıcısı ve satır sınırı ortak
function place(el, lifeMs) {
  chatEl.append(el);
  while (chatEl.children.length > cfg.maxMessages) chatEl.firstElementChild.remove();
  if (cfg.fadeSeconds > 0) {
    setTimeout(() => {
      if (editMode) return;               // düzenlerken kaybolmasın
      el.classList.add('out');
      setTimeout(() => el.remove(), 650);
    }, lifeMs ?? cfg.fadeSeconds * 1000);
  }
}

function addMessage(msg) {
  if (shouldHide(msg)) return;

  const el = document.createElement('div');
  el.className = 'msg';
  el.dataset.platform = msg.platform;
  el.dataset.mid = msg.id ?? '';
  el.dataset.user = lower(msg.username);
  el.dataset.aid = msg.authorId ?? '';
  if (msg.badges.some((b) => /moderator|broadcaster/i.test(b))) el.classList.add('mod');
  if (msg.badges.some((b) => /subscriber|sub_gifter|founder|og/i.test(b))) el.classList.add('sub');
  // kanal adlarından biri @ ile etiketlendiyse vurgula
  const kucuk = lower(msg.text);
  let highlighted = isHighlighted(msg);
  for (const c of Object.values(cfg.channels || {})) {
    const ad = lower(c).replace(/^@/, '');
    if (ad && kucuk.includes('@' + ad)) { el.classList.add('mention'); highlighted = true; }
  }
  if (highlighted) el.classList.add('hl');

  if (cfg.showPlatformIcon && PLATFORMS.includes(msg.platform)) {
    const icon = document.createElement('img');
    icon.className = 'plat';
    icon.src = `icons/${msg.platform}.svg`;   // sadece listedeki isimler geçer, başka bi şey yazılamaz
    icon.alt = PLATFORM_NAMES[msg.platform];
    el.append(icon);
  }
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = msg.username;
  if (msg.color) name.style.color = msg.color;
  el.append(name);
  renderText(el, msg.text, msg.platform);
  place(el);

  if (cfg.ttsMode === 'all' || (cfg.ttsMode === 'highlight' && highlighted)) {
    speak(`${msg.username}. ${plainText(msg.text)}`);
  }
}

// ---- bildirimler (abonelik, hediye, baskın, bits, bağış, üyelik) ----
const ALERT_ICONS = { sub: '⭐', gift: '🎁', memberGift: '🎁', raid: '⚔️', bits: '💎', donation: '💰', member: '🌟' };

function alertLine(ev) {
  const user = ev.username || '?';
  switch (ev.type) {
    case 'sub': return ev.months > 1 ? t('alert.resub', { user, months: ev.months }) : t('alert.sub', { user });
    case 'gift': return t('alert.gift', { user, count: ev.count ?? 1 });
    case 'memberGift': return t('alert.memberGift', { user, count: ev.count ?? 1 });
    case 'raid': return t('alert.raid', { user, count: ev.count ?? 0 });
    case 'bits': return t('alert.bits', { user, count: ev.count ?? 0 });
    case 'donation': return t('alert.donation', { user, amount: ev.amount || '' }).replace(/\s+/g, ' ').trim();
    case 'member': return t('alert.member', { user });
    default: return null;
  }
}

function addAlert(ev) {
  if (!cfg.showAlerts || !ALERT_ICONS[ev.type]) return;
  const line = alertLine(ev);
  if (!line) return;

  const el = document.createElement('div');
  el.className = `msg alert alert-${ev.type}`;
  if (cfg.showPlatformIcon && PLATFORMS.includes(ev.platform)) {
    const icon = document.createElement('img');
    icon.className = 'plat';
    icon.src = `icons/${ev.platform}.svg`;
    icon.alt = PLATFORM_NAMES[ev.platform];
    el.append(icon);
  }
  const main = document.createElement('span');
  main.className = 'alert-text';
  main.textContent = `${ALERT_ICONS[ev.type]} ${line}`;
  el.append(main);
  if (ev.text) {
    const extra = document.createElement('span');
    extra.className = 'alert-extra';
    renderText(extra, String(ev.text).slice(0, 300), ev.platform);
    el.append(extra);
  }
  // bildirim mesajdan biraz uzun kalsın
  place(el, cfg.fadeSeconds > 0 ? Math.max(cfg.fadeSeconds * 1500, 15000) : undefined);

  if (cfg.ttsMode === 'all' || cfg.ttsMode === 'alerts') speak(line);
}

// ---- silinen / banlanan mesajlar ----
function removeMessages(d) {
  for (const el of [...chatEl.children]) {
    if (el.classList.contains('alert') || el.dataset.platform !== d.platform) continue;
    const hit = d.all
      || (d.id && el.dataset.mid === String(d.id))
      || (d.authorId && el.dataset.aid === String(d.authorId))
      || (d.username && el.dataset.user === lower(d.username));
    if (!hit) continue;
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }
}

// ---- ayar paneli ----
// slider çekilirken istekler üst üste binip takılıyodu
// bi istek bitmeden yenisini yollamıyoruz, sadece en son değeri tutuyoruz
function makeSender(key) {
  let busy = false;
  let waiting = null;
  const send = async (value) => {
    if (busy) { waiting = value; return; }
    busy = true;
    cfg = await window.overlay.setConfig({ [key]: value });
    busy = false;
    if (waiting !== null) {
      const v = waiting;
      waiting = null;
      send(v);
    }
  };
  return send;
}

const refreshers = [];   // profil yüklenince ya da dil değişince kontrolleri tazelemek için

function bindRange(id, key, fmt = (v) => v, scale = 1) {
  const input = document.getElementById(id);
  const out = input.parentElement.querySelector('output');
  const sender = makeSender(key);
  const value = () => (key === 'width' || key === 'height' ? cfg.bounds[key] : cfg[key]);
  const refresh = () => { input.value = (value() ?? input.min) * scale; out.textContent = fmt(input.value); };
  refresh();
  refreshers.push(refresh);
  // genişlik ve yükseklikte pencereyi her kıpırdamada boyutlandırmak şeffaf pencerede takıyo
  // o yüzden sadece slider bırakılınca uyguluyoruz, çekerken sayı değişiyo
  if (key === 'width' || key === 'height') {
    input.addEventListener('input', () => { out.textContent = fmt(input.value); });
    input.addEventListener('change', () => sender(Number(input.value)));
    return;
  }
  input.addEventListener('input', () => {
    out.textContent = fmt(input.value);
    sender(Number(input.value) / scale);
    // yazı boyutu ve opaklık anında görünsün
    if (key === 'fontSize') root.style.setProperty('--fs', input.value + 'px');
    if (key === 'opacity') chatEl.style.opacity = input.value / 100;
  });
}

function bindCheck(id, key) {
  const input = document.getElementById(id);
  const refresh = () => { input.checked = !!cfg[key]; };
  refresh();
  refreshers.push(refresh);
  input.addEventListener('change', async () => {
    cfg = await window.overlay.setConfig({ [key]: input.checked });
  });
}

// virgülle ayrılmış liste kutusu
function bindList(id, key) {
  const input = document.getElementById(id);
  const refresh = () => { input.value = (cfg[key] || []).join(', '); };
  refresh();
  refreshers.push(refresh);
  input.addEventListener('change', async () => {
    cfg = await window.overlay.setConfig({ [key]: input.value.split(/[,\n]/).map((x) => x.trim()).filter(Boolean) });
    refresh();
  });
}

function bindSelect(id, key, after) {
  const input = document.getElementById(id);
  const refresh = () => { input.value = cfg[key]; };
  refresh();
  refreshers.push(refresh);
  input.addEventListener('change', async () => {
    cfg = await window.overlay.setConfig({ [key]: input.value });
    after?.();
  });
}

// ---- profiller ----
function refreshProfiles() {
  const sel = document.getElementById('profileSelect');
  if (!sel) return;
  sel.textContent = '';
  const none = document.createElement('option');
  none.value = '';
  none.textContent = t('prof.none');
  sel.append(none);
  for (const p of cfg.profiles || []) {
    const o = document.createElement('option');
    o.value = p.name;
    o.textContent = p.name;
    sel.append(o);
  }
  sel.value = cfg.activeProfile || '';
}

function refreshAll() {
  applyStyle();
  applyLang();
  for (const r of refreshers) r();
}

// ---- obs adresi ----
let lastObs = { running: false, url: '', error: '' };
function renderObs(s) {
  lastObs = s || lastObs;
  const el = document.getElementById('obsUrl');
  if (!el) return;
  el.textContent = lastObs.running ? lastObs.url : lastObs.error ? t('obs.error', { msg: lastObs.error }) : cfg.obsEnabled ? t('obs.starting') : t('obs.off');
}

function setupPanel() {
  bindRange('fontSize', 'fontSize', (v) => v + 'px');
  bindRange('opacity', 'opacity', (v) => v + '%', 100);
  bindRange('fadeSeconds', 'fadeSeconds');
  bindRange('width', 'width');
  bindRange('height', 'height');
  bindRange('ttsVolume', 'ttsVolume', (v) => v + '%');
  bindRange('ttsRate', 'ttsRate', (v) => (v / 100).toFixed(1) + 'x');
  for (const [id, key] of [
    ['showPlatformIcon', 'showPlatformIcon'], ['show3pEmotes', 'show3pEmotes'], ['showAlerts', 'showAlerts'],
    ['hideCommands', 'hideCommands'], ['hideBots', 'hideBots'], ['openAtLogin', 'openAtLogin'],
    ['obsEnabled', 'obsEnabled'], ['hideFromCapture', 'hideFromCapture']
  ]) bindCheck(id, key);
  bindList('blockedWords', 'blockedWords');
  bindList('blockedUsers', 'blockedUsers');
  bindList('highlightWords', 'highlightWords');
  bindSelect('ttsMode', 'ttsMode');
  bindSelect('lang', 'lang', applyLang);

  // obs port
  const port = document.getElementById('obsPort');
  port.value = cfg.obsPort;
  refreshers.push(() => { port.value = cfg.obsPort; });
  port.addEventListener('change', async () => { cfg = await window.overlay.setConfig({ obsPort: Number(port.value) }); });
  document.getElementById('obsCopy').addEventListener('click', () => {
    if (!lastObs.running) return;
    window.overlay.copy(lastObs.url);
    const btn = document.getElementById('obsCopy');
    btn.textContent = t('obs.copied');
    setTimeout(() => { btn.textContent = t('obs.copy'); }, 1500);
  });
  // obs'i aç/kapa ya da port değişince adres kutusu "açılıyor" desin
  document.getElementById('obsEnabled').addEventListener('change', () => renderObs());

  // profiller
  const sel = document.getElementById('profileSelect');
  const nameBox = document.getElementById('profileName');
  sel.addEventListener('change', async () => {
    if (!sel.value) return;
    cfg = await window.overlay.loadProfile(sel.value);
    refreshAll();
  });
  document.getElementById('profileSave').addEventListener('click', async () => {
    const name = nameBox.value.trim() || sel.value;
    if (!name) return;
    cfg = await window.overlay.saveProfile(name);
    nameBox.value = '';
    refreshProfiles();
  });
  document.getElementById('profileDelete').addEventListener('click', async () => {
    if (!sel.value) return;
    cfg = await window.overlay.deleteProfile(sel.value);
    refreshProfiles();
  });

  // kanallar
  const inputs = {};
  for (const p of PLATFORMS) {
    inputs[p] = document.getElementById('ch-' + p);
    inputs[p].value = cfg.channels?.[p] || '';
  }
  const connect = async () => {
    const channels = {};
    for (const p of PLATFORMS) channels[p] = inputs[p].value;
    cfg = await window.overlay.getConfig();
    await window.overlay.connect(channels);
    cfg = await window.overlay.getConfig();
  };
  document.getElementById('connectBtn').addEventListener('click', connect);
  for (const p of PLATFORMS) inputs[p].addEventListener('keydown', (e) => e.key === 'Enter' && connect());
  document.getElementById('quitBtn').addEventListener('click', () => window.overlay.quit());
}

async function init() {
  cfg = await window.overlay.getConfig();
  emoteMaps = (await window.overlay.getEmotes()) || emoteMaps;
  applyStyle();
  if (!OBS) setupPanel();
  applyLang();

  window.overlay.onChat(addMessage);
  window.overlay.onAlert(addAlert);
  window.overlay.onRemove(removeMessages);
  window.overlay.onEmotes((m) => { emoteMaps = m; });
  // obs sayfası ayarları ana programdan canlı alıyo
  window.overlay.onConfig((c) => { cfg = c; applyStyle(); applyLang(); });
  window.overlay.onStatus((s) => {
    statuses[s.platform] = s;
    renderStatus();
  });
  window.overlay.onObs(renderObs);
  window.overlay.obsStatus().then(renderObs);
  window.overlay.onMode(({ editMode: on }) => {
    editMode = on;
    panel.hidden = !on;
    if (on && !Object.values(cfg.channels || {}).some(Boolean)) statusEl.textContent = t('hint.enterChannel');
  });
}

init();

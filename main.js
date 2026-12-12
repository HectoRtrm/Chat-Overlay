const { app, BrowserWindow, globalShortcut, ipcMain, Tray, Menu, nativeImage, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const I18N = require('./renderer/i18n.js');
const emotes = require('./emotes');
const { startObsServer } = require('./obs');
const kickMod = require('./kick');
const twitchMod = require('./twitch');
const youtubeMod = require('./youtube');
const xMod = require('./x');
const { resolveChannel, connectKick } = kickMod;
const { connectTwitch } = twitchMod;
const { connectYouTube } = youtubeMod;
const { connectX } = xMod;

const PLATFORMS = ['kick', 'twitch', 'youtube', 'x'];

const DEFAULTS = {
  channels: { kick: '', twitch: '', youtube: '', x: '' },   // her platforma bi kanal, hepsi aynı anda açılıyo
  chatroomId: '',
  channelId: '',
  fontSize: 18,
  opacity: 0.92,
  fadeSeconds: 12,   // 0 = hiç kaybolmaz
  maxMessages: 8,
  hideCommands: true,
  hideBots: true,
  showPlatformIcon: true,
  openAtLogin: false,
  lang: 'tr',
  showAlerts: true,
  show3pEmotes: true,
  blockedWords: [],
  blockedUsers: [],
  highlightWords: [],
  ttsMode: 'off',          // off | all | highlight | alerts
  ttsVolume: 80,
  ttsRate: 100,
  obsEnabled: false,
  obsPort: 7878,
  hideFromCapture: false,
  kickUserId: '',
  profiles: [],            // [{ name, settings }]
  activeProfile: '',
  bots: ['botrix', 'kickbot', 'nightbot', 'babblechat', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot'],
  bounds: { x: 20, y: 200, width: 380, height: 420 }
};

let win = null;
let config = { ...DEFAULTS };
let editMode = false;
let visible = true;
const connections = {};   // hangi platform bağlıysa onun kapatma fonksiyonu burda
let tray = null;
let obsServer = null;
let obsStatus = { running: false, url: '', error: '' };
let emoteState = { global: {}, twitch: {}, kick: {} };

// ayarlar profile girer: görünüm, filtre, sesli okuma, pencere yeri
const PROFILE_KEYS = [
  'fontSize', 'opacity', 'fadeSeconds', 'maxMessages', 'hideCommands', 'hideBots', 'showPlatformIcon',
  'showAlerts', 'show3pEmotes', 'blockedWords', 'blockedUsers', 'highlightWords',
  'ttsMode', 'ttsVolume', 'ttsRate', 'bounds'
];

const tt = (key, vars) => I18N.t(config.lang, key, vars);
function syncTranslators() {
  for (const m of [kickMod, twitchMod, youtubeMod, xMod]) m.setTranslator(tt);
}

// program 2 kere açılmasın
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

const configPath = () => path.join(app.getPath('userData'), 'config.json');

function defaultLang() {
  try { return String(app.getLocale()).toLowerCase().startsWith('tr') ? 'tr' : 'en'; } catch { return 'tr'; }
}

function loadConfig() {
  // uygulamanın adı kick-overlay'den chat-overlay'e döndü, eski ayarlar varsa kopyala
  try {
    const eski = path.join(app.getPath('appData'), 'kick-overlay', 'config.json');
    if (!fs.existsSync(configPath()) && fs.existsSync(eski)) {
      fs.mkdirSync(path.dirname(configPath()), { recursive: true });
      fs.copyFileSync(eski, configPath());
    }
  } catch (e) { console.error(e); }
  try {
    const saved = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    config = { ...DEFAULTS, ...saved };
    config.channels = { ...DEFAULTS.channels, ...(saved.channels || {}) };
    delete config.channels.tiktok;   // tiktok kaldırıldı, eski ayar kalmasın
    delete config.tiktokApiKey;
    // eski sürümde tek kanal vardı, onu yeni yere taşıyoruz
    if (!saved.channels && saved.channel && PLATFORMS.includes(saved.platform)) {
      config.channels[saved.platform] = saved.channel;
    }
    delete config.channel;
    delete config.platform;
    if (!saved.lang) config.lang = defaultLang();
  } catch { config.lang = defaultLang(); /* ilk açılış */ }
  config.profiles = Array.isArray(config.profiles) ? config.profiles : [];
}
// her slider kıpırdadığında diske yazmayalım, durunca bi kere yazsın
let saveTimer = null;
function writeConfig() {
  try { fs.writeFileSync(configPath(), JSON.stringify(config, null, 2)); } catch (e) { console.error(e); }
}
function saveConfig() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeConfig, 300);
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}
// hem overlay penceresine hem (açıksa) obs sayfasına gönder
function emit(channel, payload) {
  send(channel, payload);
  obsServer?.publish(channel, payload);
}
const publicConfig = () => { const { profiles, ...rest } = config; return rest; };

// ---- 7tv / bttv / ffz ----
function pushEmotes() {
  emit('emotes', config.show3pEmotes ? emoteState : { global: {}, twitch: {}, kick: {} });
}
async function loadGlobalEmotes() {
  if (!config.show3pEmotes) return;
  try { emoteState.global = await emotes.loadGlobal(); pushEmotes(); } catch (e) { console.warn('[emote]', e.message); }
}
async function loadChannelEmotes(platform, id) {
  if (!config.show3pEmotes || !id) return;
  try { emoteState[platform] = await emotes.loadChannel(platform, id); pushEmotes(); } catch (e) { console.warn('[emote]', e.message); }
}

// ---- obs tarayıcı kaynağı ----
function setObsStatus(s) { obsStatus = s; send('obs', obsStatus); }
async function applyObs() {
  if (obsServer) { obsServer.close(); obsServer = null; }
  if (!config.obsEnabled) { setObsStatus({ running: false, url: '', error: '' }); return; }
  const port = Number(config.obsPort);
  try {
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('1024-65535');
    obsServer = await startObsServer({
      port,
      rendererDir: path.join(__dirname, 'renderer'),
      getState: () => ({ config: publicConfig(), emotes: config.show3pEmotes ? emoteState : { global: {}, twitch: {}, kick: {} } })
    });
    setObsStatus({ running: true, url: `http://127.0.0.1:${port}`, error: '' });
  } catch (e) {
    setObsStatus({ running: false, url: '', error: e.code === 'EADDRINUSE' ? `port ${port} kullanımda / in use` : e.message });
  }
}

function applyMode() {
  // kilitliyken tıklamalar oyuna geçiyo, düzenleme modunda pencereye tıklanabiliyo
  win.setIgnoreMouseEvents(!editMode);
  win.setFocusable(editMode);
  if (editMode) win.focus();
  send('mode', { editMode });
}

function createWindow() {
  win = new BrowserWindow({
    ...config.bounds,
    title: 'Chat Overlay',
    icon: path.join(__dirname, 'build', 'icon.png'),
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setContentProtection(!!config.hideFromCapture);   // ekran kaydında görünmesin
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.once('did-finish-load', () => {
    const varMi = hasAnyChannel();
    if (!varMi) editMode = true;   // ilk açılışta ayarlar açık gelsin
    applyMode();
    applyObs();
    loadGlobalEmotes().finally(() => { if (varMi) connectAll(config.channels); });
  });
  win.on('moved', () => { config.bounds = win.getBounds(); saveConfig(); });
}

function toggleVisible() {
  visible = !visible;
  visible ? win.showInactive() : win.hide();
}

function toggleEdit() {
  editMode = !editMode;
  if (!visible) { visible = true; win.showInactive(); }
  applyMode();
}

function trayMenu() {
  return Menu.buildFromTemplate([
    { label: tt('tray.settings'), click: toggleEdit },
    { label: tt('tray.toggle'), click: toggleVisible },
    { type: 'separator' },
    { label: tt('tray.quit'), click: () => app.quit() }
  ]);
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'build', 'tray.png'));
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip('Chat Overlay');
  tray.setContextMenu(trayMenu());
  tray.on('click', toggleEdit);
}

// link ya da @ ile yazsan da sadece kanal adını alıyo
function cleanName(input) {
  return String(input || '').trim()
    .replace(/^https?:\/\/(www\.)?(kick\.com|twitch\.tv)\//i, '')
    .split(/[/?#]/)[0]
    .replace(/^@/, '');
}

function hasAnyChannel() {
  return PLATFORMS.some((p) => String(config.channels[p] || '').trim());
}

function disconnectPlatform(platform) {
  if (connections[platform]) {
    try { connections[platform](); } catch {}
    delete connections[platform];
  }
}

async function connectOne(platform, input) {
  disconnectPlatform(platform);
  // youtube video id'leri ve x yayın id'leri büyük küçük harfe duyarlı, küçültme
  const slug = (platform === 'youtube' || platform === 'x') ? String(input || '').trim() : cleanName(input).toLowerCase();
  const status = (s) => send('status', { ...s, platform });

  if (!slug) { status({ state: 'off', text: '' }); return; }
  status({ state: 'connecting', text: tt('status.connecting', { ch: slug }) });
  emoteState[platform] = {};   // eski kanalın emote'ları kalmasın

  // gelen her mesaja hangi platformdan geldiğini yazıyoruz, logo için lazım
  const hooks = {
    onMessage: (msg) => emit('chat', { ...msg, platform }),
    onEvent: (ev) => emit('alert', { ...ev, platform }),
    onDelete: (d) => emit('remove', { ...d, platform }),
    onRoom: (id) => loadChannelEmotes('twitch', id),
    onStatus: status
  };
  try {
    if (platform === 'kick') {
      // kick bazen kanal apisini engelliyo, elle yazılmış id varsa onu kullan
      if (!(config.chatroomId && config.channelId)) {
        const ids = await resolveChannel(slug);
        config.chatroomId = ids.chatroomId;
        config.channelId = ids.channelId;
        config.kickUserId = ids.userId || '';
        saveConfig();
      }
      loadChannelEmotes('kick', config.kickUserId);
      connections.kick = await connectKick({ chatroomId: config.chatroomId, channelId: config.channelId, ...hooks });
    } else if (platform === 'twitch') {
      connections.twitch = connectTwitch({ channel: slug, ...hooks });
    } else if (platform === 'x') {
      connections.x = connectX({ channel: slug, ...hooks });
    } else {
      connections.youtube = connectYouTube({ target: slug, ...hooks });
    }
  } catch (err) {
    console.error(err);
    status({ state: 'error', text: tt('status.failed', { msg: err.message }) });
  }
}

// üçü ayrı ayrı bağlanıyo, biri patlarsa diğerleri devam eder
async function connectAll(channels) {
  const eskiKick = String(config.channels.kick || '').trim().toLowerCase();
  const yeni = {};
  for (const p of PLATFORMS) yeni[p] = String(channels?.[p] || '').trim();

  // kick kanalı değiştiyse eski idleri sil
  if (cleanName(yeni.kick).toLowerCase() !== eskiKick) {
    config.chatroomId = '';
    config.channelId = '';
    config.kickUserId = '';
  }
  config.channels = yeni;
  saveConfig();

  await Promise.all(PLATFORMS.map((p) => connectOne(p, yeni[p])));
}

ipcMain.handle('config:get', () => config);

// config değişince pencereye/obs'e/sisteme yansıtılması gerekenler
function applySideEffects(keys) {
  const has = (k) => keys.includes(k);
  if (has('openAtLogin') && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!config.openAtLogin });
  if (has('hideFromCapture')) win.setContentProtection(!!config.hideFromCapture);
  if (has('lang')) { syncTranslators(); tray?.setContextMenu(trayMenu()); }
  if (has('show3pEmotes')) {
    if (config.show3pEmotes && !Object.keys(emoteState.global).length) loadGlobalEmotes(); else pushEmotes();
  }
  if (has('obsEnabled') || has('obsPort')) applyObs();
  obsServer?.publish('config', publicConfig());
}

const cleanList = (v) => (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 200);
const cleanProfileName = (n) => String(n || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 30);

ipcMain.handle('profile:save', (_e, name) => {
  name = cleanProfileName(name);
  if (!name) return config;
  const settings = {};
  for (const k of PROFILE_KEYS) settings[k] = structuredClone(config[k]);
  settings.bounds = win.getBounds();
  const i = config.profiles.findIndex((p) => p.name === name);
  if (i >= 0) config.profiles[i] = { name, settings };
  else if (config.profiles.length < 30) config.profiles.push({ name, settings });
  config.activeProfile = name;
  saveConfig();
  return config;
});

ipcMain.handle('profile:load', (_e, name) => {
  const p = config.profiles.find((x) => x.name === name);
  if (!p) return config;
  for (const k of PROFILE_KEYS) if (k in p.settings) config[k] = structuredClone(p.settings[k]);
  config.activeProfile = p.name;
  const b = config.bounds;
  if (b && [b.x, b.y, b.width, b.height].every(Number.isFinite)) win.setBounds(b);
  applySideEffects(['show3pEmotes']);
  saveConfig();
  return config;
});

ipcMain.handle('profile:delete', (_e, name) => {
  config.profiles = config.profiles.filter((p) => p.name !== name);
  if (config.activeProfile === name) config.activeProfile = '';
  saveConfig();
  return config;
});

ipcMain.handle('emotes:get', () => (config.show3pEmotes ? emoteState : { global: {}, twitch: {}, kick: {} }));
ipcMain.handle('obs:status', () => obsStatus);
ipcMain.handle('copy', (_e, text) => { clipboard.writeText(String(text).slice(0, 500)); });

ipcMain.handle('config:set', (_e, patch) => {
  // listeler ve sayılar renderer'dan geliyo, yine de temizliyoruz
  for (const k of ['blockedWords', 'blockedUsers', 'highlightWords']) if (k in patch) patch[k] = cleanList(patch[k]);
  if ('lang' in patch && !['tr', 'en'].includes(patch.lang)) delete patch.lang;
  if ('ttsMode' in patch && !['off', 'all', 'highlight', 'alerts'].includes(patch.ttsMode)) delete patch.ttsMode;
  const keys = Object.keys(patch);
  const sizeChanged = patch.bounds || 'width' in patch || 'height' in patch;
  if ('width' in patch || 'height' in patch) {
    const b = win.getBounds();
    patch.bounds = { ...b, width: patch.width ?? b.width, height: patch.height ?? b.height };
    delete patch.width; delete patch.height;
  }
  config = { ...config, ...patch };
  if (sizeChanged && patch.bounds) win.setBounds(patch.bounds);
  applySideEffects(keys);
  saveConfig();
  return config;
});

ipcMain.handle('connect', (_e, channels) => connectAll(channels));

ipcMain.handle('set-ids', (_e, { chatroomId, channelId }) => {
  config.chatroomId = chatroomId; config.channelId = channelId; saveConfig();
});

ipcMain.handle('quit', () => app.quit());

app.whenReady().then(() => {
  if (!gotLock) return;
  loadConfig();
  syncTranslators();
  createWindow();

  createTray();
  globalShortcut.register('CommandOrControl+Shift+K', toggleVisible);
  globalShortcut.register('CommandOrControl+Shift+L', toggleEdit);
});

app.on('will-quit', () => {
  obsServer?.close();
  globalShortcut.unregisterAll();
  clearTimeout(saveTimer);
  writeConfig();   // bekleyen kayıt varsa kaybolmasın
});
app.on('window-all-closed', () => app.quit());

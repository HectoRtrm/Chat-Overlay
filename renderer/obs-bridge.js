/*
 * OBS tarayıcı kaynağında electron'un preload'u yok, o yüzden aynı window.overlay arayüzünü
 * yerel sunucudan (SSE) besliyoruz. electron penceresinde bu dosya hiçbi şey yapmaz
 */
(() => {
  if (window.overlay) return;
  window.OBS_MODE = true;
  document.documentElement.classList.add('obs');

  let state = null;
  const load = async () => { state = await (await fetch('/api/state', { cache: 'no-store' })).json(); return state; };
  const handlers = { chat: [], alert: [], remove: [], emotes: [], config: [] };
  const es = new EventSource('/events');
  for (const name of Object.keys(handlers)) {
    es.addEventListener(name, (e) => {
      let data; try { data = JSON.parse(e.data); } catch { return; }
      for (const cb of handlers[name]) cb(data);
    });
  }
  const on = (name) => (cb) => { handlers[name].push(cb); };
  const noop = async () => {};

  window.overlay = {
    getConfig: async () => (await load()).config,
    getEmotes: async () => (state || await load()).emotes,
    setConfig: async () => state.config,        // obs sayfası ayar değiştiremez
    connect: noop, setIds: noop, quit: noop, copy: noop,
    saveProfile: async () => state.config, loadProfile: async () => state.config, deleteProfile: async () => state.config,
    obsStatus: async () => ({ running: false }),
    onChat: on('chat'), onAlert: on('alert'), onRemove: on('remove'), onEmotes: on('emotes'), onConfig: on('config'),
    onStatus: noop, onMode: noop, onObs: noop
  };
})();

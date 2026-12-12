const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => ipcRenderer.on(channel, (_e, data) => cb(data));

contextBridge.exposeInMainWorld('overlay', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (patch) => ipcRenderer.invoke('config:set', patch),
  connect: (channels) => ipcRenderer.invoke('connect', channels),
  setIds: (ids) => ipcRenderer.invoke('set-ids', ids),
  quit: () => ipcRenderer.invoke('quit'),
  getEmotes: () => ipcRenderer.invoke('emotes:get'),
  copy: (text) => ipcRenderer.invoke('copy', text),
  saveProfile: (name) => ipcRenderer.invoke('profile:save', name),
  loadProfile: (name) => ipcRenderer.invoke('profile:load', name),
  deleteProfile: (name) => ipcRenderer.invoke('profile:delete', name),
  obsStatus: () => ipcRenderer.invoke('obs:status'),
  onChat: on('chat'),
  onAlert: on('alert'),
  onRemove: on('remove'),
  onEmotes: on('emotes'),
  onStatus: on('status'),
  onMode: on('mode'),
  onObs: on('obs'),
  onConfig: on('config')
});

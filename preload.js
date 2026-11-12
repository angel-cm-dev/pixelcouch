// Puente seguro entre la interfaz y el proceso principal.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('launcher', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (patch) => ipcRenderer.invoke('config:set', patch),
  pickRomFolder: () => ipcRenderer.invoke('roms:pickFolder'),
  scanRoms: () => ipcRenderer.invoke('roms:scan'),
  pickEmulator: () => ipcRenderer.invoke('emulator:pick'),
  launchExternal: (romPath) => ipcRenderer.invoke('game:launchExternal', romPath),
  markPlayed: (romPath) => ipcRenderer.invoke('game:played', romPath),
  readData: (kind, id) => ipcRenderer.invoke('data:read', kind, id),
  writeData: (kind, id, bytes) => ipcRenderer.invoke('data:write', kind, id, bytes),
  classicSram: (romPath) => ipcRenderer.invoke('data:classicSram', romPath),
  listSlots: (id) => ipcRenderer.invoke('data:slots', id),
  fetchCovers: () => ipcRenderer.invoke('covers:fetch'),
  onCoversProgress: (cb) => ipcRenderer.on('covers:progress', (_e, p) => cb(p)),
  toggleFullscreen: (value) => ipcRenderer.invoke('window:toggleFullscreen', value),
  onFullscreen: (cb) => ipcRenderer.on('window:fullscreen', (_e, value) => cb(value)),
  onDebugAutoplay: (cb) => ipcRenderer.on('debug:autoplay', (_e, value) => cb(value)),
});

// Safe bridge between the UI and the main process.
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
  kidsSetPin: (pin) => ipcRenderer.invoke('kids:setPin', pin),
  kidsCheck: (pin) => ipcRenderer.invoke('kids:check', pin),
  trashList: (id) => ipcRenderer.invoke('trash:list', id),
  trashRead: (name, ext) => ipcRenderer.invoke('trash:read', name, ext),
  backupSave: () => ipcRenderer.invoke('backup:save'),
  backupLoad: () => ipcRenderer.invoke('backup:load'),
  listSlots: (id) => ipcRenderer.invoke('data:slots', id),
  fetchCovers: () => ipcRenderer.invoke('covers:fetch'),
  onCoversProgress: (cb) => ipcRenderer.on('covers:progress', (_e, p) => cb(p)),
  toggleFullscreen: (value) => ipcRenderer.invoke('window:toggleFullscreen', value),
  onFullscreen: (cb) => ipcRenderer.on('window:fullscreen', (_e, value) => cb(value)),
  onDebugAutoplay: (cb) => ipcRenderer.on('debug:autoplay', (_e, value) => cb(value)),
});

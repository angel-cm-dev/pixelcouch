// Embedded player: boots the Snes9x WebAssembly core and reports back to PixelCouch.
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const host = window.parent;
  const send = (type, data) => host.postMessage({ source: 'player', type, ...data }, location.origin);

  const DATA = new URL('../vendor/emulatorjs/data/', location.href).href;
  const CORE = new URL('../vendor/core-snes9x/', location.href).href;

  window.EJS_player = '#game';
  window.EJS_core = 'snes';
  window.EJS_gameUrl = params.get('rom');
  window.EJS_gameName = params.get('title') || 'juego';
  window.EJS_gameID = params.get('id');
  window.EJS_pathtodata = DATA;
  window.EJS_DEBUG_XX = true; // the npm package ships unminified sources
  window.EJS_startOnLoaded = true;
  window.EJS_threads = false;
  window.EJS_language = 'es-ES';
  window.EJS_color = params.get('color') || '#8b5cf6';
  window.EJS_backgroundColor = '#000000';
  window.EJS_defaultOptions = { 'save-save-interval': '30' };
  window.EJS_paths = {
    'snes9x-wasm.data': CORE + 'snes9x-wasm.data',
    'snes9x-legacy-wasm.data': CORE + 'snes9x-legacy-wasm.data',
    'snes9x.json': CORE + 'reports/snes9x.json',
  };
  window.EJS_Buttons = {
    playPause: false, restart: false, mute: false, settings: false, fullscreen: false,
    saveState: false, loadState: false, screenRecord: false, gamepad: false, cheat: false,
    volume: false, saveSavFiles: false, loadSavFiles: false, quickSave: false, quickLoad: false,
    screenshot: false, cacheManager: false, exitEmulation: false, netplay: false, diskButton: false,
    contextMenu: false,
  };

  // PixelCouch handles: Esc (pause), F11 (fullscreen), F5/F8 (quick save/load),
  // Space (hold to fast-forward) and Backspace (hold to rewind).
  const HANDLED = new Set(['Escape', 'F11', 'F5', 'F8', ' ', 'Backspace']);
  const forward = (down) => (e) => {
    if (!HANDLED.has(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (down && e.repeat) return;
    send('key', { key: e.key, down });
  };
  document.addEventListener('keydown', forward(true), true);
  document.addEventListener('keyup', forward(false), true);

  // Put the save (SRAM) where the core looks for it BEFORE the game boots,
  // so it loads exactly like in classic Snes9x.
  async function placeSram(emu) {
    const bytes = await host.launcherBridge?.getSram?.();
    if (!bytes || !bytes.length) return;
    const FS = emu.gameManager.FS;
    const base = String(emu.fileName || '').split('/').pop().replace(/\.[^.]+$/, '');
    if (!base) return;
    let dir = '';
    for (const part of ['data', 'saves', 'Snes9x']) {
      dir += '/' + part;
      if (!FS.analyzePath(dir).exists) FS.mkdir(dir);
    }
    const file = `${dir}/${base}.srm`;
    if (FS.analyzePath(file).exists) FS.unlink(file);
    FS.writeFile(file, bytes);
  }

  function attach(emu) {
    emu.rewindEnabled = true; // read when the core is created, which has not happened yet
    const origStart = emu.startGame.bind(emu);
    emu.startGame = async () => {
      try { await placeSram(emu); } catch (err) { console.warn('No se pudo colocar la partida', err); }
      return origStart();
    };
    // Real core errors (broken ROM, no WebGL, etc.).
    const origError = emu.startGameError.bind(emu);
    emu.startGameError = (message) => { send('error', { message: String(message) }); return origError(message); };
    emu.on('start', () => send('started'));
    emu.on('saveSaveFiles', (data) => { if (data && data.length) send('sram', { data }); });
    send('ready');
  }

  const wait = setInterval(() => {
    if (window.EJS_emulator) {
      clearInterval(wait);
      attach(window.EJS_emulator);
    }
  }, 30);

  const s = document.createElement('script');
  s.src = DATA + 'loader.js';
  s.onerror = () => send('error', { message: 'No se pudo cargar el núcleo' });
  document.body.appendChild(s);
})();

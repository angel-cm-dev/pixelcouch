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
  window.EJS_language = params.get('lang') === 'es' ? 'es-ES' : 'en-US';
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

  // Android needs a bigger sound buffer: with the default one the game keeps waiting for the audio and slows down.
  function setAudioLatency(ms) {
    const proto = EJS_GameManager.prototype;
    const original = proto.getRetroArchCfg;
    proto.getRetroArchCfg = function () {
      return original.call(this).replace('audio_latency = 64', `audio_latency = ${ms}`);
    };
  }

  // ---- Buttons of this game: what each one acts as, and turbo ----
  const IDS = [8, 0, 9, 1, 10, 11, 2, 3]; // A B X Y L R Select Start, as the core numbers them
  const NAMES = ['A', 'B', 'X', 'Y', 'L', 'R', 'Select', 'Start'];
  let controls = { as: [0, 1, 2, 3, 4, 5, 6, 7], turbo: [] };
  const held = new Map(); // player:index -> what was pressed
  function wrapInput(gm) {
    const send = gm.simulateInput.bind(gm);
    gm.simulateInput = (player, index, value) => {
      const i = IDS.indexOf(index);
      if (i < 0) return send(player, index, value);
      const key = `${player}:${index}`;
      const was = held.get(key);
      if (value && was) return undefined; // key repeat
      if (was) { clearInterval(was.timer); held.delete(key); send(player, was.out, 0); }
      if (!value) return undefined;
      const out = IDS[controls.as[i]];
      const entry = { out, timer: null };
      if (controls.turbo.includes(NAMES[i])) {
        let on = true;
        entry.timer = setInterval(() => { on = !on; send(player, out, on ? value : 0); }, 62); // about 8 presses a second
      }
      held.set(key, entry);
      return send(player, out, value);
    };
  }
  window.pixelInput = {
    set(c) { if (c) controls = c; },
    /** Lets go of everything, for example when the game is paused. */
    release() { for (const e of held.values()) clearInterval(e.timer); for (const [k, e] of held) window.EJS_emulator?.gameManager?.functions.simulateInput(Number(k.split(':')[0]), e.out, 0); held.clear(); },
  };

  function attach(emu) {
    const latency = Number(params.get('latency'));
    if (latency >= 64 && latency <= 512) setAudioLatency(latency);
    emu.rewindEnabled = true; // read when the core is created, which has not happened yet
    const origStart = emu.startGame.bind(emu);
    emu.startGame = async () => {
      try { await placeSram(emu); } catch (err) { console.warn('No se pudo colocar la partida', err); }
      return origStart();
    };
    // Real core errors (broken ROM, no WebGL, etc.).
    const origError = emu.startGameError.bind(emu);
    emu.startGameError = (message) => { send('error', { message: String(message) }); return origError(message); };
    window.pixelVideo.attach(emu, (info) => send('video', info));
    emu.on('start', () => { wrapInput(emu.gameManager); send('started'); });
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
  s.onerror = () => send('error', { message: params.get('lang') === 'es' ? 'No se pudo cargar el núcleo' : 'The core could not be loaded' });
  document.body.appendChild(s);
})();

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
  // F4 ends a challenge. F9 takes a picture and F10 starts or ends a clip. F2 slow motion, F3 undo, F6 small window, F7 frame by frame.
  const HANDLED = new Set(['Escape', 'F11', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', ' ', 'Backspace']);
  let macros = [];
  const forward = (down) => (e) => {
    const m = !HANDLED.has(e.key) && !e.ctrlKey && macros.find((o) => o.key?.code === e.keyCode);
    if (m) { e.preventDefault(); e.stopPropagation(); if (down && !e.repeat) playMacro(m); return; }
    if (!HANDLED.has(e.key)) { // keys of the game: they count even when the engine has lost the focus
      const emu = window.EJS_emulator;
      const box = emu?.elements?.parent;
      if (box && emu.started && !box.contains(e.target)) { box.focus(); emu.keyChange(e); }
      return;
    }
    if (e.altKey) return; // Alt+F4 closes the window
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

  // ---- Rhythm: one frame of the game every 1/60 s, in step with the screen ----
  // Waiting for the sound gives 60 frames a second but uneven ones (8, 33, 16 ms…), and that looks like stutter.
  // Here the screen sets the pace and the engine stretches the sound a little (less than 1 %) to follow it.
  const pace = { fast: false, slow: 1, refresh: 0, due: 0, seen: [], last: 0, used: false };
  const nextPaint = window.requestAnimationFrame.bind(window);
  function measure(t) {
    if (pace.last) { pace.seen.push(t - pace.last); if (pace.seen.length > 60) pace.seen.shift(); }
    pace.last = t;
    if (pace.seen.length < 20) return;
    const list = [...pace.seen].sort((a, b) => a - b);
    pace.refresh = list[list.length >> 1];
  }
  nextPaint(function watch(t) { measure(t); nextPaint(watch); });
  /** Time of one frame: a whole number of screen updates when the screen allows it (60, 120, 180, 240 Hz). */
  function frameTime() {
    const game = 1000 / 60;
    const n = Math.max(1, Math.round(game / (pace.refresh || game)));
    const whole = n * pace.refresh;
    const even = Math.abs(whole - game) < game * 0.012;
    return { even, ms: (even ? whole : 1000 / 60.0988) * pace.slow };
  }
  function paced(run) {
    return function look(t) {
      if (pace.fast) { pace.due = 0; run(t); return; }
      const { even, ms } = frameTime();
      const slack = (pace.refresh || 8) / 2;
      if (!pace.due || t - pace.due > 100) pace.due = t; // first frame, or the window was away
      if (t + slack < pace.due) { nextPaint(look); return; }
      const late = t - pace.due;
      pace.due = (even && late < ms * 0.75 ? t : pace.due) + ms;
      run(t);
    };
  }
  window.requestAnimationFrame = (f) => {
    if (f?.name !== 'MainLoop_runner') return nextPaint(f);
    pace.used = true;
    const look = paced(f);
    // One frame behind: it is made up for at once, so the sound does not run out.
    if (!pace.fast && pace.due && performance.now() - pace.due > 1000 / 60 && performance.now() - pace.due < 100) { const c = new MessageChannel(); c.port1.onmessage = () => look(performance.now()); c.port2.postMessage(0); return 0; }
    return nextPaint(look);
  };
  function followSpeeds(f) {
    const { toggleFastForward, toggleSlowMotion, setSlowMotionRatio } = f;
    let ratio = 3;
    let slow = false;
    const set = () => { pace.slow = slow ? ratio : 1; pace.due = 0; };
    f.toggleFastForward = (on) => { pace.fast = !!on; pace.due = 0; return toggleFastForward(on); };
    f.toggleSlowMotion = (on) => { slow = !!on; set(); return toggleSlowMotion(on); };
    f.setSlowMotionRatio = (v) => { ratio = v; set(); return setSlowMotionRatio(v); };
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
  // ---- Keyboard and controllers: the same for every game ----
  const PK = window.pixelKeys;
  let players = PK.defaults();
  const down = [new Set(), new Set()]; // what each controller has pressed
  const sent = [new Set(), new Set()]; // buttons the game believes are pressed
  function applyKeys() {
    const emu = window.EJS_emulator;
    if (!emu) return;
    emu.controls = { 0: {}, 1: {}, 2: {}, 3: {} };
    players.forEach((p, n) => PK.BUTTONS.forEach((b, i) => { emu.controls[n][b.id] = { value: p.key[i] ? p.key[i].code : 0, value2: '' }; }));
  }
  function sendPad(n) {
    const emu = window.EJS_emulator;
    PK.BUTTONS.forEach((b, i) => {
      const on = !emu.paused && players[n].pad[i].some((l) => down[n].has(l));
      if (on === sent[n].has(b.id)) return;
      if (on) sent[n].add(b.id); else sent[n].delete(b.id);
      emu.gameManager.simulateInput(n, b.id, on ? 1 : 0);
    });
  }
  // The first controller connected is player 1 and the next one player 2.
  function onGamepad(e) {
    const emu = window.EJS_emulator;
    if (!emu?.started) return;
    const n = emu.gamepad.gamepads.filter(Boolean).map((g) => g.index).indexOf(e.gamepadIndex);
    if (n < 0 || n > 1) return;
    if (e.type === 'axischanged') {
      down[n].delete(`${e.axis}:+1`);
      down[n].delete(`${e.axis}:-1`);
      if (Math.abs(e.value) > 0.5) down[n].add(`${e.axis}:${e.value > 0 ? '+1' : '-1'}`);
    } else {
      const label = typeof e.label === 'string' && e.label ? e.label : `GAMEPAD_${e.index}`;
      const m = n === 0 && macros.find((o) => o.pad === label);
      if (m) { if (e.type === 'buttondown') playMacro(m); return; }
      if (e.type === 'buttondown') down[n].add(label); else down[n].delete(label);
    }
    sendPad(n);
  }
  // ---- Vibration: follows the sound of the game ----
  let vibration = 'off';
  const hits = new window.rumble.HitDetector();
  let ears = null;
  function listen(emu) {
    const al = emu.Module?.AL?.currentCtx;
    if (!al?.audioCtx) return;
    if (!ears || ears.ctx !== al.audioCtx) {
      const ctx = al.audioCtx;
      const bass = ctx.createAnalyser();
      const all = ctx.createAnalyser();
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 160;
      for (const a of [bass, all]) a.fftSize = 1024;
      low.connect(bass);
      ears = { ctx, bass, all, low, known: new Set(), buf: new Float32Array(1024) };
    }
    for (const id of Object.keys(al.sources || {})) {
      const g = al.sources[id]?.gain;
      if (g && !ears.known.has(g)) { ears.known.add(g); g.connect(ears.low); g.connect(ears.all); }
    }
  }
  let volume = 0.5;
  const loud = (a) => { a.getFloatTimeDomainData(ears.buf); let s = 0; for (const v of ears.buf) s += v * v; return Math.min(1, Math.sqrt(s / ears.buf.length) * (volume ? 1.1 / volume : 0)); };
  let ticks = 0;
  setInterval(() => {
    const emu = window.EJS_emulator;
    if (!emu?.started || emu.paused || vibration === 'off') return;
    if (ticks++ % 60 === 0) listen(emu);
    if (!ears) return;
    const strength = hits.feed(loud(ears.bass), loud(ears.all), performance.now());
    if (!strength) return;
    window.__hits = (window.__hits || 0) + 1;
    for (const gp of [...(navigator.getGamepads?.() || [])].filter(Boolean).slice(0, 2)) window.rumble.shake(gp, strength, vibration);
  }, 16);

  // ---- Combined buttons: a whole move with one key, counted in frames of the game ----
  let move = null; // { m, start, on }
  const press = (id, on) => window.EJS_emulator.gameManager.functions.simulateInput(0, id, on ? 1 : 0);
  function playMacro(m) {
    const emu = window.EJS_emulator;
    if (!emu?.started || emu.paused || move) return;
    move = { m, start: emu.gameManager.functions.getFrameNum(), on: [] };
    nextStep();
  }
  function endMacro() { if (!move) return; for (const id of move.on) press(id, false); move = null; }
  function nextStep() {
    if (!move) return;
    const now = window.pixelMacros.during(move.m, window.EJS_emulator.gameManager.functions.getFrameNum() - move.start);
    if (!now) { endMacro(); return; }
    for (const id of move.on) if (!now.includes(id)) press(id, false);
    for (const id of now) if (!move.on.includes(id)) press(id, true);
    move.on = now;
    setTimeout(nextStep, 3);
  }

  // ---- Volume, speeds and frame by frame ----
  let isMario = null;
  function marioWorld(emu) {
    if (isMario === null) try { isMario = window.pixelEngine.isMarioWorld(emu.gameManager.FS.readFile(emu.fileName)); } catch { isMario = false; }
    return isMario;
  }
  function applyPlay(emu, s) {
    volume = s.volume / 100;
    emu.volume = volume;
    emu.setVolume(volume);
    emu.gameManager.functions.setFastForwardRatio(s.ff);
    emu.gameManager.functions.setSlowMotionRatio(s.slow);
    const mario = marioWorld(emu);
    help.on = s.smooth === 'on' || (s.smooth === 'auto' && mario);
    help.mode = '';
    give(emu, help.on ? 'light' : 'disabled');
  }
  // The real console ran out of time with many enemies and the game went at half speed. This gives it the time it lacked.
  // The strong help stops many games while they load their music, so it is only given in the middle of a crowd.
  const help = { on: false, mode: '', ram: -1, tries: 0, frame: -1, calm: 0 };
  function give(emu, mode) {
    if (mode === help.mode) return;
    help.mode = mode;
    emu.gameManager.setVariable('snes9x_overclock_cycles', mode);
  }
  function checkCrowd() {
    requestAnimationFrame(checkCrowd);
    const emu = window.EJS_emulator;
    if (!help.on || !isMario || !emu?.started || emu.paused) return;
    const n = emu.gameManager.functions.getFrameNum();
    if (n === help.frame) return;
    help.frame = n;
    if (help.ram < 0) {
      if (n < 60 || help.tries > 8 || n % 60) return;
      help.tries++;
      help.ram = locate(emu);
      if (help.ram < 0) return;
    }
    const heap = emu.Module.HEAPU8;
    const peek = (a) => heap[help.ram + a];
    if (window.pixelEngine.crowded(peek)) { if (n >= help.calm) give(emu, 'compatible'); return; }
    if (peek(0x100) !== 20 || peek(0x1dfb)) help.calm = n + 120; // loading, or a song is changing
    give(emu, 'light');
  }
  requestAnimationFrame(checkCrowd);
  let frozen = false;
  window.pixelPlay = {
    set(s, list) {
      macros = window.pixelMacros.clean(list, PK.RESERVED);
      const emu = window.EJS_emulator;
      if (!emu?.started) return;
      applyPlay(emu, s);
      clearTimeout(this.later);
      this.later = setTimeout(() => applyPlay(emu, s), 700); // after the engine has loaded its own old settings
    },
    macro: (m) => playMacro(m),
    freeze(on) { if (on === frozen) return; frozen = on; endMacro(); window.EJS_emulator.gameManager.functions.toggleMainLoop(on ? 0 : 1); },
    /** One frame more. Buttons held down count. */
    async step() {
      const f = window.EJS_emulator.gameManager.functions;
      const from = f.getFrameNum();
      f.toggleMainLoop(1);
      const end = performance.now() + 500;
      while (f.getFrameNum() === from && performance.now() < end) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
      if (frozen || window.EJS_emulator.paused) f.toggleMainLoop(0);
      return f.getFrameNum() - from;
    },
    pace,
    frame: () => window.EJS_emulator.gameManager.functions.getFrameNum(),
  };

  function takeInput(emu) {
    // The engine looks at the controller every 10 ms. More often, a press reaches the next frame sooner.
    const pads = emu.gamepad;
    pads.terminate();
    pads.loop = () => { pads.updateGamepadState(); pads.timeout = setTimeout(pads.loop, 4); };
    pads.loop();
    for (const type of ['axischanged', 'buttondown', 'buttonup']) emu.gamepad.on(type, onGamepad);
    applyKeys();
    setTimeout(applyKeys, 600); // after the engine has loaded its own old settings
  }

  window.pixelInput = {
    setVibration(level) { vibration = level || 'normal'; hits.reset(); },
    setKeys(list) { players = PK.clean(list); applyKeys(); },
    set(c) { if (c) controls = c; },
    /** Buttons of the friend who plays from another PC, always player 2. */
    remote(ids) {
      const emu = window.EJS_emulator;
      if (!emu?.started) return;
      const now = new Set(emu.paused ? [] : ids);
      for (const { id } of PK.BUTTONS) if (now.has(id) !== sent[1].has(id)) { if (now.has(id)) sent[1].add(id); else sent[1].delete(id); emu.gameManager.simulateInput(1, id, now.has(id) ? 1 : 0); }
    },
    /** Lets go of everything, for example when the game is paused. */
    release() { endMacro(); for (const e of held.values()) clearInterval(e.timer); for (const [k, e] of held) window.EJS_emulator?.gameManager?.functions.simulateInput(Number(k.split(':')[0]), e.out, 0); held.clear(); for (const s of [...down, ...sent]) s.clear(); },
  };

  // The engine writes its own notices ("Fast-Forward", "Rewinding") over the picture. PixelCouch has its own.
  function hideEngineNotices() {
    const proto = EJS_GameManager.prototype;
    // The engine's own menu puts 6 again when the game starts.
    proto.setRewindGranularity = function () { this.functions.setRewindGranularity(3); };
    const original = proto.getRetroArchCfg;
    proto.getRetroArchCfg = function () {
      // The picture stays in the middle, also in tall windows.
      const cfg = original.call(this).replace('video_top_portrait_viewport = true', 'video_top_portrait_viewport = false')
        .replace('rewind_granularity = 6', 'rewind_granularity = 3\nrewind_buffer_size = "67108864"');
      return `${cfg}video_font_enable = false
menu_enable_widgets = false
notification_show_fast_forward = false
fps_show = false
audio_sync = false
audio_rate_control = true
video_refresh_rate = 60.0
`;
    };
  }

  // ---- Picture and sound of the game, for clips and for a friend far away ----
  let sound = null; // { ctx, out, known }
  /** Only the picture, without black bands, always at the same size even if the window changes. */
  async function liveStream(height) {
    const emu = window.EJS_emulator;
    const aspect = emu.gameManager.getVideoDimensions('aspect') || 4 / 3;
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = (emu.canvas || document.querySelector('canvas')).captureStream();
    video.play().catch(() => {}); // while paused the first picture arrives later
    const out = document.createElement('canvas');
    out.height = height;
    out.width = Math.round((height * aspect) / 2) * 2;
    const pen = out.getContext('2d', { alpha: false });
    const stream = out.captureStream();
    const track = stream.getVideoTracks()[0];
    const draw = () => {
      if (track.readyState === 'ended') { video.srcObject.getTracks().forEach((t) => t.stop()); video.srcObject = null; return; }
      const w = video.videoWidth;
      const h = video.videoHeight;
      const pw = Math.min(w, h * aspect);
      const ph = Math.min(h, w / aspect);
      if (w) pen.drawImage(video, (w - pw) / 2, (h - ph) / 2, pw, ph, 0, 0, out.width, out.height);
      video.requestVideoFrameCallback(draw);
    };
    // Also ends when the game is paused and no new picture arrives.
    const over = setInterval(() => { if (track.readyState === 'ended') { clearInterval(over); video.srcObject?.getTracks().forEach((t) => t.stop()); } }, 1000);
    video.requestVideoFrameCallback(draw);
    const al = emu.Module?.AL?.currentCtx;
    if (al?.audioCtx) {
      if (!sound || sound.ctx !== al.audioCtx) sound = { ctx: al.audioCtx, out: al.audioCtx.createMediaStreamDestination(), known: new Set() };
      joinSound();
      stream.addTrack(sound.out.stream.getAudioTracks()[0].clone());
    }
    return stream;
  }
  function joinSound() {
    const al = window.EJS_emulator?.Module?.AL?.currentCtx;
    if (!sound || !al) return;
    for (const id of Object.keys(al.sources || {})) {
      const g = al.sources[id]?.gain;
      if (g && !sound.known.has(g)) { sound.known.add(g); g.connect(sound.out); }
    }
  }
  setInterval(joinSound, 1000);
  window.pixelLive = { stream: liveStream };

  // ---- Achievements: the rules are checked once per frame of the game ----
  let goals = null; // { list: [{ id, trigger }], ram, frame, skip }
  function startGoals(list) {
    goals = { list: [], ram: -1, frame: -1, tries: 0, skip: false };
    for (const g of list) {
      try {
        const trigger = new window.cheevos.Trigger(g.rule);
        if (!window.cheevos.readable(trigger)) throw new Error('address');
        goals.list.push({ id: g.id, trigger });
      } catch (err) { console.warn('achievement not supported', g.id, err.message); }
    }
    return goals.list.length;
  }
  const again = () => { for (const g of goals?.list || []) g.trigger.reset(); };
  function locate(emu) {
    const M = emu.Module;
    const state = () => { const [size, at] = emu.gameManager.functions.saveStateInfo().split('|').map(Number); return { at, data: size && at ? M.HEAPU8.slice(at, at + size) : new Uint8Array(0) }; };
    const first = state();
    const places = window.cheevos.findRam(M.HEAPU8, first.data, first.at, first.at + first.data.length);
    // Only the real one shows up in a new state after changing it. One byte is changed and put back before the game goes on.
    const LAST = 131071;
    return places.find((p) => {
      const was = M.HEAPU8[p + LAST];
      M.HEAPU8[p + LAST] = was ^ 1;
      let differs = false;
      try { differs = window.cheevos.lastByte(state().data) === (was ^ 1); } finally { M.HEAPU8[p + LAST] = was; }
      return differs;
    }) ?? -1;
  }
  function checkGoals() {
    requestAnimationFrame(checkGoals);
    const emu = window.EJS_emulator;
    if (!goals?.list.length || !emu?.started || emu.paused || goals.skip) return;
    const n = emu.gameManager.functions.getFrameNum();
    if (n === goals.frame) return;
    goals.frame = n;
    if (goals.ram < 0) {
      if (n < 60 || goals.tries > 8 || n % 60) return;
      goals.tries++;
      goals.ram = locate(emu);
      if (goals.ram < 0) return;
    }
    const heap = emu.Module.HEAPU8;
    const { ram } = goals;
    const peek = (a) => (a < 131072 ? heap[ram + a] : 0);
    for (const g of goals.list) {
      if (g.trigger.done || !g.trigger.frame(peek)) continue;
      send('goal', { id: g.id });
    }
  }
  requestAnimationFrame(checkGoals);
  window.pixelGoals = {
    start: startGoals,
    again,
    /** While rewinding nothing is counted. */
    hold(on) { if (!goals) return; goals.skip = on; if (!on) again(); },
    progress() { const out = {}; for (const { id, trigger: t } of goals?.list || []) if (t.goal && t.measured) out[id] = [Math.min(t.measured, t.goal), t.goal]; return out; },
    get found() { return !!goals && goals.ram >= 0; },
    get ram() { return goals ? goals.ram : -1; },
  };

  function attach(emu) {
    hideEngineNotices();
    // The engine keeps the sound half full, so this is about 48 ms in practice.
    const latency = Number(params.get('latency')) || 96;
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
    emu.on('start', () => { followSpeeds(emu.gameManager.functions); wrapInput(emu.gameManager); takeInput(emu); send('started'); });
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

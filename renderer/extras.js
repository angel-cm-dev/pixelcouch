// Pages shown in one panel: music, collections, kids mode, saves, controls of a game and replaced saves.
// app.js passes what they need through init().
window.extras = (() => {
  'use strict';
  const T = (es, en) => (window.i18n.lang === 'es' ? es : en);
  const $ = (s) => document.querySelector(s);
  let x = null; // { api, state, sfx, toast, setConfig, render, launch, gameById, player }
  let root;
  let back = null;
  let padWatch = null; // a page that tries the controller takes its buttons

  const ICONS = {
    flag: 'M6 21V4h11l-2 4 2 4H6', sun: 'M12 8a4 4 0 0 1 0 8 4 4 0 0 1 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
    note: 'M5 4h14v16H5zM8.5 9h7M8.5 12.5h7M8.5 16h4', bars: 'M5 20V10M12 20V4M19 20v-7', link: 'M10 14l4-4M8 11l-2.5 2.5a3.5 3.5 0 0 0 5 5L13 16M16 13l2.5-2.5a3.5 3.5 0 0 0-5-5L11 8', undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9',
    eye: 'M3 3l18 18M10 6.3A9 9 0 0 1 21 12a14 14 0 0 1-2.6 3.3M6.5 8A14 14 0 0 0 3 12a9.300 9.300 0 0 0 13 4.600', search: 'M10.500 4a6.500 6.500 0 0 1 0 13 6.500 6.500 0 0 1 0-13zM15.500 15.500L20 20', bolt: 'M13 3L5 13.500h6L10 21l8-10.500h-6z',
    cloud: 'M7 18.500a4.500 4.500 0 0 1-.5-9A6 6 0 0 1 18 11a3.800 3.800 0 0 1-.5 7.500z', mini: 'M3.500 5h17v14h-17zM12 12h6v4.500h-6z', step: 'M6 5v14l9-7zM18 5v14',
    play: 'M7 4.5v15l12-7.5z', pause: 'M8 5v14M16 5v14', next: 'M5 5v14l9-7zM18.5 5v14', prev: 'M19 5v14l-9-7zM5.5 5v14',
    up: 'M4 9.5h3.5l4.5-4v13l-4.5-4H4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11', down: 'M5 12h14', mute: 'M4 9.5h3.5l4.5-4v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5',
    music: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', pad: 'M8 7h8a5 5 0 0 1 5 5v2.5a2.8 2.8 0 0 1-5 1.7l-1-1.2H9l-1 1.2a2.8 2.8 0 0 1-5-1.7V12a5 5 0 0 1 5-5z',
    back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', stack: 'M12 3.5l8.5 4.5-8.5 4.5L3.5 8zM3.5 12l8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
    kids: 'M12 3.5a4 4 0 0 1 0 8 4 4 0 0 1 0-8zM5 20.5a7 7 0 0 1 14 0', clock: 'M12 3.5a8.5 8.5 0 0 1 0 17 8.5 8.5 0 0 1 0-17zM12 7.5v5l3.2 2', box: 'M4 8l8-4.5L20 8v8l-8 4.5L4 16zM4 8l8 4.5L20 8M12 12.5v8',
    load: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M4 19.5h16', restart: 'M20 12a8 8 0 1 1-2.6-5.9M20.5 3.5V8H16', check: 'M5 12.5l4.5 4.5L19 7', trash: 'M4.5 7h15M9.5 7V4h5v3M6.5 7l1 13h9l1-13',
    text: 'M5 6V4.5h14V6M12 4.5v15M9 19.5h6', image: 'M4 4h16v16H4zM4 16l5-5 4 4 2.5-2.5L20 17M15 8.5h.01', video: 'M3.5 6.5h12v11h-12zM15.5 10.5l5-3v9l-5-3', patch: 'M9 4H5v4M15 4h4v4M9 20H5v-4M15 20h4v-4M9 12h6M12 9v6',
    folder: 'M3 6.5h6l2 2h10v10.5H3z', sync: 'M4 11a8 8 0 0 1 14-4.5L20.5 9M20.5 4v5h-5M20 13a8 8 0 0 1-14 4.5L3.5 15M3.5 20v-5h5', trophy: 'M8 4h8v6a4 4 0 0 1-8 0zM8 5.5H4.5A3.5 3.5 0 0 0 8 10M16 5.5h3.5A3.5 3.5 0 0 1 16 10M12 14v4M8.5 20h7', copy: 'M8 8h12v12H8zM16 8V4H4v12h4', info: 'M12 3.5a8.5 8.5 0 0 1 0 17 8.5 8.5 0 0 1 0-17zM12 11v5.5M12 7.8v.1',
  };
  const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

  // ---------- Panel ----------
  const isOpen = () => !!root && !root.hidden;
  const controls = () => [...root.querySelectorAll('button, input, textarea')].filter((e) => !e.disabled);
  function page(label, title, onBack, focusKey) {
    stopCapture();
    padWatch = null;
    delete document.documentElement.dataset.tune;
    root.classList.remove('wide', 'full');
    const box = $('#extras-rows');
    $('#extras-label').textContent = label;
    $('#extras-title').textContent = title;
    back = onBack || close;
    box.replaceChildren();
    if (root.hidden) { root.hidden = false; x.sfx.play('open'); }
    const keys = {};
    const p = {
      row(icon, name, value, run, key) {
        const b = document.createElement('button');
        b.className = 'ex-row';
        b.innerHTML = icon ? svg(icon) : '';
        const n = document.createElement('span');
        n.textContent = name;
        b.append(n);
        if (value !== null && value !== undefined) { const v = document.createElement('em'); v.textContent = value; b.append(v); }
        b.addEventListener('click', () => { x.sfx.play('select'); run(b); });
        if (key) keys[key] = b;
        box.append(b);
        return b;
      },
      check(name, on, run, key) { const b = p.row(null, name, on ? '●' : '○', run, key); b.setAttribute('aria-pressed', String(on)); return b; },
      shot(url, name, value, run) {
        const b = p.row(null, name, value, run);
        const i = document.createElement('img');
        i.alt = '';
        if (url) i.src = url;
        b.prepend(i);
        return b;
      },
      note(text) { const n = document.createElement('p'); n.className = 'view-note'; n.textContent = text; box.append(n); return n; },
      add(el) { box.append(el); return el; },
      end() { (keys[focusKey] || root.querySelector('#extras-rows button') || controls()[0])?.focus(); },
    };
    return p;
  }
  function close() {
    if (!isOpen()) return;
    stopCapture();
    if (padWatch) quietUntil = performance.now() + 350;
    padWatch = null;
    delete document.documentElement.dataset.tune;
    root.hidden = true;
    back = null;
    document.activeElement?.blur();
    x.sfx.play('close');
    x.closed?.();
  }
  function goBack() { x.sfx.play('back'); (back || close)(); }
  /** On the page of a game the arrows go to the nearest control in that direction. */
  function near(dx, dy) {
    const from = document.activeElement?.getBoundingClientRect();
    if (!from || !root.contains(document.activeElement)) { move(1); return; }
    const mid = (r) => [r.left + r.width / 2, r.top + r.height / 2];
    const [fx, fy] = mid(from);
    let best = null;
    let least = Infinity;
    for (const el of controls()) {
      const r = el.getBoundingClientRect();
      if (el === document.activeElement || !r.width) continue;
      const [cx, cy] = mid(r);
      const ahead = dx ? (cx - fx) * dx : (cy - fy) * dy;
      // Only what is really on that side, not what overlaps.
      if (ahead <= 4 || (dy && (dy > 0 ? r.top < from.bottom - 4 : r.bottom > from.top + 4)) || (dx && (dx > 0 ? r.left < from.right - 4 : r.right > from.left + 4))) continue;
      const gap = dx ? Math.max(0, r.top - from.bottom, from.top - r.bottom) : Math.max(0, r.left - from.right, from.left - r.right);
      const far = ahead + gap * 3 + Math.abs(dx ? cy - fy : cx - fx) * 0.3;
      if (far < least) { least = far; best = el; }
    }
    if (!best) return;
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    x.sfx.play('move');
  }
  const isFull = () => root.classList.contains('full');
  function move(d, vertical) {
    const list = controls();
    if (!list.length) return;
    const at = list.indexOf(document.activeElement);
    // Below the last button there may be text to read: the arrows scroll it.
    const rows = $('#extras-rows');
    if (vertical && rows.querySelector('.up-notes') && at === list.length - 1) {
      const end = rows.scrollTop + rows.clientHeight >= rows.scrollHeight - 2;
      if (d > 0 ? !end : rows.scrollTop > 2) { rows.scrollBy({ top: d * 130, behavior: 'smooth' }); return; }
    }
    const step = vertical && document.activeElement?.closest('.ctl-grid') ? d * 2 : d; // the table has two columns
    const el = list[(at + step + list.length) % list.length];
    el.focus();
    el.scrollIntoView({ block: 'nearest' });
    x.sfx.play('move');
  }
  /** Returns true when the key was used here. */
  function onKey(e) {
    if (!isOpen()) return false;
    if (capture) { captureKey(e); return true; }
    const typing = document.activeElement?.tagName === 'INPUT';
    if (document.activeElement?.tagName === 'TEXTAREA' && e.key !== 'Escape' && e.key !== 'Tab') return true;
    const way = isFull() && { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); goBack(); }
    else if (way) { e.preventDefault(); near(...way); }
    else if (e.key === 'ArrowDown' || (e.key === 'ArrowRight' && !typing)) { e.preventDefault(); move(1, e.key === 'ArrowDown'); }
    else if (e.key === 'ArrowUp' || (e.key === 'ArrowLeft' && !typing)) { e.preventDefault(); move(-1, e.key === 'ArrowUp'); }
    else if (e.key === 'Delete' && document.activeElement?.closest('.ctl-grid')) document.activeElement.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    else if (e.key === 'Tab') { e.preventDefault(); move(e.shiftKey ? -1 : 1); }
    return true;
  }
  function onPad({ type, name }) {
    if (!isOpen()) return false;
    if (padWatch) { padWatch({ type, name }); return true; }
    if (type === 'release' || capture || performance.now() < quietUntil) return true;
    const way = isFull() && { DOWN: [0, 1], UP: [0, -1], RIGHT: [1, 0], LEFT: [-1, 0] }[name];
    if (way) near(...way);
    else if (name === 'UP' || name === 'LEFT') move(-1, name === 'UP');
    else if (name === 'DOWN' || name === 'RIGHT') move(1, name === 'DOWN');
    else if (name === 'A' && type === 'press') document.activeElement?.click();
    else if ((name === 'B' || name === 'START') && type === 'press') goBack();
    return true;
  }
  // Text question inside the panel (names and PIN).
  function ask(label, title, { secret = false, max = 30, onBack }, done) {
    const p = page(label, title, onBack);
    const form = document.createElement('form');
    form.className = 'ex-ask';
    const input = document.createElement('input');
    input.maxLength = max;
    input.autocomplete = 'off';
    if (secret) { input.type = 'password'; if (secret !== 'text') input.inputMode = 'numeric'; }
    const ok = document.createElement('button');
    ok.className = 'btn btn-primary';
    ok.textContent = 'OK';
    form.append(input, ok);
    form.addEventListener('submit', (e) => { e.preventDefault(); done(secret === 'text' ? input.value : input.value.trim()); });
    p.add(form);
    p.row('back', T('Volver', 'Back'), null, goBack);
    input.focus();
    return input;
  }

  // ---------- Music ----------
  function music(focus) {
    const m = window.music;
    const s = m.state;
    const p = page(T('Música', 'Music'), s.on ? m.title : T('Apagada', 'Off'), x.state.musicBack || close, focus);
    const go = (key, run) => () => { run(); music(key); };
    if (s.on) {
      p.row(s.paused ? 'play' : 'pause', s.paused ? T('Reproducir', 'Play') : T('Pausar', 'Pause'), null, go('pause', () => m.set({ paused: !s.paused })), 'pause');
      p.row('next', T('Siguiente', 'Next'), null, go('next', () => m.skip(1)), 'next');
      p.row('prev', T('Anterior', 'Previous'), null, go('prev', () => m.skip(-1)), 'prev');
      p.row('up', T('Subir volumen', 'Volume up'), `${s.volume} %`, go('up', () => m.set({ volume: Math.min(100, s.volume + 5), muted: false })), 'up');
      p.row('down', T('Bajar volumen', 'Volume down'), null, go('down', () => m.set({ volume: Math.max(0, s.volume - 5), muted: false })), 'down');
      p.row('mute', s.muted ? T('Activar sonido', 'Unmute') : T('Silenciar', 'Mute'), null, go('mute', () => m.set({ muted: !s.muted })), 'mute');
      p.row('pad', T('También al jugar', 'Also while playing'), s.inGame ? T('Sí', 'On') : 'No', go('game', () => m.set({ inGame: !s.inGame })), 'game');
    }
    p.row('music', s.on ? T('Quitar música', 'Turn music off') : T('Poner música', 'Turn music on'), null, go('on', () => m.set({ on: !s.on })), 'on');
    p.row('back', T('Volver', 'Back'), null, goBack);
    p.end();
  }

  // ---------- Collections ----------
  const START = () => [T('RPG', 'RPG'), T('Carreras', 'Racing'), T('Peleas', 'Fighting'), T('Para dos', 'For two')];
  const all = () => x.state.config.collections || Object.fromEntries(START().map((n) => [n, []]));
  const store = (c) => x.setConfig({ collections: c });
  async function addCollection(name) {
    const c = { ...all() };
    if (!name || name in c || Object.keys(c).length >= 30) return;
    c[name] = [];
    await store(c);
  }
  function collections() {
    const p = page('PixelCouch', T('Colecciones', 'Collections'), close);
    for (const [n, ids] of Object.entries(all())) {
      const b = p.row('stack', n, ids.length, () => { x.openCollection(n); close(); });
      if (!kidsOn()) b.addEventListener('contextmenu', (e) => { e.preventDefault(); remove(n); });
    }
    if (!kidsOn()) {
      p.row('plus', T('Nueva colección', 'New collection'), null, () => ask(T('Colecciones', 'Collections'), T('Nombre', 'Name'), { onBack: collections }, async (n) => { await addCollection(n); collections(); }));
      p.note(T('Clic derecho en una colección para borrarla.', 'Right-click a collection to delete it.'));
    }
    p.row('back', T('Volver', 'Back'), null, goBack);
    p.end();
  }
  function remove(n) {
    const p = page(T('Colecciones', 'Collections'), T(`¿Borrar «${n}»?`, `Delete “${n}”?`), collections);
    p.note(T('Los juegos no se borran.', 'The games are kept.'));
    p.row('back', T('Cancelar', 'Cancel'), null, goBack);
    p.row('trash', T('Borrar', 'Delete'), null, async () => { const c = { ...all() }; delete c[n]; await store(c); x.collectionRemoved(n); collections(); });
    p.end();
  }
  function gameCollections(g, focus, onBack) {
    const p = page(T('Colecciones', 'Collections'), g.title, onBack || (() => game(g)), focus);
    for (const [n, ids] of Object.entries(all())) {
      p.check(n, ids.includes(g.id), async () => {
        const c = { ...all() };
        c[n] = c[n].includes(g.id) ? c[n].filter((i) => i !== g.id) : [...c[n], g.id];
        await store(c);
        x.render();
        gameCollections(g, n, onBack);
      }, n);
    }
    p.row('plus', T('Nueva colección', 'New collection'), null, () => ask(g.title, T('Nombre', 'Name'), { onBack: () => gameCollections(g, null, onBack) }, async (n) => { await addCollection(n); gameCollections(g, null, onBack); }));
    p.row('back', T('Volver', 'Back'), null, goBack);
    p.end();
  }
  const game = (g, onBack) => window.ficha.open(g, onBack);

  // ---------- Keyboard and controllers ----------
  const PK = window.pixelKeys;
  let player = 0;
  let capture = null; // { kind, at, cell, timer, frame }
  let quietUntil = 0;
  const KEY_NAME = () => ({ 13: 'Enter', 16: 'Shift', 17: 'Ctrl', 18: 'Alt', 9: 'Tab', 37: '←', 38: '↑', 39: '→', 40: '↓', 91: 'Win', 92: 'Win', 46: T('Supr', 'Del'), 45: 'Ins', 36: T('Inicio', 'Home'), 35: T('Fin', 'End'), 33: T('RePág', 'PgUp'), 34: T('AvPág', 'PgDn') });
  function keyText(k) {
    if (!k) return '—';
    if (KEY_NAME()[k.code]) return KEY_NAME()[k.code];
    return (k.name && k.name.length === 1 ? k.name.toUpperCase() : k.name) || (k.code >= 48 && k.code <= 90 ? String.fromCharCode(k.code) : `#${k.code}`);
  }
  const PAD_NAME = () => ({
    BUTTON_1: 'A', BUTTON_2: 'B', BUTTON_3: 'X', BUTTON_4: 'Y', LEFT_TOP_SHOULDER: 'LB', RIGHT_TOP_SHOULDER: 'RB', LEFT_BOTTOM_SHOULDER: 'LT', RIGHT_BOTTOM_SHOULDER: 'RT',
    SELECT: 'Select', START: 'Start', LEFT_STICK: 'L3', RIGHT_STICK: 'R3', DPAD_UP: T('Cruceta ↑', 'D-pad ↑'), DPAD_DOWN: T('Cruceta ↓', 'D-pad ↓'), DPAD_LEFT: T('Cruceta ←', 'D-pad ←'), DPAD_RIGHT: T('Cruceta →', 'D-pad →'),
    'LEFT_STICK_Y:-1': T('Palanca ↑', 'Stick ↑'), 'LEFT_STICK_Y:+1': T('Palanca ↓', 'Stick ↓'), 'LEFT_STICK_X:-1': T('Palanca ←', 'Stick ←'), 'LEFT_STICK_X:+1': T('Palanca →', 'Stick →'),
    'RIGHT_STICK_Y:-1': T('Palanca der. ↑', 'R stick ↑'), 'RIGHT_STICK_Y:+1': T('Palanca der. ↓', 'R stick ↓'), 'RIGHT_STICK_X:-1': T('Palanca der. ←', 'R stick ←'), 'RIGHT_STICK_X:+1': T('Palanca der. →', 'R stick →'),
  });
  const padText = (l) => (l.length ? l.map((v) => PAD_NAME()[v] || v.replace('GAMEPAD_', T('Botón ', 'Button '))).join(' / ') : '—');
  const pads = () => [...(navigator.getGamepads?.() || [])].filter(Boolean);
  async function storeKeys(list, focus) {
    await x.setConfig({ keys: list });
    x.applyControls();
    keysPage(focus);
  }
  function stopCapture() {
    if (!capture) return;
    clearTimeout(capture.timer);
    cancelAnimationFrame(capture.frame);
    capture = null;
    quietUntil = performance.now() + 350; // the button just captured must not press the menu too
  }
  /** Waits for a key or a button for another page. */
  function captureFor(cell, kind, done, cancel) { startCapture(kind, 0, cell, '', { done, cancel }); }
  function startCapture(kind, at, cell, focus, more = {}) {
    const again = capture && capture.cell === cell;
    if (capture) { const c = capture; stopCapture(); c.cell.classList.remove('wait'); c.cell.textContent = c.text; }
    if (again) return;
    capture = { kind, at, cell, focus, text: cell.textContent, ...more };
    cell.classList.add('wait');
    cell.textContent = kind === 'key' ? T('Pulsa una tecla…', 'Press a key…') : T('Pulsa un botón…', 'Press a button…');
    capture.timer = setTimeout(() => { stopCapture(); (more.cancel || (() => keysPage(focus)))(); }, 8000);
    if (kind !== 'pad') return;
    let ready = false; // first let go of whatever opened this
    const look = () => {
      if (!capture) return;
      const gp = pads()[player] || (player === 0 ? pads()[0] : null);
      const now = gp ? PK.pressed(gp) : [];
      if (!now.length) ready = true;
      else if (ready && capture.done) { const { done } = capture; stopCapture(); x.sfx.play('save'); done(now[0]); return; }
      else if (ready) { const label = now[0]; stopCapture(); x.sfx.play('save'); storeKeys(PK.setPad(x.state.config.keys, player, at, label), focus); return; }
      capture.frame = requestAnimationFrame(look);
    };
    look();
  }
  function captureKey(e) {
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    const { kind, at, focus, done, cancel } = capture;
    if (e.key === 'Escape') { stopCapture(); (cancel || (() => keysPage(focus)))(); return; }
    if (kind !== 'key') return;
    if (done) { stopCapture(); done({ code: e.keyCode, name: e.key }); return; }
    const next = PK.setKey(x.state.config.keys, player, at, { code: e.keyCode, name: e.key });
    if (!next) { x.toast(T('PixelCouch ya usa esa tecla. Elige otra.', 'PixelCouch already uses that key. Choose another.'), 'error'); return; }
    stopCapture();
    x.sfx.play('save');
    storeKeys(next, focus);
  }
  function keysPage(focus) {
    const list = PK.clean(x.state.config.keys);
    const p = page(T('Controles', 'Controls'), T('Teclado y mando', 'Keyboard and controller'), close, focus);
    root.classList.add('wide');
    const tabs = document.createElement('div');
    tabs.className = 'segmented';
    [0, 1].forEach((n) => {
      const b = document.createElement('button');
      b.className = 'seg';
      b.setAttribute('aria-checked', String(n === player));
      b.textContent = T('Jugador ', 'Player ') + (n + 1);
      b.addEventListener('click', () => { player = n; x.sfx.play('move'); keysPage(); });
      tabs.append(b);
    });
    p.add(tabs);
    const gp = pads()[player];
    p.note(gp ? `${gp.id.replace(/\s*\(.*$/, '')}` : T('No hay mando para este jugador. Conéctalo y pulsa un botón.', 'No controller for this player. Connect it and press a button.'));
    const grid = document.createElement('div');
    grid.className = 'ctl-grid';
    for (const h of ['', T('Teclado', 'Keyboard'), T('Mando', 'Controller')]) { const e = document.createElement('b'); e.textContent = h; grid.append(e); }
    const ARROWS = { Up: T('Arriba', 'Up'), Down: T('Abajo', 'Down'), Left: T('Izquierda', 'Left'), Right: T('Derecha', 'Right') };
    let wanted = null;
    PK.BUTTONS.forEach((b, i) => {
      const tag = document.createElement('span');
      tag.className = `ctl-tag tag-${b.name.toLowerCase()}`;
      tag.textContent = ARROWS[b.name] || b.name;
      grid.append(tag);
      for (const kind of ['key', 'pad']) {
        const cell = document.createElement('button');
        const id = `${kind}${i}`;
        cell.className = 'ctl-cell';
        cell.textContent = kind === 'key' ? keyText(list[player].key[i]) : padText(list[player].pad[i]);
        cell.setAttribute('aria-label', `${tag.textContent}, ${kind === 'key' ? T('teclado', 'keyboard') : T('mando', 'controller')}: ${cell.textContent}`);
        cell.addEventListener('click', () => { x.sfx.play('select'); startCapture(kind, i, cell, id); });
        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          if (capture) return;
          storeKeys(kind === 'key' ? PK.setKey(x.state.config.keys, player, i, null) : PK.setPad(x.state.config.keys, player, i, null), id);
        });
        if (id === focus) wanted = cell;
        grid.append(cell);
      }
    });
    p.add(grid);
    p.note(T('Toca una casilla y pulsa la tecla o el botón. Supr o clic derecho la vacía. Vale para todos los juegos.', 'Pick a box and press the key or button. Del or right-click empties it. Used in every game.'));
    const LEVELS = ['off', 'soft', 'normal', 'strong'];
    const LEVEL_NAME = { off: T('Apagada', 'Off'), soft: T('Suave', 'Soft'), normal: 'Normal', strong: T('Fuerte', 'Strong') };
    const level = LEVELS.includes(x.state.config.rumble) ? x.state.config.rumble : 'normal';
    const vib = p.row('pad', T('Vibración', 'Vibration'), LEVEL_NAME[level], async () => { await x.setConfig({ rumble: LEVELS[(LEVELS.indexOf(level) + 1) % 4] }); x.applyControls(); keysPage('vib'); });
    if (focus === 'vib') wanted = vib;
    p.row('play', T('Probar vibración', 'Test vibration'), null, () => {
      const gp = pads()[player] || pads()[0];
      if (!gp) x.toast(T('No hay ningún mando conectado', 'No controller connected'), 'error');
      else if (!window.rumble.shake(gp, 1, level === 'off' ? 'normal' : level)) x.toast(T('Este mando no tiene vibración o Windows no la permite', 'This controller has no vibration, or Windows does not allow it'), 'error');
    });
    p.row('restart', T('Valores normales', 'Defaults'), null, () => { const d = PK.clean(x.state.config.keys); d[player] = PK.defaults()[player]; storeKeys(d); });
    p.row('back', T('Volver', 'Back'), null, goBack);
    if (wanted) wanted.focus(); else grid.querySelector('.ctl-cell').focus();
  }

  // ---------- Controls of one game ----------
  const BTN = ['A', 'B', 'X', 'Y', 'L', 'R', 'Select', 'Start'];
  const plain = () => ({ as: [0, 1, 2, 3, 4, 5, 6, 7], turbo: [] });
  function gameControls(id) {
    const c = x.state.config.controls?.[id];
    const ok = c && Array.isArray(c.as) && c.as.length === 8 && c.as.every((k) => Number.isInteger(k) && k >= 0 && k < 8) && Array.isArray(c.turbo);
    return ok ? c : plain();
  }
  function controlsPage(g, focus, onBack) {
    const c = gameControls(g.id);
    const put = async (next, key) => {
      const map = { ...(x.state.config.controls || {}) };
      if (next) map[g.id] = next; else delete map[g.id];
      await x.setConfig({ controls: map });
      x.applyControls();
      controlsPage(g, key, onBack);
    };
    const p = page(T('Controles', 'Controls'), T('Solo para este juego', 'Only for this game'), onBack || close, focus);
    p.note(T('Elige un botón para cambiar lo que hace. Si otro ya hacía eso, los dos se intercambian.', 'Choose a button to change what it does. If another one already did that, the two swap.'));
    BTN.forEach((n, i) => p.row('pad', T('Botón ', 'Button ') + n, BTN[c.as[i]], () => { const as = [...c.as]; const was = as[i]; as[i] = (was + 1) % 8; const other = c.as.indexOf(as[i]); if (other >= 0) as[other] = was; put({ ...c, as }, n); }, n));
    p.note(T('Turbo: se repite solo mientras lo mantienes.', 'Turbo: repeats by itself while held.'));
    BTN.slice(0, 6).forEach((n) => p.check(`Turbo ${n}`, c.turbo.includes(n), () => put({ ...c, turbo: c.turbo.includes(n) ? c.turbo.filter((k) => k !== n) : [...c.turbo, n] }, `t${n}`), `t${n}`));
    p.row('restart', T('Valores normales', 'Defaults'), null, () => put(null, 'A'));
    p.row('back', T('Volver', 'Back'), null, goBack);
    p.end();
  }

  // ---------- Replaced saves ----------
  let urls = [];
  async function trash(g, load) {
    urls.forEach(URL.revokeObjectURL);
    urls = [];
    const list = await x.api.trashList(g.id);
    const p = page(T('Papelera', 'Trash'), T('Partidas reemplazadas', 'Replaced saves'), close);
    if (!list.length) p.note(T('Está vacía.', 'It is empty.'));
    for (const s of list) {
      const png = await x.api.trashRead(s.name, 'png');
      let url = '';
      if (png) { url = URL.createObjectURL(new Blob([png], { type: 'image/png' })); urls.push(url); }
      p.shot(url, T('Ranura ', 'Slot ') + s.slot, new Date(s.time).toLocaleString(window.i18n.locale(), { dateStyle: 'medium', timeStyle: 'short' }), async () => {
        const d = await x.api.trashRead(s.name, 'state');
        close();
        if (d) load(d);
      });
    }
    p.row('back', T('Volver', 'Back'), null, goBack);
    p.end();
  }

  // ---------- Backup ----------
  function backup() {
    const p = page(T('Partidas', 'Saves'), T('Copia de mis partidas', 'Copy of my saves'), close);
    p.note(T('Un solo archivo con tus partidas, capturas y trucos. Lo que se reemplace va a la papelera.', 'One file with your saves, pictures and cheats. Anything replaced goes to the trash.'));
    p.row('cloud', T('Copia automática', 'Automatic copy'), null, () => window.desk.autoCopy());
    p.row('box', T('Guardar una copia', 'Save a copy'), null, async () => { const r = await x.api.backupSave(); if (r) x.toast(r.ok ? T(`${r.count} archivos guardados`, `${r.count} files saved`) : T('No se pudo guardar', 'Could not save'), r.ok ? '' : 'error'); });
    p.row('load', T('Recuperar una copia', 'Restore a copy'), null, async () => { const r = await x.api.backupLoad(); if (r) x.toast(r.ok ? T(`${r.count} archivos recuperados`, `${r.count} files restored`) : T('Ese archivo no es una copia válida', 'That file is not a valid copy'), r.ok ? '' : 'error'); });
    p.row('back', T('Volver', 'Back'), null, goBack);
    p.end();
  }

  // ---------- Kids mode ----------
  const kids = () => ({ on: false, games: [], limit: 60, day: '', used: 0, ...(x?.state.config?.kids || {}) });
  const kidsOn = () => kids().on;
  const today = () => new Date().toLocaleDateString('sv');
  const used = () => (kids().day === today() ? kids().used : 0);
  const kidsOver = () => kidsOn() && kids().limit > 0 && used() >= kids().limit;
  const kidsAllows = (g) => !kidsOn() || kids().games.includes(g.id);
  const setKids = (patch) => x.setConfig({ kids: { ...kids(), ...patch } });
  /** Runs at once, or after the PIN while kids mode is on. */
  function grownUp(run) {
    if (!kidsOn()) { run(); return; }
    ask(T('Modo niños', 'Kids mode'), T('Escribe el PIN', 'Type the PIN'), { secret: true, max: 8, onBack: close }, async (pin) => {
      if (await x.api.kidsCheck(pin)) { close(); run(); } else x.toast(T('PIN incorrecto', 'Wrong PIN'), 'error');
    });
  }
  function kidsPage(focus) {
    const k = kids();
    const p = page(T('Ajustes', 'Settings'), T('Modo niños', 'Kids mode'), close, focus);
    p.note(T('Solo se ven los juegos que elijas, con un tiempo por día. Para salir se pide el PIN.', 'Only the games you choose are shown, with a daily time. Leaving asks for the PIN.'));
    p.row('kids', k.on ? T('Apagar modo niños', 'Turn kids mode off') : T('Encender modo niños', 'Turn kids mode on'), null, async () => {
      if (k.on) { await setKids({ on: false }); close(); x.kidsChanged(); return; }
      if (!k.games.length) { x.toast(T('Primero elige los juegos', 'Choose the games first'), 'error'); return; }
      ask(T('Modo niños', 'Kids mode'), T('Crea un PIN de 4 a 8 números', 'Create a PIN, 4 to 8 digits'), { secret: true, max: 8, onBack: () => kidsPage() }, async (pin) => {
        if (!/^\d{4,8}$/.test(pin)) { x.toast(T('Usa de 4 a 8 números', 'Use 4 to 8 digits'), 'error'); return; }
        await x.api.kidsSetPin(pin);
        await setKids({ on: true });
        close();
        x.kidsChanged();
      });
    }, 'on');
    p.row('check', T('Juegos permitidos', 'Allowed games'), k.games.length, () => kidsGames());
    p.row('clock', T('Tiempo por día', 'Time per day'), k.limit ? `${k.limit} min` : T('Sin límite', 'No limit'), async () => { await setKids({ limit: k.limit >= 120 ? 0 : k.limit + 15 }); kidsPage('limit'); }, 'limit');
    p.row('back', T('Volver', 'Back'), null, goBack);
    p.end();
  }
  function kidsGames() {
    const p = page(T('Modo niños', 'Kids mode'), T('Juegos permitidos', 'Allowed games'), () => kidsPage());
    p.row('check', T('Listo', 'Done'), null, () => kidsPage());
    for (const g of x.state.games) {
      p.check(g.title, kids().games.includes(g.id), async (b) => {
        const on = !kids().games.includes(g.id);
        await setKids({ games: on ? [...kids().games, g.id] : kids().games.filter((i) => i !== g.id) });
        b.querySelector('em').textContent = on ? '●' : '○';
      });
    }
    p.end();
  }
  async function kidsMinute() {
    if (!kidsOn()) return 'ok';
    await setKids({ day: today(), used: used() + 1 });
    if (kidsOver()) return 'over';
    return kids().limit > 0 && kids().limit - used() === 5 ? 'five' : 'ok';
  }

  return {
    init(tools) {
      x = tools;
      root = $('#extras');
      root.addEventListener('click', (e) => { if (e.target === root) goBack(); });
      $('#extras-close').addEventListener('click', () => close());
    },
    isOpen, close, onKey, onPad, T, page, ask, goBack, watchPad: (fn) => { padWatch = fn; },
    wide: () => root.classList.add('wide'),
    full: () => root.classList.add('full'),
    addNote(text) { const n = document.createElement('p'); n.className = 'view-note'; n.textContent = text; $('#extras-rows').append(n); },
    music, collections, game, keysPage, controlsPage, gameControls, trash, backup, kidsPage, grownUp,
    kidsOn, kidsOver, kidsAllows, kidsMinute,
    collection: (n) => all()[n] || [], collectionsAll: all, gameCollections, svg, keyText, padText, capture: captureFor,
  };
})();

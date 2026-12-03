// Pages shown in one panel: music, collections, kids mode, saves, controls of a game and replaced saves.
// app.js passes what they need through init().
window.extras = (() => {
  'use strict';
  const T = (es, en) => (window.i18n.lang === 'es' ? es : en);
  const $ = (s) => document.querySelector(s);
  let x = null; // { api, state, sfx, toast, setConfig, render, launch, gameById, player }
  let root;
  let back = null;

  const ICONS = {
    play: 'M7 4.5v15l12-7.5z', pause: 'M8 5v14M16 5v14', next: 'M5 5v14l9-7zM18.5 5v14', prev: 'M19 5v14l-9-7zM5.5 5v14',
    up: 'M4 9.5h3.5l4.5-4v13l-4.5-4H4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11', down: 'M5 12h14', mute: 'M4 9.5h3.5l4.5-4v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5',
    music: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', pad: 'M8 7h8a5 5 0 0 1 5 5v2.5a2.8 2.8 0 0 1-5 1.7l-1-1.2H9l-1 1.2a2.8 2.8 0 0 1-5-1.7V12a5 5 0 0 1 5-5z',
    back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', stack: 'M12 3.5l8.5 4.5-8.5 4.5L3.5 8zM3.5 12l8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
    kids: 'M12 3.5a4 4 0 0 1 0 8 4 4 0 0 1 0-8zM5 20.5a7 7 0 0 1 14 0', clock: 'M12 3.5a8.5 8.5 0 0 1 0 17 8.5 8.5 0 0 1 0-17zM12 7.5v5l3.2 2', box: 'M4 8l8-4.5L20 8v8l-8 4.5L4 16zM4 8l8 4.5L20 8M12 12.5v8',
    load: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M4 19.5h16', restart: 'M20 12a8 8 0 1 1-2.6-5.9M20.5 3.5V8H16', check: 'M5 12.5l4.5 4.5L19 7', trash: 'M4.5 7h15M9.5 7V4h5v3M6.5 7l1 13h9l1-13',
  };
  const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

  // ---------- Panel ----------
  const isOpen = () => !!root && !root.hidden;
  const controls = () => [...root.querySelectorAll('button, input')].filter((e) => !e.disabled);
  function page(label, title, onBack, focusKey) {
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
    root.hidden = true;
    back = null;
    document.activeElement?.blur();
    x.sfx.play('close');
    x.closed?.();
  }
  function goBack() { x.sfx.play('back'); (back || close)(); }
  function move(d) {
    const list = controls();
    if (!list.length) return;
    const at = list.indexOf(document.activeElement);
    const el = list[(at + d + list.length) % list.length];
    el.focus();
    el.scrollIntoView({ block: 'nearest' });
    x.sfx.play('move');
  }
  /** Returns true when the key was used here. */
  function onKey(e) {
    if (!isOpen()) return false;
    const typing = document.activeElement?.tagName === 'INPUT';
    if (e.key === 'Escape') { e.preventDefault(); goBack(); }
    else if (e.key === 'ArrowDown' || (e.key === 'ArrowRight' && !typing)) { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp' || (e.key === 'ArrowLeft' && !typing)) { e.preventDefault(); move(-1); }
    else if (e.key === 'Tab') { e.preventDefault(); move(e.shiftKey ? -1 : 1); }
    return true;
  }
  function onPad({ type, name }) {
    if (!isOpen()) return false;
    if (type === 'release') return true;
    if (name === 'UP' || name === 'LEFT') move(-1);
    else if (name === 'DOWN' || name === 'RIGHT') move(1);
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
    if (secret) { input.type = 'password'; input.inputMode = 'numeric'; }
    const ok = document.createElement('button');
    ok.className = 'btn btn-primary';
    ok.textContent = 'OK';
    form.append(input, ok);
    form.addEventListener('submit', (e) => { e.preventDefault(); done(input.value.trim()); });
    p.add(form);
    p.row('back', T('Volver', 'Back'), null, goBack);
    input.focus();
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
  function gameCollections(g, focus) {
    const p = page(T('Colecciones', 'Collections'), g.title, () => game(g), focus);
    for (const [n, ids] of Object.entries(all())) {
      p.check(n, ids.includes(g.id), async () => {
        const c = { ...all() };
        c[n] = c[n].includes(g.id) ? c[n].filter((i) => i !== g.id) : [...c[n], g.id];
        await store(c);
        x.render();
        gameCollections(g, n);
      }, n);
    }
    p.row('plus', T('Nueva colección', 'New collection'), null, () => ask(g.title, T('Nombre', 'Name'), { onBack: () => gameCollections(g) }, async (n) => { await addCollection(n); gameCollections(g); }));
    p.row('back', T('Volver', 'Back'), null, goBack);
    p.end();
  }
  async function game(g) {
    const slots = await x.api.listSlots(g.id);
    const started = slots.some((s) => s.slot === 'auto' && s.exists);
    const fav = x.state.config.favorites.includes(g.id);
    const p = page(T('Juego', 'Game'), g.title, close);
    p.row('play', started ? T('Seguir jugando', 'Continue playing') : T('Jugar', 'Play'), null, () => { close(); x.launch(g, { resume: started }); });
    if (started) p.row('restart', T('Empezar desde el inicio', 'Start over'), null, () => { close(); x.launch(g, {}); });
    p.row('star', fav ? T('Quitar de favoritos', 'Remove from favorites') : T('Agregar a favoritos', 'Add to favorites'), null, () => { close(); x.toggleFavorite(g); });
    if (!kidsOn()) p.row('stack', T('Colecciones', 'Collections'), null, () => gameCollections(g));
    p.row('back', T('Volver', 'Back'), null, goBack);
    p.end();
  }

  // ---------- Controls of one game ----------
  const BTN = ['A', 'B', 'X', 'Y', 'L', 'R', 'Select', 'Start'];
  const plain = () => ({ as: [0, 1, 2, 3, 4, 5, 6, 7], turbo: [] });
  function gameControls(id) {
    const c = x.state.config.controls?.[id];
    const ok = c && Array.isArray(c.as) && c.as.length === 8 && c.as.every((k) => Number.isInteger(k) && k >= 0 && k < 8) && Array.isArray(c.turbo);
    return ok ? c : plain();
  }
  function controlsPage(g, focus) {
    const c = gameControls(g.id);
    const put = async (next, key) => {
      const map = { ...(x.state.config.controls || {}) };
      if (next) map[g.id] = next; else delete map[g.id];
      await x.setConfig({ controls: map });
      x.applyControls();
      controlsPage(g, key);
    };
    const p = page(T('Controles', 'Controls'), T('Solo para este juego', 'Only for this game'), close, focus);
    p.note(T('Elige un botón para cambiar lo que hace.', 'Choose a button to change what it does.'));
    BTN.forEach((n, i) => p.row('pad', T('Botón ', 'Button ') + n, BTN[c.as[i]], () => { const as = [...c.as]; as[i] = (as[i] + 1) % 8; put({ ...c, as }, n); }, n));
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
    isOpen, close, onKey, onPad, T,
    music, collections, game, controlsPage, gameControls, trash, backup, kidsPage, grownUp,
    kidsOn, kidsOver, kidsAllows, kidsMinute,
    collection: (n) => all()[n] || [],
  };
})();

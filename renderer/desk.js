// What makes the library a program of the PC: right-click menu, choosing several games, folders, profiles,
// state and notes, statistics, check of the files, settings of each game, timeline and combined buttons.
window.desk = (() => {
  'use strict';
  const E = window.extras;
  const T = E.T;
  const M = window.pixelMacros;
  const $ = (s) => document.querySelector(s);
  let x = null; // same tools as more.js, plus the ones of the library
  const back = (p) => { p.row('back', T('Volver', 'Back'), null, E.goBack); p.end(); };
  const fileName = (p) => p.split(/[\\/]/).pop();
  const games = (n) => T(n === 1 ? '1 juego' : `${n} juegos`, n === 1 ? '1 game' : `${n} games`);

  // ---------- Right-click menu ----------
  const box = $('#menu');
  function openMenu(px, py, items) {
    box.replaceChildren(...items.filter(Boolean).map((i) => {
      if (i === '-') return document.createElement('hr');
      const b = document.createElement('button');
      b.setAttribute('role', 'menuitem');
      b.innerHTML = E.svg(i[0]);
      const s = document.createElement('span');
      s.textContent = i[1];
      b.append(s);
      if (i[3]) b.className = 'danger';
      b.addEventListener('click', () => { closeMenu(); x.sfx.play('select'); i[2](); });
      return b;
    }));
    box.hidden = false;
    const r = box.getBoundingClientRect();
    box.style.left = `${Math.max(8, Math.min(px, innerWidth - r.width - 8))}px`;
    box.style.top = `${Math.max(8, Math.min(py, innerHeight - r.height - 8))}px`;
    box.querySelector('button').focus();
    x.sfx.play('open');
  }
  function closeMenu() { if (box.hidden) return false; box.hidden = true; return true; }
  document.addEventListener('pointerdown', (e) => { if (!box.contains(e.target)) closeMenu(); }, true);
  window.addEventListener('blur', closeMenu);
  window.addEventListener('resize', closeMenu);
  document.addEventListener('scroll', closeMenu, true);
  /** Returns true when the key was used by the menu. */
  function onKey(e) {
    if (box.hidden) return false;
    const list = [...box.querySelectorAll('button')];
    const at = list.indexOf(document.activeElement);
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length].focus(); }
    return true;
  }
  async function menu(g, px, py) {
    const some = picked();
    if (some.length > 1 && some.includes(g)) { openMenu(px, py, manyItems(some)); return; }
    const started = (await x.api.listSlots(g.id)).some((s) => s.slot === 'auto' && s.exists);
    const fav = x.state.config.favorites.includes(g.id);
    openMenu(px, py, [
      ['play', started ? T('Seguir jugando', 'Continue playing') : T('Jugar', 'Play'), () => x.launch(g, { resume: started })],
      started && ['restart', T('Empezar desde el inicio', 'Start over'), () => x.launch(g, {})],
      '-',
      ['star', fav ? T('Quitar de favoritos', 'Remove from favorites') : T('Agregar a favoritos', 'Add to favorites'), () => x.toggleFavorite(g)],
      ['stack', T('Colecciones…', 'Collections…'), () => E.gameCollections(g, null, E.close)],
      ['note', T('Estado y nota…', 'State and note…'), () => marks(g, E.close)],
      ['text', T('Notas y pistas…', 'Notes and hints…'), () => window.plus.notes(g)],
      ['flag', T('Retos…', 'Challenges…'), () => window.plus.runs(g)],
      ['bars', T('Ajustes de este juego…', 'Settings of this game…'), () => playPage(g, E.close)],
      '-',
      ['info', T('Ver ficha', 'Open its page'), () => window.ficha.open(g, E.close)],
      ['image', T('Cambiar carátula…', 'Change box art…'), () => window.more.cover(g)],
      ['text', T('Cambiar nombre…', 'Change name…'), () => window.more.rename(g, E.close)],
      ['link', T('Crear acceso directo en el escritorio', 'Create a desktop shortcut'), () => shortcut(g)],
      ['folder', T('Abrir su carpeta', 'Open its folder'), () => x.api.showGame(g.path)],
      '-',
      ['check', T('Elegir varios', 'Choose several'), () => x.pick(g)],
      ['eye', T('Quitar de la biblioteca', 'Take out of the library'), () => hide([g])],
    ]);
  }
  async function shortcut(g) {
    const ok = await x.api.shortcut(g.id);
    x.sfx.play(ok ? 'save' : 'error');
    x.toast(ok ? T(`Acceso directo de «${g.title}» en el escritorio`, `Shortcut of “${g.title}” on the desktop`) : T('No se pudo crear el acceso directo', 'The shortcut could not be created'), ok ? '' : 'error');
  }

  // ---------- Several games at once ----------
  const picked = () => x.state.games.filter((g) => x.state.picked.has(g.id));
  const manyItems = (list) => [
    ['star', T('Agregar a favoritos', 'Add to favorites'), () => favorites(list)],
    ['stack', T('Poner en una colección…', 'Put in a collection…'), () => intoCollection(list)],
    ['note', T('Marcar como…', 'Mark as…'), () => markMany(list)],
    '-',
    ['eye', T(`Quitar ${list.length} de la biblioteca`, `Take ${list.length} out of the library`), () => hide(list)],
  ];
  async function favorites(list) {
    await x.setConfig({ favorites: [...new Set([...x.state.config.favorites, ...list.map((g) => g.id)])] });
    x.pickNone();
    x.toast(T(`★ ${games(list.length)} en favoritos`, `★ ${games(list.length)} in favorites`));
  }
  function intoCollection(list) {
    const p = E.page(T('Colecciones', 'Collections'), games(list.length), E.close);
    const add = async (n) => {
      const c = { ...E.collectionsAll() };
      c[n] = [...new Set([...(c[n] || []), ...list.map((g) => g.id)])];
      await x.setConfig({ collections: c });
      E.close();
      x.pickNone();
      x.toast(T(`${games(list.length)} en «${n}»`, `${games(list.length)} in “${n}”`));
    };
    for (const [n, ids] of Object.entries(E.collectionsAll())) p.row('stack', n, ids.length, () => add(n));
    p.row('plus', T('Nueva colección', 'New collection'), null, () => E.ask(T('Colecciones', 'Collections'), T('Nombre', 'Name'), { onBack: () => intoCollection(list) }, (n) => { if (n) add(n); }));
    const now = x.state.view.startsWith('col:') ? x.state.view.slice(4) : '';
    if (now) {
      p.row('trash', T(`Sacar de «${now}»`, `Take out of “${now}”`), null, async () => {
        const out = new Set(list.map((g) => g.id));
        await x.setConfig({ collections: { ...E.collectionsAll(), [now]: E.collection(now).filter((i) => !out.has(i)) } });
        E.close();
        x.pickNone();
      });
    }
    back(p);
  }
  function markMany(list) {
    const p = E.page(T('Estado', 'State'), games(list.length), E.close);
    for (const s of ['todo', 'now', 'done', '']) {
      p.row(s ? STATUS_ICON[s] : 'back', statusName(s), null, async () => {
        const all = { ...x.state.config.marks };
        for (const g of list) putMark(all, g.id, { status: s });
        await x.setConfig({ marks: all });
        E.close();
        x.pickNone();
      });
    }
    back(p);
  }
  /** Out of sight only. The file and the saves stay. */
  async function hide(list) {
    await x.setConfig({ hidden: [...new Set([...x.state.config.hidden, ...list.map((g) => g.id)])] });
    x.pickNone();
    await x.reload();
    x.sfx.play('back');
    x.toast(T(`${games(list.length)} fuera de la biblioteca. Vuelve en Ajustes › Carpetas de juegos`, `${games(list.length)} out of the library. Bring back in Settings › Game folders`));
  }

  // ---------- Folders ----------
  function folders(focus) {
    const c = x.state.config;
    const p = E.page(T('Biblioteca', 'Library'), T('Carpetas de juegos', 'Game folders'), E.close, focus);
    p.note(T('Al copiar un juego en cualquiera de ellas aparece solo.', 'A game copied into any of them shows up by itself.'));
    p.row('folder', c.romFolder || T('Elegir carpeta', 'Choose a folder'), T('Principal', 'Main'), async () => { E.close(); x.pickFolder(); }).title = c.romFolder;
    for (const d of c.folders) p.row('folder', d, '✕', () => dropFolder(d)).title = d;
    if (c.romFolder) {
      p.row('plus', T('Agregar otra carpeta', 'Add another folder'), null, async () => {
        const r = await x.api.addFolder();
        if (!r) return;
        if (!r.ok) { x.toast(T('Esa carpeta ya está incluida', 'That folder is already included'), 'error'); return; }
        await x.refresh();
        folders('add');
      }, 'add');
    }
    if (x.state.hidden.length) p.row('eye', T('Juegos quitados', 'Games taken out'), x.state.hidden.length, () => hiddenGames());
    p.row('search', T('Buscar repetidos y dañados', 'Find repeated and damaged'), null, () => check());
    back(p);
  }
  function dropFolder(d) {
    const p = E.page(T('Carpetas de juegos', 'Game folders'), T('¿Dejar de mirar esta carpeta?', 'Stop looking in this folder?'), () => folders());
    p.note(T(`${d} — Sus archivos no se borran.`, `${d} — Its files are not deleted.`));
    p.row('back', T('Cancelar', 'Cancel'), null, E.goBack);
    p.row('eye', T('Dejar de mirarla', 'Stop looking'), null, async () => { await x.api.dropFolder(d); await x.refresh(); folders(); });
    p.end();
  }
  function hiddenGames() {
    const p = E.page(T('Carpetas de juegos', 'Game folders'), T('Juegos quitados', 'Games taken out'), () => folders());
    p.note(T('Toca uno para que vuelva.', 'Pick one to bring it back.'));
    const show = async (ids) => { const out = new Set(ids); await x.setConfig({ hidden: x.state.config.hidden.filter((i) => !out.has(i)) }); await x.reload(); if (x.state.hidden.length) hiddenGames(); else folders(); };
    if (x.state.hidden.length > 1) p.row('restart', T('Que vuelvan todos', 'Bring all back'), null, () => show(x.state.hidden.map((g) => g.id)));
    for (const g of x.state.hidden) p.row('eye', g.title, null, () => show([g.id]));
    back(p);
  }

  // ---------- Repeated and damaged files ----------
  let progress = null;
  const WHY = () => ({ short: T('Está incompleto', 'It is incomplete'), empty: T('Está vacío por dentro', 'It is empty inside'), header: T('No parece un juego de SNES', 'It does not look like a SNES game'), zip: T('El .zip no abre o no trae un juego', 'The .zip does not open or has no game'), read: T('No se puede leer', 'It cannot be read') });
  async function check() {
    const p = E.page(T('Biblioteca', 'Library'), T('Repetidos y dañados', 'Repeated and damaged'), () => folders());
    const n = p.note(T('Revisando…', 'Checking…'));
    progress = (r) => { n.textContent = T(`Revisando… ${r.done} de ${r.total}`, `Checking… ${r.done} of ${r.total}`); };
    back(p);
    const r = await x.api.checkLibrary();
    progress = null;
    if (!r || !n.isConnected) return;
    showCheck(r);
  }
  function showCheck(r) {
    const p = E.page(T('Biblioteca', 'Library'), T('Repetidos y dañados', 'Repeated and damaged'), () => folders());
    const again = () => showCheck(r);
    p.note(T(`${games(r.total)} revisados.`, `${games(r.total)} checked.`) + (r.same.length || r.damaged.length ? '' : T(' Todo está bien.', ' Everything is fine.')));
    if (r.damaged.length) p.note(T('Quizá dañados. Un juego casero o modificado puede salir aquí y funcionar.', 'Maybe damaged. A homemade or changed game may be listed and still work.'));
    for (const d of r.damaged) p.row('info', fileName(d.path), WHY()[d.why], () => oneFile(d.path, r, again));
    if (r.same.length) p.note(T('Repetidos: el mismo juego guardado más de una vez.', 'Repeated: the same game stored more than once.'));
    r.same.forEach((l, i) => l.forEach((f) => p.row('copy', fileName(f), T(`Grupo ${i + 1}`, `Group ${i + 1}`), () => oneFile(f, r, again)).title = f));
    back(p);
  }
  function oneFile(f, r, onBack) {
    const p = E.page(T('Archivo', 'File'), fileName(f), onBack);
    p.note(f);
    p.row('folder', T('Abrir su carpeta', 'Open its folder'), null, () => x.api.showGame(f));
    const without = () => ({ ...r, damaged: r.damaged.filter((d) => d.path !== f), same: r.same.map((l) => l.filter((o) => o !== f)).filter((l) => l.length > 1) });
    const g = x.state.games.find((o) => o.path === f);
    // Two identical copies with the same name count as one game, and would go together.
    if (g && x.state.games.filter((o) => o.id === g.id).length === 1) p.row('eye', T('Quitar de la biblioteca, sin borrar', 'Take out of the library, not deleted'), null, async () => { await hide([g]); showCheck(without()); });
    p.row('trash', T('Enviar a la Papelera de Windows', 'Send to the Windows recycle bin'), null, () => {
      const q = E.page(T('Papelera de Windows', 'Windows recycle bin'), T(`¿Enviar «${fileName(f)}»?`, `Send “${fileName(f)}”?`), () => oneFile(f, r, onBack));
      q.note(T('Se puede recuperar desde la Papelera. Tus partidas no se tocan.', 'It can be recovered from the recycle bin. Your saves are not touched.'));
      q.row('back', T('Cancelar', 'Cancel'), null, E.goBack);
      q.row('trash', T('Enviar a la Papelera', 'Send to the recycle bin'), null, async () => {
        if (!(await x.api.trashGames([f]))) { x.toast(T('No se pudo enviar a la Papelera', 'It could not be sent to the recycle bin'), 'error'); return; }
        await x.reload();
        showCheck(without());
      });
      q.end();
    });
    back(p);
  }

  // ---------- State, stars and note ----------
  const STATUS_ICON = { todo: 'clock', now: 'play', done: 'trophy' };
  const statusName = (s) => ({ todo: T('Pendiente', 'To play'), now: T('Jugando', 'Playing'), done: T('Terminado', 'Finished') })[s] || T('Sin estado', 'No state');
  const mark = (id) => ({ status: '', stars: 0, note: '', ...(x.state.config.marks[id] || {}) });
  function putMark(all, id, patch) {
    const m = { status: '', stars: 0, note: '', ...(all[id] || {}), ...patch };
    if (m.status || m.stars || m.note) all[id] = m; else delete all[id];
  }
  async function setMark(id, patch) { const all = { ...x.state.config.marks }; putMark(all, id, patch); await x.setConfig({ marks: all }); x.render(); }
  function marks(g, onBack, focus) {
    const m = mark(g.id);
    const again = (key) => marks(g, onBack, key);
    const p = E.page(T('Estado y nota', 'State and note'), g.title, onBack, focus);
    for (const s of ['todo', 'now', 'done']) p.row(STATUS_ICON[s], statusName(s), m.status === s ? '●' : '○', async () => { await setMark(g.id, { status: m.status === s ? '' : s }); again(s); }, s);
    p.row('star', T('Mi nota', 'My score'), m.stars ? '★'.repeat(m.stars) + '☆'.repeat(5 - m.stars) : T('Sin nota', 'No score'), async () => { await setMark(g.id, { stars: (m.stars + 1) % 6 }); again('stars'); }, 'stars');
    p.row('text', T('Comentario', 'Comment'), null, () => {
      const input = E.ask(T('Comentario', 'Comment'), g.title, { max: 300, onBack: again }, async (note) => { await setMark(g.id, { note }); again('note'); });
      input.value = m.note;
    }, 'note');
    if (m.note) p.note(m.note);
    back(p);
  }

  // ---------- Statistics ----------
  async function stats() {
    const p = E.page('PixelCouch', T('Estadísticas', 'Statistics'), E.close);
    E.wide();
    const days = await x.api.days();
    const s = window.pixelStats.summary(days, x.state.stats, new Date().toLocaleDateString('sv'));
    const time = window.more.playTime;
    const facts = document.createElement('div');
    facts.className = 'numbers';
    const fact = (label, value) => { const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = value; const l = document.createElement('small'); l.textContent = label; d.append(b, l); facts.append(d); };
    const dayCount = (n) => T(n === 1 ? '1 día' : `${n} días`, n === 1 ? '1 day' : `${n} days`);
    const thisWeek = s.weeks[s.weeks.length - 1].seconds;
    fact(T('Esta semana', 'This week'), thisWeek ? time(thisWeek) : '0 min');
    fact(T('Días seguidos', 'Days in a row'), dayCount(s.streak));
    fact(T('Mejor racha', 'Best streak'), dayCount(s.best));
    fact(T('En total', 'In total'), s.total ? time(s.total) : '0 min');
    p.add(facts);
    p.note(T('Tiempo por semana (cuenta desde la versión 1.6)', 'Time per week (counted since version 1.6)'));
    const chart = document.createElement('div');
    chart.className = 'weeks';
    const most = Math.max(...s.weeks.map((w) => w.seconds), 1);
    for (const w of s.weeks) {
      const col = document.createElement('div');
      const n = document.createElement('small');
      n.textContent = w.seconds ? (w.seconds < 3600 ? `${Math.max(1, Math.floor(w.seconds / 60))} min` : `${(w.seconds / 3600).toFixed(1)} h`) : '';
      const bar = document.createElement('i');
      bar.style.height = `${(w.seconds / most) * 100}%`;
      const area = document.createElement('div');
      area.append(n, bar);
      const d = document.createElement('small');
      d.textContent = new Date(`${w.start}T12:00:00`).toLocaleDateString(window.i18n.locale(), { day: 'numeric', month: 'short' });
      col.append(area, d);
      chart.append(col);
    }
    p.add(chart);
    p.note(T('Más jugados', 'Most played'));
    const known = s.top.map((g) => ({ g: x.gameById(g.id), time: g.time })).filter((o) => o.g).slice(0, 8);
    if (!known.length) p.note(T('Todavía nada. Juega un rato y vuelve.', 'Nothing yet. Play a while and come back.'));
    for (const o of known) p.row('play', o.g.title, time(o.time), () => window.ficha.open(o.g, stats));
    const done = Object.values(x.state.config.marks).filter((m) => m.status === 'done').length;
    if (done) p.note(T(`🏁 ${games(done)} terminados`, `🏁 ${games(done)} finished`));
    back(p);
  }

  // ---------- Who plays ----------
  const people = () => [{ id: '', name: x.state.config.mainProfile || T('Principal', 'Main') }, ...x.state.config.profiles];
  const who = () => people().find((o) => o.id === x.state.config.profile)?.name || '';
  function profiles(focus) {
    const p = E.page(T('Perfiles', 'Profiles'), T('¿Quién juega?', 'Who is playing?'), E.close, focus);
    p.note(T('Cada persona tiene sus partidas, favoritos, colecciones, estados y logros.', 'Each person has their own saves, favorites, collections, states and achievements.'));
    for (const o of people()) {
      const b = p.row('kids', o.name, o.id === x.state.config.profile ? '●' : '○', async () => { await x.switchProfile(o.id); E.close(); x.toast(T(`Hola, ${o.name}`, `Hello, ${o.name}`)); }, `p${o.id}`);
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); onePerson(o); });
    }
    p.row('plus', T('Agregar persona', 'Add a person'), null, () => E.ask(T('Perfiles', 'Profiles'), T('Nombre', 'Name'), { max: 24, onBack: () => profiles() }, async (n) => { if (n) x.state.config = await x.api.addProfile(n); x.showWho(); profiles(); }));
    p.row('text', T('Cambiar un nombre o borrar', 'Change a name or delete'), null, () => {
      const q = E.page(T('Perfiles', 'Profiles'), T('¿Cuál?', 'Which one?'), () => profiles());
      for (const o of people()) q.row('kids', o.name, null, () => onePerson(o));
      back(q);
    });
    back(p);
  }
  function onePerson(o) {
    const p = E.page(T('Perfiles', 'Profiles'), o.name, () => profiles());
    p.row('text', T('Cambiar nombre', 'Change name'), null, () => { E.ask(T('Perfiles', 'Profiles'), T('Nombre', 'Name'), { max: 24, onBack: () => onePerson(o) }, async (n) => { if (n) x.state.config = await x.api.renameProfile(o.id, n); x.showWho(); profiles(); }).value = o.name; });
    if (o.id) {
      p.row('trash', T('Borrar este perfil', 'Delete this profile'), null, () => {
        const q = E.page(T('Perfiles', 'Profiles'), T(`¿Borrar a «${o.name}»?`, `Delete “${o.name}”?`), () => onePerson(o));
        q.note(T('Sus partidas van a la Papelera de Windows. Sus favoritos, colecciones y notas se borran del todo. Los juegos no se tocan.', 'Their saves go to the Windows recycle bin. Their favorites, collections and notes are deleted for good. The games are not touched.'));
        q.row('back', T('Cancelar', 'Cancel'), null, E.goBack);
        q.row('trash', T('Borrar', 'Delete'), null, async () => {
          try { if (x.state.config.profile === o.id) await x.switchProfile(''); x.state.config = await x.api.removeProfile(o.id); } catch { x.toast(T('No se pudo borrar', 'It could not be deleted'), 'error'); }
          x.showWho();
          profiles();
        });
        q.end();
      });
    }
    back(p);
  }

  // ---------- Automatic copies ----------
  async function autoCopy() {
    const s = await x.api.copyState();
    const p = E.page(T('Partidas', 'Saves'), T('Copia automática', 'Automatic copy'), E.backup);
    p.note(T('Cada vez que abres PixelCouch y al terminar un juego se guarda una copia, una por día, y quedan las últimas 10. Si la carpeta es de OneDrive, Google Drive o Dropbox, ese programa la sube a tu cuenta.', 'A copy is kept every time PixelCouch opens and when a game ends, one per day, and the last 10 stay. If the folder belongs to OneDrive, Google Drive or Dropbox, that program uploads it to your account.'));
    const say = (r) => { if (!r) return; x.toast(r.ok ? T('Copia guardada', 'Copy saved') : T('No se pudo guardar la copia en esa carpeta', 'The copy could not be saved in that folder'), r.ok ? '' : 'error'); autoCopy(); };
    if (s.dir) {
      p.note(`${s.dir}\\PixelCouch`);
      p.row('sync', T('Copiar ahora', 'Copy now'), s.last ? x.timeAgo(s.last) : s.error ? T('Falló', 'Failed') : null, async () => say(await x.api.copyNow()));
      p.row('eye', T('Apagar', 'Turn off'), null, async () => { await x.api.copyOff(); autoCopy(); });
    }
    for (const o of s.places) if (o.dir !== s.dir) p.row('cloud', o.name, null, async () => say(await x.api.copyTo(o.dir))).title = o.dir;
    p.row('folder', T('Otra carpeta', 'Another folder'), null, async () => say(await x.api.copyTo()));
    back(p);
  }

  // ---------- Settings of the game: for all, or only for one ----------
  const DEFAULT = { volume: 50, smooth: 'auto', ff: 3, slow: 3, frame: 'lights', bright: 100, contrast: 100, color: 100 };
  const FRAMES = () => ({ lights: T('Luces animadas', 'Moving lights'), tv: T('TV de madera', 'Wooden TV'), arcade: T('Máquina arcade', 'Arcade cabinet'), art: T('Carátula difuminada', 'Blurred box art'), none: T('Sin marco', 'No frame') });
  const STEPS = { volume: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100], smooth: ['auto', 'on', 'off'], ff: [2, 3, 4, 6, 8, 0], slow: [2, 3, 4, 6], frame: ['lights', 'tv', 'arcade', 'art', 'none'], bright: [70, 80, 90, 100, 110, 120, 130, 140], contrast: [70, 80, 90, 100, 110, 120, 130, 140], color: [0, 50, 75, 100, 125, 150, 175] };
  function setting(id, key) {
    const c = x.state.config;
    const ok = (v) => STEPS[key].includes(v);
    const own = c.gameSet[id]?.[key];
    if (id && ok(own)) return own;
    if (key === 'frame' && c.frame === false) return 'none';
    return ok(c.playSet?.[key]) ? c.playSet[key] : DEFAULT[key];
  }
  const settings = (id) => Object.fromEntries(Object.keys(DEFAULT).map((k) => [k, setting(id, k)]));
  function playPage(g, onBack, focus) {
    const id = g?.id || '';
    const c = x.state.config;
    const own = c.gameSet[id] || {};
    const NAMES = { volume: T('Volumen', 'Volume'), smooth: T('Sin lentitud con muchos enemigos', 'No slowdown with many enemies'), ff: T('Avance rápido', 'Fast forward'), slow: T('Cámara lenta', 'Slow motion'), frame: T('Marco', 'Frame'), bright: T('Brillo', 'Brightness'), contrast: T('Contraste', 'Contrast'), color: T('Color', 'Color') };
    const ICON = { volume: 'up', smooth: 'bolt', ff: 'next', slow: 'clock', frame: 'video', bright: 'bars', contrast: 'bars', color: 'bars' };
    const show = (k, v) => (k === 'frame' ? FRAMES()[v] : k === 'smooth' ? ({ auto: T('Automático', 'Automatic'), on: T('Siempre', 'Always'), off: T('No, como el original', 'No, like the original') })[v] : k === 'ff' ? (v ? `${v}×` : T('Lo más rápido', 'As fast as possible')) : k === 'slow' ? `1/${v}` : `${v} %`);
    const p = E.page(g ? T('Solo para este juego', 'Only for this game') : T('Para todos los juegos', 'For every game'), g ? g.title : T('Imagen, sonido y velocidad', 'Picture, sound and speed'), onBack || E.close, focus);
    if (x.player.isOpen()) document.documentElement.dataset.tune = 'on';
    p.note(T('Clic para cambiar, clic derecho para volver un paso.', 'Click to change, right-click to go one step back.'));
    p.note(T('«Sin lentitud» en automático actúa en los juegos hechos sobre Super Mario World. Con «Siempre» ayuda también a los demás; si alguno falla, vuelve a automático.', '"No slowdown" on automatic works in games built on Super Mario World. "Always" helps the others too; if one fails, go back to automatic.'));
    const put = async (k, d) => {
      const list = STEPS[k];
      const v = list[(list.indexOf(setting(id, k)) + d + list.length) % list.length];
      if (g) await x.setConfig({ gameSet: { ...c.gameSet, [id]: { ...own, [k]: v } } });
      else await x.setConfig({ playSet: { ...c.playSet, [k]: v }, ...(k === 'frame' ? { frame: v !== 'none' } : {}) });
      x.player.applySet();
      x.showFrame();
      playPage(g, onBack, k);
    };
    for (const k of Object.keys(DEFAULT)) {
      const b = p.row(ICON[k], NAMES[k], show(k, setting(id, k)) + (g && k in own ? ' ✎' : ''), () => put(k, 1), k);
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); put(k, -1); });
    }
    if (g) {
      p.row('pad', T('Botones', 'Buttons'), null, () => E.controlsPage(g, null, () => playPage(g, onBack)));
      p.row('bolt', T('Botones combinados', 'Combined buttons'), macros(id).length || null, () => macroList(g, () => playPage(g, onBack)));
      if (Object.keys(own).length) p.row('restart', T('Igual que los demás juegos', 'Same as the other games'), null, async () => { const all = { ...c.gameSet }; delete all[id]; await x.setConfig({ gameSet: all }); x.player.applySet(); playPage(g, onBack); });
    } else {
      const TIMES = [0, 2, 5, 10, 15];
      const now = TIMES.includes(c.timeline) ? c.timeline : 5;
      p.row('clock', T('Línea de tiempo', 'Timeline'), now ? T(`cada ${now} min`, `every ${now} min`) : T('Apagada', 'Off'), async () => { await x.setConfig({ timeline: TIMES[(TIMES.indexOf(now) + 1) % TIMES.length] }); playPage(g, onBack, 'line'); }, 'line');
    }
    back(p);
  }

  // ---------- Timeline ----------
  let urls = [];
  async function timeline(g, onBack) {
    urls.forEach(URL.revokeObjectURL);
    urls = [];
    const list = await x.api.moments(g.id);
    const p = E.page(T('Línea de tiempo', 'Timeline'), g.title, onBack);
    p.note(list.length ? T('Vuelve al momento que quieras. Con F3 lo deshaces.', 'Go back to any moment. F3 undoes it.') : T('Todavía no hay momentos. Se guardan solos mientras juegas.', 'No moments yet. They are kept by themselves while you play.'));
    for (const time of list) {
      const png = await x.api.readMoment(g.id, time, 'png');
      const url = png ? URL.createObjectURL(new Blob([png], { type: 'image/png' })) : '';
      if (url) urls.push(url);
      p.shot(url, x.timeAgo(time), new Date(time).toLocaleString(window.i18n.locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), async () => {
        const d = await x.api.readMoment(g.id, time, 'state');
        E.close();
        if (d) x.player.load(d, T('⏪ Volviste a ese momento', '⏪ Back to that moment'));
      });
    }
    back(p);
  }

  // ---------- Combined buttons ----------
  const macros = (id) => M.clean(x.state.config.macros[id], window.pixelKeys.RESERVED);
  async function putMacros(id, list) {
    const all = { ...x.state.config.macros };
    if (list.length) all[id] = list; else delete all[id];
    await x.setConfig({ macros: all });
    x.player.applySet();
  }
  const trigger = (m) => [m.key && E.keyText(m.key), m.pad && E.padText([m.pad])].filter(Boolean).join(' / ') || T('Sin tecla', 'No key');
  function macroList(g, onBack) {
    const list = macros(g.id);
    const p = E.page(T('Botones combinados', 'Combined buttons'), g.title, onBack);
    p.note(T('Una sola tecla hace el movimiento completo, por ejemplo ↓ ↘ → y golpe.', 'One key makes the whole move, for example ↓ ↘ → and punch.'));
    list.forEach((m, i) => p.row('bolt', m.name || M.text(m.steps), trigger(m), () => macro(g, i, onBack)));
    if (list.length < 12) {
      p.row('plus', T('Nuevo movimiento', 'New move'), null, async () => {
        await putMacros(g.id, [...list, { name: T(`Movimiento ${list.length + 1}`, `Move ${list.length + 1}`), key: null, pad: '', steps: [[5], [5, 7], [7], [1]], frames: 4 }]);
        macro(g, list.length, onBack);
      });
    }
    back(p);
  }
  function macro(g, i, onBack, focus) {
    const list = macros(g.id);
    const m = list[i];
    if (!m) { macroList(g, onBack); return; }
    const put = async (patch, key) => { await putMacros(g.id, list.map((o, k) => (k === i ? { ...o, ...patch } : o))); macro(g, i, onBack, key); };
    const p = E.page(T('Botones combinados', 'Combined buttons'), m.name || '—', () => macroList(g, onBack), focus);
    const now = p.note(M.text(m.steps) || T('Vacío: agrega pasos', 'Empty: add steps'));
    now.classList.add('moves');
    const add = document.createElement('div');
    add.className = 'step-pad';
    const step = (label, ids) => { const b = document.createElement('button'); b.className = 'ctl-cell'; b.textContent = label; b.addEventListener('click', () => { x.sfx.play('move'); put({ steps: [...m.steps, ids].slice(0, 20) }); }); add.append(b); };
    for (const [l, ids] of [['↖', [4, 6]], ['↑', [4]], ['↗', [4, 7]], ['X', [9]], ['A', [8]], ['L', [10]], ['←', [6]], ['+', null], ['→', [7]], ['Y', [1]], ['B', [0]], ['R', [11]], ['↙', [5, 6]], ['↓', [5]], ['↘', [5, 7]], ['Select', [2]], ['Start', [3]], ['⌫', null]]) {
      if (ids) { step(l, ids); continue; }
      const b = document.createElement('button');
      b.className = 'ctl-cell';
      b.textContent = l;
      b.title = l === '+' ? T('Une los dos últimos pasos en uno', 'Joins the last two steps into one') : T('Quita el último paso', 'Removes the last step');
      b.setAttribute('aria-label', b.title);
      b.addEventListener('click', () => {
        const s = m.steps;
        if (l === '⌫') put({ steps: s.slice(0, -1) });
        else if (s.length > 1) put({ steps: [...s.slice(0, -2), [...new Set([...s[s.length - 2], ...s[s.length - 1]])]] });
      });
      add.append(b);
    }
    p.add(add);
    const catchKey = (b, kind) => {
      E.capture(b, kind, (got) => {
        if (kind === 'key' && window.pixelKeys.RESERVED.has(got.code)) { x.toast(T('PixelCouch ya usa esa tecla. Elige otra.', 'PixelCouch already uses that key. Choose another.'), 'error'); macro(g, i, onBack, kind); return; }
        put(kind === 'key' ? { key: got } : { pad: got }, kind);
      }, () => macro(g, i, onBack, kind));
    };
    p.row('bolt', T('Tecla', 'Key'), m.key ? E.keyText(m.key) : T('Elegir', 'Choose'), (b) => catchKey(b, 'key'), 'key');
    p.row('pad', T('Botón del mando', 'Controller button'), m.pad ? E.padText([m.pad]) : T('Elegir', 'Choose'), (b) => catchKey(b, 'pad'), 'pad');
    const SPEED = [2, 3, 4, 6, 8];
    p.row('clock', T('Duración de cada paso', 'Length of each step'), T(`${m.frames} cuadros`, `${m.frames} frames`), () => put({ frames: SPEED[(SPEED.indexOf(m.frames) + 1) % SPEED.length] }, 'frames'), 'frames');
    p.row('sync', T('Hacer una copia hacia el otro lado', 'Make a copy to the other side'), null, async () => { if (list.length < 12) { await putMacros(g.id, [...list, { ...m, name: `${m.name} ⇄`.slice(0, 30), key: null, pad: '', steps: M.mirror(m.steps) }]); macro(g, list.length, onBack); } });
    p.row('text', T('Cambiar nombre', 'Change name'), null, () => { E.ask(T('Botones combinados', 'Combined buttons'), T('Nombre', 'Name'), { onBack: () => macro(g, i, onBack) }, (name) => put({ name })).value = m.name; });
    p.row('trash', T('Borrar este movimiento', 'Delete this move'), null, async () => { await putMacros(g.id, list.filter((_, k) => k !== i)); macroList(g, onBack); });
    back(p);
  }

  return {
    init(tools) { x = tools; x.api.onCheckProgress?.((r) => progress?.(r)); },
    menu, closeMenu, onKey, menuOpen: () => !box.hidden, manyItems, intoCollection, markMany, favorites, hide,
    folders, check, marks, mark, setMark, statusName, stats, profiles, people, who, autoCopy, playPage, settings, timeline, macros, macroList, shortcut,
  };
})();

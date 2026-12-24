// Getting started, what to play today, notes of each game and challenges against the clock.
window.plus = (() => {
  'use strict';
  const E = window.extras;
  const T = E.T;
  const R = window.pixelRuns;
  let x = null; // same tools as desk.js, plus fetchCovers and coverSrc
  const back = (p) => { p.row('back', T('Volver', 'Back'), null, E.goBack); p.end(); };
  const games = (n) => T(n === 1 ? '1 juego' : `${n} juegos`, n === 1 ? '1 game' : `${n} games`);
  /** Files of a game kept as JSON. An unreadable one counts as empty only for showing: null tells the difference. */
  async function readList(kind, id, clean) {
    const bytes = await x.api.readData(kind, id);
    return bytes ? clean(JSON.parse(new TextDecoder().decode(bytes))) : [];
  }
  const writeList = (kind, id, list) => x.api.writeData(kind, id, new TextEncoder().encode(JSON.stringify(list)));
  const failed = () => x.toast(T('No se pudo guardar', 'It could not be saved'), 'error');
  let urls = [];
  const freeUrls = () => { urls.forEach(URL.revokeObjectURL); urls = []; };
  function urlOf(bytes, type) { if (!bytes) return ''; const u = URL.createObjectURL(new Blob([bytes], { type })); urls.push(u); return u; }
  const more = (row, text) => { const s = document.createElement('small'); s.textContent = text; row.querySelector('span').append(s); row.classList.add('goal'); return row; };

  // ---------- Getting started ----------
  const step = (n) => T(`Guía de inicio · Paso ${n} de 3`, `Getting started · Step ${n} of 3`);
  /** The first step is the welcome screen; from Settings it is this page. */
  function guide() {
    const c = x.state.config;
    const n = x.state.games.length;
    const p = E.page(step(1), T('Tus juegos', 'Your games'), E.close);
    p.note(c.romFolder ? c.romFolder : T('Elige la carpeta donde guardas tus juegos.', 'Choose the folder where you keep your games.'));
    p.note(n ? T(`✓ ${games(n)} en tu biblioteca.`, `✓ ${games(n)} in your library.`)
      : T('No encontré juegos en esa carpeta. Deben ser archivos .sfc, .smc, .fig, .swc, .bs o .zip.', 'No games were found in that folder. They have to be .sfc, .smc, .fig, .swc, .bs or .zip files.'));
    if (n) p.row('next', T('Siguiente', 'Next'), null, () => guideCovers());
    p.row('folder', c.romFolder ? T('Elegir otra carpeta', 'Choose another folder') : T('Elegir carpeta', 'Choose a folder'), null, async () => { if (await x.pickFolder()) guide(); });
    p.row('back', T('Cerrar la guía', 'Close the guide'), null, E.close);
    p.end();
  }
  function guideCovers() {
    const missing = x.state.games.filter((g) => !x.coverSrc(g)).length;
    const p = E.page(step(2), T('Las carátulas', 'Box art'), guide);
    if (missing) {
      p.note(T(`${games(missing)} sin carátula. PixelCouch las busca por ti en internet.`, `${games(missing)} without box art. PixelCouch looks for them on the internet.`));
      p.row('load', T('Descargarlas ahora', 'Download them now'), null, () => { x.fetchCovers(); guidePad(); });
      p.row('next', T('Ahora no', 'Not now'), null, () => guidePad());
    } else {
      p.note(T('✓ Todos tus juegos ya tienen carátula.', '✓ All your games already have box art.'));
      p.row('next', T('Siguiente', 'Next'), null, () => guidePad());
    }
    back(p);
  }
  const PADS = [['LT', 'LT'], ['LB', 'LB'], ['RB', 'RB'], ['RT', 'RT'], ['UP', '↑'], ['DOWN', '↓'], ['LEFT', '←'], ['RIGHT', '→'], ['A', 'A'], ['B', 'B'], ['X', 'X'], ['Y', 'Y'], ['SELECT', 'Select'], ['START', 'Start']];
  function guidePad() {
    const p = E.page(step(3), T('Prueba tu mando', 'Try your controller'), guideCovers);
    const note = p.note('');
    const box = document.createElement('div');
    box.className = 'pad-test';
    const lamp = {};
    for (const [name, label] of PADS) { const s = document.createElement('span'); s.textContent = label; lamp[name] = s; box.append(s); }
    p.add(box);
    const done = T('Listo, a jugar', 'Done, let’s play');
    p.row('check', done, null, () => { E.close(); x.toast(T('Puedes repetir la guía en Ajustes', 'You can see the guide again in Settings')); });
    p.row('pad', T('Cambiar los botones', 'Change the buttons'), null, () => E.keysPage());
    p.note(T('Sin mando: flechas para moverte, Z y X para A y B, Enter es Start y Esc abre el menú.', 'Without a controller: arrows to move, Z and X for A and B, Enter is Start and Esc opens the menu.'));
    back(p);
    const tried = new Set();
    const say = () => {
      const gp = [...(navigator.getGamepads?.() || [])].find(Boolean);
      note.textContent = !gp ? T('Conecta tu mando y pulsa un botón. Si juegas con el teclado, sigue sin más.', 'Connect your controller and press a button. If you play with the keyboard, just go on.')
        : tried.size ? T('Se encienden los que pulsas. Mantén Start para terminar.', 'The ones you press light up. Hold Start to finish.')
          : T(`${gp.id.replace(/\s*\(.*$/, '')}: pulsa cada botón.`, `${gp.id.replace(/\s*\(.*$/, '')}: press each button.`);
    };
    say();
    let hold = 0;
    // Here the buttons are being tried, so they do not move the menu.
    E.watchPad(({ type, name }) => {
      if (type === 'repeat' || !lamp[name]) return;
      const on = type === 'press';
      lamp[name].classList.toggle('on', on);
      if (on) { tried.add(name); lamp[name].classList.add('ok'); }
      clearTimeout(hold);
      if (on && name === 'START') hold = setTimeout(() => { if (box.isConnected) { E.close(); x.toast(done); } }, 900);
      say();
    });
  }

  // ---------- What to play today ----------
  let minutes = 60;
  let turn = 0;
  let known = null; // genre of each game, once per start
  const TIMES = () => [[20, T('Un ratito', 'A little while')], [60, T('Una hora', 'An hour')], [180, T('Toda la tarde', 'All afternoon')]];
  async function facts() {
    if (known) return known;
    const ask = x.api.infoAll(x.state.games.map((g) => ({ id: g.id, title: g.realTitle || g.title }))).then((f) => { if (f) known = f; return f || {}; }, () => ({}));
    return Promise.race([ask, new Promise((r) => setTimeout(() => r({}), 1500))]); // without internet the list comes out the same
  }
  function reason(o) {
    const s = x.state.stats[o.id];
    const time = s?.time >= 60 ? window.more.playTime(s.time) : '';
    const kind = known?.[o.id]?.genre ? ` · ${window.more.genre(known[o.id].genre)}` : '';
    return ({
      resume: T('Sigue donde lo dejaste', 'Go on where you left off') + (s?.last ? ` · ${x.timeAgo(s.last)}` : ''),
      half: T('Lo dejaste a medias', 'You left it halfway') + (s?.last ? ` · ${x.timeAgo(s.last)}` : '') + (time ? ` · ${time}` : ''),
      todo: T('Lo tienes pendiente', 'It is on your list') + kind,
      fresh: T('Nunca lo has abierto', 'You never opened it') + kind,
      again: T('Para volver a jugarlo', 'To play it again') + (time ? ` · ${time}` : ''),
    })[o.why];
  }
  async function today(focus) {
    const f = await facts();
    const c = x.state.config;
    const day = new Date().toLocaleDateString('sv');
    const list = window.pixelToday.suggest({ games: x.state.games.filter(E.kidsAllows), stats: x.state.stats, marks: c.marks, favorites: c.favorites, facts: f, minutes, seed: `${day}:${c.profile}:${turn}` });
    const p = E.page(T('Para jugar hoy', 'To play today'), T('¿Cuánto tiempo tienes?', 'How much time do you have?'), E.close, focus);
    const tabs = document.createElement('div');
    tabs.className = 'segmented';
    for (const [m, label] of TIMES()) {
      const b = document.createElement('button');
      b.className = 'seg';
      b.textContent = label;
      b.setAttribute('aria-pressed', String(m === minutes));
      b.setAttribute('aria-checked', String(m === minutes));
      b.addEventListener('click', () => { minutes = m; x.sfx.play('move'); today('first'); });
      tabs.append(b);
    }
    p.add(tabs);
    if (!list.length) p.note(T('Aún no hay juegos en tu biblioteca.', 'There are no games in your library yet.'));
    list.forEach((o, i) => {
      const g = x.gameById(o.id);
      const src = x.coverSrc(g);
      const b = p.row(null, g.title, null, () => E.game(g, () => today(o.id)), o.id);
      const art = document.createElement(src ? 'img' : 'i');
      if (src) { art.alt = ''; art.src = src; } else { art.className = 'no-art'; art.textContent = g.title.slice(0, 1).toUpperCase(); }
      b.prepend(art);
      more(b, reason(o));
      if (i === 0 && focus === 'first') requestAnimationFrame(() => b.focus());
    });
    if (x.state.games.length > 6) p.row('restart', T('Otras ideas', 'Other ideas'), null, () => { turn++; today('other'); }, 'other');
    back(p);
  }

  // ---------- Notes ----------
  const readNotes = (id) => readList('notes', id, R.cleanNotes);
  const newId = (list) => { let t = Date.now(); while (list.some((o) => o.id === String(t))) t++; return String(t); };
  /** Any picture as a JPEG that is not too big. */
  async function jpeg(blob, side) {
    const img = await createImageBitmap(blob);
    const k = Math.min(1, side / Math.max(img.width, img.height));
    const c = new OffscreenCanvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
    const pen = c.getContext('2d');
    pen.fillStyle = '#fff'; // see-through maps
    pen.fillRect(0, 0, c.width, c.height);
    pen.drawImage(img, 0, 0, c.width, c.height);
    return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer());
  }
  async function notes(g, onBack, focus) {
    let list;
    try { list = await readNotes(g.id); } catch (err) { console.warn('Notes', err); x.toast(T('El archivo de notas está dañado', 'The notes file is damaged'), 'error'); return; }
    freeUrls();
    const again = (key) => notes(g, onBack, key);
    const p = E.page(T('Notas y pistas', 'Notes and hints'), g.title, onBack || E.close, focus);
    const add = async (note, bytes) => {
      if (bytes && !(await x.api.writeData('notepics', `${g.id}-${note.id}`, bytes))) { failed(); return; }
      if (!(await writeList('notes', g.id, [note, ...list]))) { failed(); return; }
      x.sfx.play('save');
      openNote(g, note.id, again, !bytes);
    };
    if (list.length < R.MAX_NOTES) {
      p.row('text', T('Escribir una nota', 'Write a note'), null, () => add({ id: newId(list), text: '', pic: false }));
      if (x.player.playing() === g.id) {
        p.row('image', T('Guardar esta pantalla', 'Keep this screen'), T('claves, mapas', 'codes, maps'), async () => {
          const png = await x.player.picture();
          if (!png) { failed(); return; }
          await add({ id: newId(list), text: '', pic: true }, await jpeg(new Blob([png], { type: 'image/png' }), 2400));
        });
      }
      p.row('folder', T('Agregar una imagen', 'Add a picture'), null, () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/png,image/jpeg,image/webp,image/gif,image/bmp';
        input.addEventListener('change', async () => {
          if (!input.files[0]) return;
          let bytes = null;
          try { bytes = await jpeg(input.files[0], 2400); } catch { x.toast(T('Esa imagen no se puede abrir', 'That picture cannot be opened'), 'error'); return; }
          await add({ id: newId(list), text: '', pic: true }, bytes);
        });
        input.click();
      });
    } else p.note(T('Llegaste al máximo de notas de este juego.', 'This game has the most notes it can have.'));
    if (!list.length) p.note(T('Guarda aquí claves, pistas y mapas. Los ves en la pausa sin salir del juego.', 'Keep codes, hints and maps here. You see them in the pause menu without leaving the game.'));
    for (const n of list) {
      const when = new Date(Number(n.id)).toLocaleDateString(window.i18n.locale(), { day: 'numeric', month: 'short' });
      const name = R.title(n) || (n.pic ? T('Imagen', 'Picture') : T('Nota vacía', 'Empty note'));
      if (n.pic) p.shot(urlOf(await x.api.readData('notepics', `${g.id}-${n.id}`), 'image/jpeg'), name, when, () => openNote(g, n.id, again)).dataset.note = n.id;
      else p.row('note', name, when, () => openNote(g, n.id, again)).dataset.note = n.id;
    }
    back(p);
    if (focus) document.querySelector(`#extras-rows [data-note="${focus}"]`)?.focus();
  }
  async function openNote(g, id, onBack, write) {
    const find = async () => (await readNotes(g.id)).find((n) => n.id === id);
    const n = await find();
    if (!n) { onBack(); return; }
    freeUrls();
    let timer = null;
    let text = n.text;
    let stored = n.text;
    // Written by itself shortly after each change, and at once when leaving.
    const store = async () => {
      clearTimeout(timer);
      timer = null;
      if (text === stored) return;
      const now = text;
      stored = now;
      const list = await readNotes(g.id);
      if (!(await writeList('notes', g.id, list.map((o) => (o.id === id ? { ...o, text: now } : o))))) { stored = null; failed(); }
    };
    const p = E.page(T('Notas y pistas', 'Notes and hints'), g.title, async () => { await store(); onBack(id); });
    E.wide();
    if (n.pic) {
      const b = document.createElement('button');
      b.className = 'note-pic';
      b.setAttribute('aria-label', T('Ver la imagen más grande', 'See the picture bigger'));
      const i = document.createElement('img');
      i.alt = '';
      i.src = urlOf(await x.api.readData('notepics', `${g.id}-${id}`), 'image/jpeg');
      b.append(i);
      b.addEventListener('click', () => { x.sfx.play('move'); b.classList.toggle('big'); });
      p.add(b);
    }
    const area = document.createElement('textarea');
    area.className = 'note-text';
    area.maxLength = 2000;
    area.value = n.text;
    area.placeholder = T('Escribe aquí. Se guarda solo.', 'Write here. It is kept by itself.');
    area.setAttribute('aria-label', T('Texto de la nota', 'Text of the note'));
    area.addEventListener('input', () => { text = area.value; clearTimeout(timer); timer = setTimeout(store, 400); });
    area.addEventListener('blur', store);
    p.add(area);
    p.row('trash', T('Borrar esta nota', 'Delete this note'), null, async () => {
      await store();
      const q = E.page(T('Notas y pistas', 'Notes and hints'), T('¿Borrar esta nota?', 'Delete this note?'), () => openNote(g, id, onBack));
      q.note(R.title({ text }) || (n.pic ? T('Imagen', 'Picture') : T('Nota vacía', 'Empty note')));
      q.row('back', T('Cancelar', 'Cancel'), null, E.goBack);
      q.row('trash', T('Borrar', 'Delete'), null, async () => {
        if (!(await writeList('notes', g.id, (await readNotes(g.id)).filter((o) => o.id !== id)))) { failed(); return; }
        if (n.pic) await x.api.removeData('notepics', `${g.id}-${id}`);
        onBack();
      });
      q.end();
    });
    back(p);
    if (write) area.focus();
  }

  // ---------- Challenges ----------
  const readRuns = (id) => readList('runs', id, R.cleanRuns);
  const pals = new Map();
  async function isPal(g) { if (!pals.has(g.id)) pals.set(g.id, await x.api.isPal(g.path)); return pals.get(g.id); }
  const rules = (r) => [r.noRewind && T('sin rebobinar', 'no rewind'), r.noSlow && T('sin cámara lenta', 'no slow motion')].filter(Boolean).join(' · ');
  async function patchRun(g, id, change) {
    const list = await readRuns(g.id);
    const next = list.map((r) => (r.id === id ? change(r) : r));
    if (!(await writeList('runs', g.id, next))) failed();
    return next.find((r) => r.id === id);
  }
  async function runs(g, onBack) {
    let list;
    try { list = await readRuns(g.id); } catch (err) { console.warn('Challenges', err); x.toast(T('El archivo de retos está dañado', 'The challenges file is damaged'), 'error'); return; }
    freeUrls();
    const pal = await isPal(g);
    const again = () => runs(g, onBack);
    const p = E.page(T('Retos', 'Challenges'), g.title, onBack || E.close);
    const here = x.player.playing() === g.id;
    if (here && list.length < R.MAX_RUNS) p.row('plus', T('Nuevo reto desde aquí', 'New challenge from here'), null, () => newRun(g, { name: T(`Reto ${list.length + 1}`, `Challenge ${list.length + 1}`), noRewind: true, noSlow: true }, again));
    p.note(list.length ? T('El reloj cuenta el tiempo del juego: en pausa no avanza.', 'The clock counts time of the game: it stops in the pause menu.')
      : here ? T('Ponte al inicio de un nivel y crea un reto: termínalo lo más rápido que puedas y mejora tu tiempo.', 'Go to the start of a level and make a challenge: finish it as fast as you can and beat your time.')
        : T('Todavía no hay retos. Se crean mientras juegas: Pausa › Más › Retos.', 'No challenges yet. They are made while you play: Pause › More › Challenges.'));
    for (const r of list) {
      const b = p.shot(urlOf(await x.api.readData('runshots', `${g.id}-${r.id}`), 'image/png'), r.name, r.best ? `🏁 ${R.clock(r.best, pal)}` : T('Sin tiempo', 'No time'), () => oneRun(g, r.id, again));
      if (rules(r)) more(b, rules(r));
    }
    back(p);
  }
  function newRun(g, r, onBack, focus) {
    const again = (patch, key) => newRun(g, { ...r, ...patch }, onBack, key);
    const p = E.page(T('Nuevo reto', 'New challenge'), r.name, onBack, focus);
    p.note(T('Empieza justo donde está el juego ahora. Al llegar a la meta pulsa F4, o elige «Terminé el reto» en la pausa.', 'It starts right where the game is now. At the goal press F4, or choose “I finished” in the pause menu.'));
    p.row('play', T('¡Empezar!', 'Start!'), null, async () => {
      const list = await readRuns(g.id);
      const made = R.cleanRuns([{ ...r, id: newId(list), tries: 1 }])[0];
      const start = await x.player.startPoint();
      const key = `${g.id}-${made.id}`;
      if (!start || !(await x.api.writeData('runstates', key, start.state)) || !(await writeList('runs', g.id, [made, ...list]))) { failed(); return; }
      if (start.shot) await x.api.writeData('runshots', key, start.shot);
      E.close();
      x.player.beginRun(made, await isPal(g));
    }, 'go');
    p.row('text', T('Nombre', 'Name'), r.name, () => { const i = E.ask(T('Nuevo reto', 'New challenge'), T('Nombre', 'Name'), { max: 40, onBack: () => again({}) }, (name) => again(name ? { name } : {}, 'go')); i.value = r.name; i.select(); });
    p.check(T('Sin rebobinar', 'No rewind'), r.noRewind, () => again({ noRewind: !r.noRewind }, 'rw'), 'rw');
    p.check(T('Sin cámara lenta', 'No slow motion'), r.noSlow, () => again({ noSlow: !r.noSlow }, 'sm'), 'sm');
    back(p);
  }
  async function play(g, id) {
    E.close();
    if (x.player.playing() === g.id) { await begin(g, id); return; }
    x.launch(g, { run: id });
  }
  /** From the start of the challenge. The player's own game waits apart until it is over. */
  async function begin(g, id) {
    const r = (await readRuns(g.id)).find((o) => o.id === id);
    const state = r && await x.api.readData('runstates', `${g.id}-${id}`);
    if (!state) { x.toast(T('Falta el inicio de ese reto', 'The start of that challenge is missing'), 'error'); return; }
    if (await x.player.beginRun(r, await isPal(g), state)) await patchRun(g, id, (o) => ({ ...o, tries: o.tries + 1 }));
  }
  async function oneRun(g, id, onBack) {
    const r = (await readRuns(g.id)).find((o) => o.id === id);
    if (!r) { onBack(); return; }
    const pal = await isPal(g);
    const again = () => oneRun(g, id, onBack);
    const p = E.page(T('Reto', 'Challenge'), r.name, onBack);
    p.add(numbers([[T('Mejor tiempo', 'Best time'), r.best ? R.clock(r.best, pal) : '—'], [T('Intentos', 'Tries'), String(r.tries)]]));
    if (r.last.length) p.note(T('Últimos tiempos: ', 'Last times: ') + r.last.map((f) => R.clock(f, pal)).join('  ·  '));
    if (rules(r)) p.note(T('Reglas: ', 'Rules: ') + rules(r));
    p.row('play', T('Jugar este reto', 'Play this challenge'), null, () => play(g, id));
    p.note(T('Tu partida normal no cambia: al terminar puedes volver a donde estabas.', 'Your own game does not change: afterwards you can go back to where you were.'));
    p.row('text', T('Cambiar nombre', 'Change name'), null, () => { const i = E.ask(T('Reto', 'Challenge'), T('Nombre', 'Name'), { max: 40, onBack: again }, async (name) => { if (name) await patchRun(g, id, (o) => ({ ...o, name })); again(); }); i.value = r.name; i.select(); });
    p.row('trash', T('Borrar este reto', 'Delete this challenge'), null, () => {
      const q = E.page(T('Retos', 'Challenges'), T(`¿Borrar «${r.name}»?`, `Delete “${r.name}”?`), again);
      q.note(T('Se borran su inicio y sus tiempos. Tus partidas no se tocan.', 'Its start and its times are deleted. Your saves are not touched.'));
      q.row('back', T('Cancelar', 'Cancel'), null, E.goBack);
      q.row('trash', T('Borrar', 'Delete'), null, async () => {
        if (!(await writeList('runs', g.id, (await readRuns(g.id)).filter((o) => o.id !== id)))) { failed(); return; }
        for (const kind of ['runstates', 'runshots']) await x.api.removeData(kind, `${g.id}-${id}`);
        if (x.player.run()?.id === id) await x.player.leaveRun('stay');
        onBack();
      });
      q.end();
    });
    back(p);
  }
  function numbers(list) {
    const box = document.createElement('div');
    box.className = 'numbers';
    for (const [label, value] of list) { const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = value; const l = document.createElement('small'); l.textContent = label; d.append(b, l); box.append(d); }
    return box;
  }
  /** In the pause menu, while a challenge is on. */
  function running(g) {
    const r = x.player.run();
    if (!r) {
      const q = E.page(T('Retos', 'Challenges'), T('Reto terminado', 'Challenge finished'), E.close);
      leaving(q);
      q.end();
      return;
    }
    const p = E.page(T('Reto en marcha', 'Challenge on'), r.name, E.close);
    p.add(numbers([[T('Tu tiempo', 'Your time'), R.clock(r.frames, r.pal)], [T('Mejor tiempo', 'Best time'), r.best ? R.clock(r.best, r.pal) : '—']]));
    p.row('flag', T('Terminé el reto', 'I finished'), 'F4', () => finished(g, r));
    p.row('restart', T('Empezar de nuevo', 'Start again'), null, () => play(g, r.id));
    p.row('back', T('Seguir con el reto', 'Go on with the challenge'), null, () => { E.close(); x.player.resume(); });
    leaving(p);
    p.end();
  }
  function leaving(p) {
    const go = (how) => async () => { E.close(); await x.player.leaveRun(how); x.player.resume(); };
    if (x.player.hasHome()) p.row('undo', T('Volver a mi partida', 'Back to my own game'), null, go('home'));
    p.row('next', x.player.hasHome() ? T('Seguir desde aquí', 'Go on from here') : T('Seguir jugando sin el reto', 'Go on without the challenge'), null, go('stay'));
  }
  async function finished(g, r) {
    x.player.stopRun();
    const pal = r.pal;
    let res = null;
    if (!r.cheated) await patchRun(g, r.id, (o) => { res = R.finish(o, r.frames); return res.run; });
    const record = !!res?.record;
    x.sfx.play(record ? 'fav' : 'save');
    const p = E.page(record ? T('🏆 ¡Nuevo récord!', '🏆 New record!') : T('Reto terminado', 'Challenge finished'), r.name, () => { E.close(); });
    p.add(numbers([[T('Tu tiempo', 'Your time'), R.clock(r.frames, pal)], [T('Mejor tiempo', 'Best time'), res ? R.clock(res.run.best, pal) : r.best ? R.clock(r.best, pal) : '—']]));
    if (r.cheated) p.note(T('Con trucos encendidos el tiempo no se guarda.', 'With cheats on the time is not kept.'));
    else if (res?.gap) p.note(res.gap < 0 ? T(`Bajaste ${R.clock(-res.gap, pal)}.`, `${R.clock(-res.gap, pal)} faster.`) : T(`Te faltó ${R.clock(res.gap, pal)} para tu mejor tiempo.`, `${R.clock(res.gap, pal)} behind your best time.`));
    p.row('restart', T('Otra vez', 'Again'), null, () => play(g, r.id));
    leaving(p);
    p.end();
  }

  return { init(tools) { x = tools; }, guide, guideCovers, guidePad, today, notes, openNote, readNotes, runs, oneRun, readRuns, isPal, begin, running, finished };
})();

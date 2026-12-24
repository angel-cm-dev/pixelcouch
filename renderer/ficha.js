// The page of a game: box art, time played, saves, challenges, notes and captures on one screen.
window.ficha = (() => {
  'use strict';
  const E = window.extras;
  const T = E.T;
  let x = null; // same tools as desk.js, plus the ones that draw a cover
  let urls = [];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const picture = (bytes, type) => { const u = URL.createObjectURL(new Blob([bytes], { type })); urls.push(u); return u; };
  const safely = async (run) => { try { return await run(); } catch (err) { console.warn('Game page', err); return []; } };
  /** Captures are named "Title 2026-12-24 18.30.05.png". */
  const isOf = (name, title) => { const t = `${title.replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 90)} `.toLowerCase(); return t.length > 1 && name.toLowerCase().startsWith(t) && /^\d{4}-\d\d-\d\d /.test(name.slice(t.length)); };

  function button(icon, text, run, cls = 'btn') {
    const b = el('button', cls);
    if (icon) b.innerHTML = E.svg(icon);
    b.append(el('span', '', text));
    b.addEventListener('click', () => { x.sfx.play('select'); run(); });
    return b;
  }
  function tile(src, name, small, run, video) {
    const b = el('button', 'tile');
    const frame = el('span', 'tile-pic');
    if (src) {
      const i = document.createElement(video ? 'video' : 'img');
      if (video) { i.muted = true; i.preload = 'metadata'; } else i.alt = '';
      i.src = src;
      frame.append(i);
    }
    b.append(frame, el('b', '', name), el('small', '', small));
    b.addEventListener('click', () => { x.sfx.play('select'); run(); });
    return b;
  }

  let turn = 0;
  async function open(game, onBack, focus) {
    const mine = ++turn;
    const g = x.gameById(game.id) || game;
    const here = (key) => open(g, onBack, typeof key === 'string' ? key : undefined);
    const kids = E.kidsOn();
    const [slots, runs, notes, media, pal] = await Promise.all([
      safely(() => x.api.listSlots(g.id)),
      kids ? [] : safely(() => window.plus.readRuns(g.id)),
      kids ? [] : safely(() => window.plus.readNotes(g.id)),
      kids ? [] : safely(() => x.api.mediaList()),
      kids ? false : safely(() => window.plus.isPal(g)),
    ]);
    const saved = slots.filter((s) => s.exists);
    const shots = await Promise.all(saved.map((s) => safely(() => x.api.readData('shots', `${g.id}-${s.slot}`))));
    const starts = await Promise.all(runs.slice(0, 4).map((r) => safely(() => x.api.readData('runshots', `${g.id}-${r.id}`))));
    if (mine !== turn) return; // another game was opened meanwhile
    urls.forEach(URL.revokeObjectURL);
    urls = [];

    const started = saved.some((s) => s.slot === 'auto');
    const play = (opts) => { E.close(); x.launch(g, opts); };
    const p = E.page('', g.title, onBack || E.close, focus);
    E.full();
    const box = el('div', 'ficha');

    // ---- Left: box art and the main buttons ----
    const side = el('div', 'ficha-side');
    const art = el('div', 'cover');
    const hue = x.hashHue(g.title);
    art.style.setProperty('--g1', `hsl(${hue} 70% 52%)`);
    art.style.setProperty('--g2', `hsl(${(hue + 50) % 360} 75% 38%)`);
    art.append(el('span', 'initials', x.initials(g.title)));
    if (x.coverSrc(g)) {
      const i = document.createElement('img');
      i.alt = '';
      i.onload = () => { art.classList.add('has-art'); art.style.aspectRatio = `${i.naturalWidth} / ${i.naturalHeight}`; };
      i.onerror = () => i.remove();
      i.src = x.coverSrc(g);
      art.append(i);
    }
    const go = button('play', started ? T('Seguir jugando', 'Continue playing') : T('Jugar', 'Play'), () => play({ resume: started }), 'btn btn-primary btn-lg');
    side.append(art, go);
    if (started) side.append(button('restart', T('Empezar desde el inicio', 'Start over'), () => play({})));
    const fav = x.state.config.favorites.includes(g.id);
    const star = button('star', fav ? T('En favoritos', 'In favorites') : T('Agregar a favoritos', 'Add to favorites'), async () => { await x.toggleFavorite(g); x.render(); here('fav'); });
    star.setAttribute('aria-pressed', String(fav));
    star.dataset.key = 'fav';
    side.append(star);

    // ---- Right: everything else ----
    const main = el('div', 'ficha-main');
    const mark = window.desk.mark(g.id);
    const line = el('p', 'ficha-line', [mark.status && window.desk.statusName(mark.status), mark.stars && '★'.repeat(mark.stars), g.region, g.hack && 'Hack'].filter(Boolean).join('  ·  '));
    const about = el('p', 'ficha-about');
    about.hidden = true;
    const numbers = el('div', 'numbers');
    const fact = (name, value) => { const d = el('div'); d.append(el('b', '', value), el('small', '', name)); numbers.append(d); };
    const s = x.state.stats?.[g.id];
    fact(T('Jugado', 'Played'), s?.time ? window.more.playTime(s.time) : T('Todavía no', 'Not yet'));
    fact(T('Veces', 'Times'), String(s?.plays || 0));
    fact(T('Última vez', 'Last time'), s?.last ? x.timeAgo(s.last) : '—');
    fact(T('Partidas guardadas', 'Saves'), String(saved.length));
    main.append(line, about, numbers);

    const section = (title, list, empty, action) => {
      const sec = el('section');
      const head = el('header');
      head.append(el('h3', '', title));
      if (action) head.append(action);
      sec.append(head);
      if (list.length) { const row = el('div', 'tiles'); row.append(...list); sec.append(row); } else sec.append(el('p', 'view-note', empty));
      main.append(sec);
    };
    section(T('Partidas', 'Saves'), saved.map((o, i) => tile(shots[i]?.length ? picture(shots[i], 'image/png') : '', o.slot === 'auto' ? T('Donde lo dejaste', 'Where you left it') : T(`Ranura ${o.slot}`, `Slot ${o.slot}`), x.timeAgo(o.time), () => play(o.slot === 'auto' ? { resume: true } : { slot: o.slot }))),
      T('Cuando juegues, aquí verás tus partidas con su imagen.', 'Once you play, your saves show up here with their picture.'));
    if (!kids) {
      const clock = (r) => (r.best ? window.pixelRuns.clock(r.best, pal === true) : T('Sin tiempo', 'No time'));
      section(T('Retos', 'Challenges'), runs.slice(0, 4).map((r, i) => tile(starts[i]?.length ? picture(starts[i], 'image/png') : '', r.name, clock(r), () => window.plus.oneRun(g, r.id, here))),
        T('Se crean mientras juegas: Pausa › Más › Retos.', 'They are made while you play: Pause › More › Challenges.'),
        runs.length > 4 && button('', T(`Ver los ${runs.length}`, `See all ${runs.length}`), () => window.plus.runs(g, here), 'btn btn-ghost btn-sm'));
      const card = (n) => { const b = el('button', 'note-card', window.pixelRuns.title(n) || (n.pic ? T('Imagen', 'Picture') : T('Nota vacía', 'Empty note'))); b.addEventListener('click', () => { x.sfx.play('select'); window.plus.openNote(g, n.id, () => here()); }); return b; };
      section(T('Notas y pistas', 'Notes and hints'), notes.slice(0, 4).map(card), T('Guarda aquí claves, pistas y mapas.', 'Keep codes, hints and maps here.'),
        button('', notes.length ? T('Ver todas', 'See all') : T('Agregar', 'Add'), () => window.plus.notes(g, here), 'btn btn-ghost btn-sm'));
      const own = media.filter((m) => isOf(m.name, g.title)).slice(0, 8);
      if (own.length) section(T('Fotos y videos', 'Pictures and clips'), own.map((m) => tile(`app://media/${m.kind}/${encodeURIComponent(m.name)}`, m.kind === 'video' ? T('Video', 'Clip') : T('Foto', 'Picture'), x.timeAgo(m.time), () => x.api.mediaOpen(m.kind, m.name), m.kind === 'video')), '');

      const tools = el('section');
      tools.append(el('h3', '', T('Opciones', 'Options')));
      const list = el('div', 'ficha-tools');
      const tool = (icon, name, run) => list.append(button(icon, name, run));
      tool('note', T('Estado y nota', 'State and score'), () => window.desk.marks(g, here));
      tool('stack', T('Colecciones', 'Collections'), () => E.gameCollections(g, null, here));
      tool('bars', T('Imagen, sonido y velocidad', 'Picture, sound and speed'), () => window.desk.playPage(g, here));
      tool('text', T('Cambiar nombre', 'Change name'), () => window.more.rename(g, here));
      tool('image', T('Cambiar carátula', 'Change box art'), async () => { if (await window.more.cover(g)) here(); });
      if (g.ownCover) tool('undo', T('Volver a la carátula de antes', 'Use the previous box art'), async () => { await x.api.clearCover(g.id); await x.reload(); here(); });
      tool('patch', T('Aplicar un parche', 'Apply a patch'), () => window.more.patch(g));
      tool('folder', T('Abrir su carpeta', 'Open its folder'), () => x.api.showGame(g.path));
      tools.append(list);
      const file = el('p', 'ficha-file', `${g.file}  ·  ${g.ext}  ·  ${x.formatSize(g.size)}`);
      file.title = g.path;
      tools.append(file);
      main.append(tools);
    }
    box.append(side, main);
    p.add(box);
    (focus && box.querySelector(`[data-key="${focus}"]`) || go).focus({ preventScroll: true });

    // ---- Facts of the game, which may take a moment ----
    const facts = (await safely(() => x.api.infoAll([{ id: g.id, title: g.realTitle || g.title }])))?.[g.id];
    if (!facts || !box.isConnected) return;
    const players = facts.players && (facts.players === '1' ? T('1 jugador', '1 player') : T(`1 a ${facts.players} jugadores`, `1 to ${facts.players} players`));
    line.textContent = [line.textContent, facts.year, facts.genre && window.more.genre(facts.genre), players, facts.maker].filter(Boolean).join('  ·  ');
    const d = await safely(() => x.api.infoText(g.realTitle || g.title, window.i18n.lang));
    if (!d?.text || !box.isConnected) return;
    about.textContent = `${d.text} (Wikipedia, CC BY-SA)`;
    about.hidden = false;
  }

  return { init(tools) { x = tools; }, open, isOf };
})();

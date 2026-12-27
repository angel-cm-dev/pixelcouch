// The window of a new version: what changed, downloading it and installing it. The work is done in update.js.
window.update = (() => {
  'use strict';
  const E = window.extras;
  const T = E.T;
  const $ = (s) => document.querySelector(s);
  let x = null; // { api, state, sfx, toast, player, idle }
  let u = { state: 'idle', prefs: {} };
  let shown = ''; // state drawn in the open page
  let open = false; // the open panel is the one of updates
  let told = ''; // version already announced as downloaded
  let bar = null;

  const mb = (n) => `${(n / 1048576).toLocaleString(window.i18n.lang, { maximumFractionDigits: n < 10485760 ? 1 : 0 })} MB`;
  const isMine = () => open && E.isOpen();
  const label = () => T('Actualizaciones', 'Updates');

  // ---------- What changed ----------
  function drawNotes(box, list) {
    box.replaceChildren();
    for (const v of list) {
      if (list.length > 1) { const h = document.createElement('h3'); h.textContent = `PixelCouch ${v.version}`; box.append(h); }
      for (const g of v.groups) {
        const h = document.createElement('h4');
        h.textContent = g.title;
        const ul = document.createElement('ul');
        for (const text of g.items) { const li = document.createElement('li'); li.textContent = text; ul.append(li); }
        box.append(h, ul);
      }
    }
  }
  const cache = {};
  async function putNotes(p) {
    const box = document.createElement('div');
    box.className = 'up-notes';
    p.add(box);
    const key = `${u.version}-${window.i18n.lang}`;
    if (!cache[key]) {
      box.textContent = T('Buscando las novedades…', 'Looking for what is new…');
      const list = await x.api.updateNotes(window.i18n.lang);
      if (list.length) cache[key] = list;
      if (!list.length) { box.remove(); return; }
    }
    if (box.isConnected) drawNotes(box, cache[key]);
  }

  // ---------- Page ----------
  /** The couch in front of the television: the screen tells what is going on. */
  function scene(p, text, small, mood = '') {
    const el = document.createElement('div');
    el.className = `up-scene ${mood}`;
    el.setAttribute('aria-hidden', 'true');
    const couch = document.querySelector('.launching .couch').cloneNode(true);
    const tv = document.createElement('div');
    tv.className = 'up-tv';
    tv.innerHTML = '<div class="up-screen"><small></small><b></b></div><i></i><i></i>';
    tv.querySelector('small').textContent = small || '';
    tv.querySelector('b').textContent = text;
    el.append(couch, tv);
    p.add(el);
    return el;
  }
  const main = (p, icon, name, run) => { const b = p.row(icon, name, null, run, 'main'); b.classList.add('up-main'); return b; };
  const safe = (p) => p.note([u.size ? mb(u.size) : '', T('Tus juegos, partidas y ajustes se quedan como están.', 'Your games, saves and settings stay as they are.')].filter(Boolean).join(' · '));
  const later = () => { x.api.laterUpdate(); E.close(); };
  const byHand = (p) => p.row('link', T('Descargar desde la página', 'Download from the website'), null, () => x.api.updatePage());

  const PAGES = {
    ready() {
      const p = E.page(label(), T('Hay una versión nueva', 'There is a new version'), later, 'main');
      E.wide();
      scene(p, u.version, T('nueva', 'new'));
      main(p, 'load', T('Actualizar ahora', 'Update now'), () => x.api.goUpdate());
      p.row('clock', T('Más tarde', 'Later'), null, later);
      p.row('next', T('Saltar esta versión', 'Skip this version'), null, () => { x.api.skipUpdate(); E.close(); x.toast(T('Te avisaré cuando salga la siguiente', 'You will be told about the next one')); });
      safe(p);
      putNotes(p);
      p.end();
    },
    download() {
      const p = E.page(label(), T(`Descargando PixelCouch ${u.version}`, `Downloading PixelCouch ${u.version}`), E.close, 'main');
      E.wide();
      const tv = scene(p, '0 %', T('descargando', 'downloading'), 'busy');
      const el = document.createElement('div');
      el.className = 'up-bar';
      el.setAttribute('role', 'progressbar');
      el.innerHTML = '<div><i></i></div><span></span>';
      bar = el;
      bar.screen = tv.querySelector('.up-screen b');
      p.add(el);
      main(p, 'play', T('Seguir usando PixelCouch', 'Keep using PixelCouch'), E.close);
      p.row('undo', T('Cancelar la descarga', 'Cancel the download'), null, () => x.api.stopUpdate());
      p.note(T('Puedes jugar mientras tanto. Te avisaré cuando esté lista.', 'You can play meanwhile. You will be told when it is ready.'));
      putNotes(p);
      p.end();
      progress();
    },
    downloaded() {
      const p = E.page(label(), T('Lista para instalar', 'Ready to install'), E.close, 'main');
      E.wide();
      scene(p, T('LISTA', 'READY'), u.version, 'win');
      main(p, 'load', T('Reiniciar y actualizar', 'Restart and update'), () => x.api.installUpdate());
      p.row('clock', T('Instalar cuando cierre PixelCouch', 'Install when I close PixelCouch'), null, () => { E.close(); x.toast(T('Se instalará al cerrar PixelCouch', 'It will be installed when you close PixelCouch')); });
      p.note(T('Tarda menos de un minuto y PixelCouch se abre solo al terminar.', 'It takes less than a minute and PixelCouch opens again by itself.'));
      putNotes(p);
      p.end();
    },
    install() {
      const p = E.page(label(), T('Instalando…', 'Installing…'), () => {}, 'main');
      E.wide();
      scene(p, u.version, T('instalando', 'installing'), 'busy');
      p.note(T('PixelCouch se cierra un momento y se abre solo al terminar. No apagues la PC.', 'PixelCouch closes for a moment and opens again by itself. Do not turn off the PC.'));
      p.end();
    },
    error() {
      const inWhat = { check: T('No se pudo buscar', 'Could not check'), download: T('No se pudo descargar', 'Could not download'), install: T('No se pudo instalar', 'Could not install') }[u.where];
      const p = E.page(label(), inWhat, E.close, 'main');
      E.wide();
      scene(p, T('SIN SEÑAL', 'NO SIGNAL'), '', 'lost');
      p.note({
        net: T('Parece que no hay internet. Revisa tu conexión y prueba otra vez.', 'It looks like there is no internet. Check your connection and try again.'),
        space: T('No hay espacio en el disco. Libera un poco y prueba otra vez.', 'The disk is full. Free some space and try again.'),
      }[u.why] || T('Algo falló. Prueba otra vez o descárgala desde la página. Tus partidas están bien.', 'Something failed. Try again or download it from the website. Your saves are fine.'));
      main(p, 'undo', T('Intentar otra vez', 'Try again'), () => (u.where === 'download' ? x.api.goUpdate() : x.api.checkUpdate()));
      byHand(p);
      p.row('back', T('Cerrar', 'Close'), null, E.close);
      p.end();
    },
    checking() {
      const p = E.page(label(), T('Buscando…', 'Checking…'), E.close, 'main');
      E.wide();
      scene(p, '• • •', '', 'busy');
      p.row('back', T('Cerrar', 'Close'), null, E.close);
      p.end();
    },
    none(focus) {
      const p = E.page(label(), T('Tienes la última versión', 'You have the latest version'), E.close, focus || 'main');
      E.wide();
      scene(p, u.current, T('al día', 'up to date'), 'win');
      main(p, 'undo', T('Buscar otra vez', 'Check again'), () => x.api.checkUpdate());
      p.row('note', T('Novedades de esta versión', 'What is new in this version'), null, () => news(true));
      const pref = (name, k) => p.check(name, u.prefs[k], async () => { u = await x.api.updatePrefs({ [k]: !u.prefs[k] }); if (u.state === 'none') PAGES.none(k); }, k);
      pref(T('Avisarme cuando haya una versión nueva', 'Tell me when there is a new version'), 'check');
      pref(T('Descargarla sola', 'Download it by itself'), 'download');
      p.row('back', T('Cerrar', 'Close'), null, E.close);
      p.end();
    },
  };
  PAGES.idle = PAGES.none;

  function progress() {
    if (!bar) return;
    const n = u.percent || 0;
    bar.setAttribute('aria-valuenow', n);
    bar.querySelector('i').style.clipPath = `inset(0 ${100 - n}% 0 0)`;
    bar.screen.textContent = `${n} %`;
    const left = u.speed > 0 ? Math.ceil((u.total - u.done) / u.speed) : 0;
    const time = left > 90 ? T(`faltan ${Math.round(left / 60)} min`, `${Math.round(left / 60)} min left`) : left > 0 ? T(`faltan ${left} s`, `${left} s left`) : '';
    bar.querySelector('span').textContent = [u.total ? T(`${mb(u.done)} de ${mb(u.total)}`, `${mb(u.done)} of ${mb(u.total)}`) : '', time].filter(Boolean).join(' · ');
  }
  function draw() { bar = null; shown = u.state; if (u.state === 'downloaded') told = u.version; if (u.state === 'error') told = 'error'; PAGES[u.state](); open = true; }

  /** What changed in the version just installed. */
  async function news(byMe) {
    const n = await x.api.updateNews(window.i18n.lang);
    if (!byMe && (!n.fresh || !x.idle())) return !n.fresh;
    x.api.updateSeen();
    if (!n.list.length) { if (byMe) x.toast(T('No hay notas de esta versión', 'There are no notes for this version')); return true; }
    const p = E.page(byMe ? label() : T('PixelCouch se actualizó', 'PixelCouch was updated'), T(`Novedades de la ${n.version}`, `What is new in ${n.version}`), byMe ? draw : E.close, 'main');
    E.wide();
    shown = 'news';
    open = false;
    scene(p, n.version, T('novedades', 'what is new'), 'win');
    main(p, byMe ? 'back' : 'play', byMe ? T('Volver', 'Back') : T('Listo, a jugar', 'Done, let’s play'), byMe ? draw : E.close);
    const box = document.createElement('div');
    box.className = 'up-notes';
    drawNotes(box, n.list);
    p.add(box);
    p.end();
    return true;
  }

  // ---------- The button on the side ----------
  function paint() {
    const b = $('#open-update');
    const on = (!u.skipped && ['ready', 'download', 'downloaded', 'install'].includes(u.state)) || (u.state === 'error' && u.where !== 'check');
    b.hidden = !on;
    if (!on) return;
    $('#update-em').textContent = u.state === 'download' ? `${u.percent} %` : u.state === 'downloaded' ? T('lista', 'ready') : u.version;
    b.title = T(`Actualizar a PixelCouch ${u.version}`, `Update to PixelCouch ${u.version}`);
    b.style.setProperty('--done', u.state === 'download' ? (u.percent || 0) / 100 : 0);
  }
  function got(next) {
    const failed = u.state === 'download' && next.state === 'error';
    u = next;
    paint();
    if (isMine()) { if (u.state === shown && u.state === 'download') progress(); else if (u.state !== shown) draw(); } else if (failed) x.toast(T('No se pudo descargar la actualización', 'The update could not be downloaded'), 'error');
  }
  /** Opens by itself only in the library with nothing else open: never over a game. */
  let newsDone = false;
  async function offer() {
    if (!x.idle()) return;
    if (!newsDone) { newsDone = await news(false); if (E.isOpen()) return; }
    if (!x.idle()) return;
    if (u.state === 'ready' && u.ask) { u.ask = false; x.api.laterUpdate(); draw(); } else if (u.state === 'downloaded' && told !== u.version) { told = u.version; draw(); } else if (u.state === 'error' && u.where === 'install' && told !== 'error') { told = 'error'; draw(); }
  }

  async function init(tools) {
    x = tools;
    x.api.onUpdate?.(got);
    $('#open-update').addEventListener('click', () => { x.sfx.play('select'); draw(); });
    got(await x.api.updateState());
    if (window.launcher) setInterval(offer, 1500);
  }
  /** From Settings: shows what is known, or looks for it. */
  function page() {
    draw();
    if (['idle', 'none'].includes(u.state) || (u.state === 'error' && u.where === 'check')) x.api.checkUpdate();
  }
  return { init, page, paint, closed: () => { open = false; } };
})();

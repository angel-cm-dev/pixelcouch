// Interfaz del lanzador: biblioteca, búsqueda, filtros, portadas, "Seguir jugando",
// reproductor integrado con ranuras de guardado, avance rápido/rebobinar, modos PC/Mando y sonidos.
(() => {
  'use strict';

  // Si se abre fuera de Electron (solo para previsualizar el diseño) usamos datos de ejemplo.
  const api = window.launcher || demoApi();
  const sfx = window.sfx || { play() {}, setEnabled() {} };
  const pad = window.pad || { on() {}, isHeld: () => false };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];
  const els = {
    welcome: $('#welcome'), app: $('#app'), grid: $('#grid'), search: $('#search'), scroller: $('#scroller'),
    viewTitle: $('#view-title'), viewSub: $('#view-sub'), folderName: $('#folder-name'),
    empty: $('#empty'), emptyTitle: $('#empty-title'), emptyText: $('#empty-text'), emptyAction: $('#empty-action'),
    emuWarning: $('#emu-warning'), settings: $('#settings'), launching: $('#launching'), launchTitle: $('#launch-title'),
    toasts: $('#toasts'), hero: $('#hero'), coversBanner: $('#covers-banner'),
    regionSel: $('#filter-region'), folderSel: $('#filter-folder'),
  };

  const state = {
    config: null, games: [], view: 'all', query: '',
    kind: 'all', region: '', folder: '',
    visible: [], selected: -1,
  };

  const VIEWS = ['all', 'fav', 'recent'];
  const VIEW_TITLES = { all: 'Todos los juegos', fav: 'Favoritos', recent: 'Jugados recientemente' };
  const PLAY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>';
  const STAR_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';

  // ---------- Utilidades ----------
  const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };

  function hashHue(text) {
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
    return h % 360;
  }

  function initials(title) {
    const words = title.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w && !/^(the|of|and|de|la|el|los|las|del)$/i.test(w));
    if (!words.length) return '?';
    return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
  }

  function formatSize(bytes) {
    if (!bytes) return '';
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(mb < 10 ? 1 : 0)} MB` : `${Math.round(bytes / 1024)} KB`;
  }

  function timeAgo(ms) {
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return 'hace un momento';
    const m = Math.round(s / 60);
    if (m < 60) return `hace ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `hace ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? 'ayer' : `hace ${d} días`;
  }

  const fmtDate = (ms) => new Date(ms).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  // ROMs y portadas se sirven por el protocolo interno app://rom/ (solo dentro de la carpeta elegida).
  const romUrl = (p) => 'app://rom/' + encodeURIComponent(p);
  const coverSrc = (g) => (window.launcher ? romUrl(g.cover) : g.cover);

  function blobUrl(bytes) {
    return bytes && bytes.length ? URL.createObjectURL(new Blob([bytes], { type: 'image/png' })) : '';
  }

  function toast(message, type = '') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    els.toasts.appendChild(el);
    if (type === 'error') sfx.play('error');
    setTimeout(() => { el.classList.add('leave'); el.addEventListener('animationend', () => el.remove()); }, 3200);
  }

  const gameByPath = (p) => state.games.find((g) => g.path === p);

  // ---------- Datos ----------
  async function loadGames({ quiet = false } = {}) {
    const res = await api.scanRoms();
    state.games = res.games || [];
    if (!quiet) toast(state.games.length ? `${state.games.length} juegos encontrados` : 'No encontré juegos en esa carpeta');
    fillFilterOptions();
    render();
    renderHero();
    updateCoversBanner();
  }

  function applyConfig(config) {
    state.config = config;
    const html = document.documentElement;
    html.dataset.theme = config.theme || 'galaxia';
    html.dataset.ui = config.uiMode || 'pc';
    sfx.setEnabled(config.sounds !== false);
    const folder = config.romFolder || '';
    els.folderName.textContent = folder ? folder.split(/[\\/]/).filter(Boolean).pop() : 'Carpeta';
    els.folderName.parentElement.title = folder || 'Cambiar carpeta de juegos';
    $('#set-folder').textContent = folder || 'Sin elegir';
    $('#set-emu').textContent = config.emulatorPath || 'No encontrado';
    $('#set-fullscreen').checked = !!config.fullscreen;
    $('#set-hidemenu').checked = !!config.hideMenu;
    $('#set-sounds').checked = config.sounds !== false;
    const mode = config.playMode || 'integrado';
    $$('.seg-play').forEach((s) => s.setAttribute('aria-checked', String(s.dataset.mode === mode)));
    $$('.seg-ui, .mode-btn').forEach((s) => s.setAttribute('aria-checked', String(s.dataset.ui === (config.uiMode || 'pc'))));
    $('#row-hidemenu').hidden = mode !== 'externo';
    $('#row-emu').hidden = mode !== 'externo';
    els.emuWarning.hidden = !!config.emulatorPath || mode === 'integrado';
    $$('.theme-chip').forEach((chip) => chip.setAttribute('aria-checked', String(chip.dataset.theme === config.theme)));
  }

  // ---------- Filtros ----------
  function fillFilterOptions() {
    const regions = [...new Set(state.games.map((g) => g.region).filter(Boolean))].sort();
    const folders = [...new Set(state.games.map((g) => g.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    const fill = (sel, values, current) => {
      sel.replaceChildren(new Option('Todas', ''), ...values.map((v) => new Option(v, v)));
      sel.value = values.includes(current) ? current : '';
    };
    fill(els.regionSel, regions, state.region);
    fill(els.folderSel, folders, state.folder);
    state.region = els.regionSel.value;
    state.folder = els.folderSel.value;
    $('#folder-filter-wrap').hidden = folders.length === 0;
  }

  const filtersActive = () => state.kind !== 'all' || state.region || state.folder;

  function clearFilters() {
    state.kind = 'all'; state.region = ''; state.folder = '';
    els.regionSel.value = ''; els.folderSel.value = '';
    $$('.chip').forEach((c) => c.setAttribute('aria-checked', String(c.dataset.kind === 'all')));
    render();
  }

  // ---------- Render de la biblioteca ----------
  function currentList() {
    const favs = new Set(state.config.favorites);
    let list = state.games;
    if (state.view === 'fav') list = list.filter((g) => favs.has(g.path));
    if (state.view === 'recent') list = state.config.recents.map(gameByPath).filter(Boolean);
    if (state.kind === 'hack') list = list.filter((g) => g.hack);
    if (state.kind === 'orig') list = list.filter((g) => !g.hack);
    if (state.region) list = list.filter((g) => g.region === state.region);
    if (state.folder) list = list.filter((g) => g.folder === state.folder || g.folder.startsWith(state.folder + '\\') || g.folder.startsWith(state.folder + '/'));
    if (state.query) {
      const terms = normalize(state.query).split(/\s+/).filter(Boolean);
      list = list.filter((g) => {
        const hay = normalize(`${g.title} ${g.file} ${g.region} ${g.folder} ${g.hack ? 'hack' : ''}`);
        return terms.every((t) => hay.includes(t));
      });
    }
    return list;
  }

  function updateCounts() {
    const paths = new Set(state.games.map((g) => g.path));
    $('#count-all').textContent = state.games.length;
    $('#count-fav').textContent = state.config.favorites.filter((p) => paths.has(p)).length;
    $('#count-recent').textContent = state.config.recents.filter((p) => paths.has(p)).length;
  }

  function render() {
    const list = currentList();
    state.visible = list;
    state.selected = list.length ? Math.min(Math.max(state.selected, 0), list.length - 1) : -1;
    updateCounts();
    $('#filters-clear').hidden = !filtersActive();

    els.viewTitle.textContent = VIEW_TITLES[state.view];
    els.viewSub.textContent = state.query
      ? `${list.length} resultado${list.length === 1 ? '' : 's'} para “${state.query}”`
      : `${list.length} juego${list.length === 1 ? '' : 's'}`;

    const favs = new Set(state.config.favorites);
    const frag = document.createDocumentFragment();
    list.forEach((g, i) => frag.appendChild(makeCard(g, i, favs.has(g.path))));
    els.grid.replaceChildren(frag);
    highlight(false);

    const isEmpty = list.length === 0;
    els.grid.hidden = isEmpty;
    els.empty.hidden = !isEmpty;
    if (isEmpty) renderEmpty();
    renderHeroVisibility();
  }

  function makeCard(g, i, isFav) {
    const hue = hashHue(g.title);
    const card = document.createElement('article');
    card.className = 'card';
    card.dataset.index = i;
    card.style.setProperty('--i', Math.min(i, 30));
    card.style.setProperty('--g1', `hsl(${hue} 70% 52%)`);
    card.style.setProperty('--g2', `hsl(${(hue + 50) % 360} 75% 38%)`);
    card.title = g.file;

    const cover = document.createElement('div');
    cover.className = 'cover';
    const ini = document.createElement('span');
    ini.className = 'initials';
    ini.textContent = initials(g.title);
    cover.appendChild(ini);
    if (g.cover) {
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.alt = '';
      img.src = coverSrc(g);
      img.onload = () => cover.classList.add('has-art');
      img.onerror = () => img.remove();
      cover.appendChild(img);
    }

    const fav = document.createElement('button');
    fav.className = 'fav' + (isFav ? ' on' : '');
    fav.title = 'Favorito (F)';
    fav.setAttribute('aria-label', `Marcar ${g.title} como favorito`);
    fav.innerHTML = STAR_ICON;
    fav.addEventListener('click', (e) => { e.stopPropagation(); toggleFavorite(g, fav); });

    const play = document.createElement('button');
    play.className = 'play';
    play.title = 'Jugar (Enter)';
    play.setAttribute('aria-label', `Jugar ${g.title}`);
    play.innerHTML = PLAY_ICON;
    play.addEventListener('click', (e) => { e.stopPropagation(); launch(g); });
    cover.append(fav, play);

    const meta = document.createElement('div');
    meta.className = 'meta';
    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = g.title;
    const tags = document.createElement('div');
    tags.className = 'tags';
    for (const [text, cls] of [[g.hack ? 'HACK' : '', 'hack'], [g.region, 'region'], [g.ext, ''], [formatSize(g.size), '']]) {
      if (!text) continue;
      const t = document.createElement('span');
      t.className = `tag ${cls}`;
      t.textContent = text;
      tags.appendChild(t);
    }
    meta.append(title, tags);
    card.append(cover, meta);
    card.addEventListener('click', () => { if (state.selected !== i) sfx.play('move'); select(i); });
    card.addEventListener('dblclick', () => launch(g));
    return card;
  }

  function renderEmpty() {
    els.emptyAction.hidden = true;
    if (state.query || filtersActive()) {
      els.emptyTitle.textContent = 'Nada coincide';
      els.emptyText.textContent = 'Prueba con otra palabra o quita los filtros.';
      els.emptyAction.textContent = 'Borrar búsqueda y filtros';
      els.emptyAction.onclick = () => { els.search.value = ''; state.query = ''; clearFilters(); };
      els.emptyAction.hidden = false;
    } else if (state.view === 'fav') {
      els.emptyTitle.textContent = 'Aún no tienes favoritos';
      els.emptyText.textContent = 'Pulsa la estrella de un juego, la tecla F o el botón Y del mando.';
    } else if (state.view === 'recent') {
      els.emptyTitle.textContent = 'Todavía no has jugado nada';
      els.emptyText.textContent = 'Los juegos que abras aparecerán aquí.';
    } else {
      els.emptyTitle.textContent = 'No encontré juegos en esta carpeta';
      els.emptyText.textContent = 'Asegúrate de que tus ROMs (.sfc, .smc, .zip…) estén en la carpeta elegida o en sus subcarpetas.';
      els.emptyAction.textContent = 'Elegir otra carpeta';
      els.emptyAction.onclick = pickFolder;
      els.emptyAction.hidden = false;
    }
  }

  function select(i) {
    state.selected = i;
    highlight(true);
  }

  function highlight(scroll) {
    els.grid.querySelectorAll('.card.selected').forEach((c) => c.classList.remove('selected'));
    const card = els.grid.children[state.selected];
    if (!card) return;
    card.classList.add('selected');
    if (!scroll) return;
    // En la primera fila subimos del todo para que se vea "Seguir jugando".
    if (state.selected < columns()) els.scroller.scrollTo({ top: 0, behavior: 'smooth' });
    else card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function moveSelection(delta) {
    const n = state.visible.length;
    if (!n) return;
    const next = Math.min(n - 1, Math.max(0, state.selected + delta));
    if (next !== state.selected) sfx.play('move');
    state.selected = next;
    highlight(true);
  }

  function columns() {
    const cards = els.grid.children;
    if (cards.length < 2) return 1;
    const top = cards[0].offsetTop;
    let n = 0;
    while (n < cards.length && cards[n].offsetTop === top) n++;
    return n || 1;
  }

  function setView(view) {
    state.view = view;
    state.selected = 0;
    $$('.nav-item[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    render();
    els.scroller.scrollTop = 0;
  }

  // ---------- Seguir jugando ----------
  let heroGame = null;
  let heroUrl = '';

  async function renderHero() {
    const last = (state.config.recents || []).map(gameByPath).find(Boolean);
    heroGame = last || null;
    if (!heroGame) { els.hero.hidden = true; return; }
    const g = heroGame;
    $('#hero-title').textContent = g.title;
    const slots = await api.listSlots(g.id);
    const auto = slots.find((s) => s.slot === 'auto');
    $('#hero-meta').textContent = auto?.exists ? `Lo dejaste ${timeAgo(auto.time)}` : 'Jugado recientemente';
    $('#hero-continue').dataset.resume = auto?.exists ? '1' : '';
    if (heroUrl) URL.revokeObjectURL(heroUrl);
    heroUrl = blobUrl(await api.readData('shots', `${g.id}-auto`));
    const img = $('#hero-img');
    const src = heroUrl || (g.cover ? coverSrc(g) : '');
    const hue = hashHue(g.title);
    els.hero.style.setProperty('--g1', `hsl(${hue} 70% 45%)`);
    els.hero.style.setProperty('--g2', `hsl(${(hue + 60) % 360} 70% 30%)`);
    $('.hero-shot').hidden = !src;
    if (src) img.src = src;
    $('#hero-bg').style.backgroundImage = src ? `url("${src}")` : '';
    els.hero.classList.toggle('is-shot', !!heroUrl);
    renderHeroVisibility();
  }

  function renderHeroVisibility() {
    els.hero.hidden = !heroGame || state.view !== 'all' || !!state.query || filtersActive();
  }

  function continueHero(fromStart = false) {
    if (!heroGame) return;
    launch(heroGame, { resume: !fromStart && !!$('#hero-continue').dataset.resume });
  }

  // ---------- Portadas ----------
  function updateCoversBanner() {
    const missing = state.games.filter((g) => !g.cover).length;
    const dismissed = store.get('coversDismissed') === String(state.games.length);
    els.coversBanner.hidden = !window.launcher || missing < Math.max(3, state.games.length * 0.25) || dismissed || coversBusy;
    $('#covers-text').textContent = `${missing} juegos no tienen portada. ¿Las descargo automáticamente?`;
  }

  let coversBusy = false;
  async function fetchCovers() {
    if (coversBusy || !api.fetchCovers) return;
    coversBusy = true;
    els.coversBanner.hidden = false;
    $('#covers-go').hidden = true;
    $('#covers-progress').hidden = false;
    $('#covers-text').textContent = 'Buscando portadas…';
    sfx.play('select');
    const res = await api.fetchCovers();
    coversBusy = false;
    $('#covers-go').hidden = false;
    $('#covers-progress').hidden = true;
    if (!res.ok) {
      toast(res.reason === 'network' ? 'No pude conectar con el servidor de portadas. Revisa tu internet.' : 'Ya estoy buscando portadas', 'error');
      updateCoversBanner();
      return;
    }
    store.set('coversDismissed', String(state.games.length));
    els.coversBanner.hidden = true;
    toast(res.total ? `🖼️ ${res.found} portadas nuevas (${res.missing} sin encontrar)` : 'Todos tus juegos ya tienen portada');
    await loadGames({ quiet: true });
  }

  api.onCoversProgress?.((p) => {
    const bar = $('#covers-progress i');
    if (p.phase === 'index') $('#covers-text').textContent = 'Descargando la lista de portadas…';
    else {
      $('#covers-text').textContent = `Descargando portadas… ${p.done} de ${p.total} (${p.found} encontradas)`;
      bar.style.width = `${Math.round((p.done / p.total) * 100)}%`;
    }
  });

  // ---------- Acciones ----------
  async function toggleFavorite(game, button) {
    const favs = new Set(state.config.favorites);
    const on = !favs.has(game.path);
    on ? favs.add(game.path) : favs.delete(game.path);
    state.config = await api.setConfig({ favorites: [...favs] });
    sfx.play(on ? 'fav' : 'unfav');
    if (button) {
      button.classList.toggle('on', on);
      button.classList.remove('pop');
      void button.offsetWidth;
      button.classList.add('pop');
    }
    toast(on ? `★ ${game.title} añadido a favoritos` : `${game.title} quitado de favoritos`);
    if (state.view === 'fav') render(); else updateCounts();
  }

  function showLaunching(title) {
    els.launchTitle.textContent = title;
    els.launching.classList.remove('out');
    els.launching.hidden = false;
  }

  function hideLaunching() {
    if (els.launching.hidden) return;
    els.launching.classList.add('out');
    setTimeout(() => { els.launching.hidden = true; }, 400);
  }

  function launch(game, opts = {}) {
    sfx.play('launch');
    // .jma no lo soporta el núcleo web: se abre siempre en el Snes9x clásico.
    const external = state.config.playMode === 'externo' || game.ext === 'JMA';
    return external ? launchExternal(game) : player.open(game, opts);
  }

  async function launchExternal(game) {
    if (!state.config.emulatorPath) {
      toast('Primero indícame dónde está snes9x.exe', 'error');
      return pickEmulator();
    }
    showLaunching(game.title);
    const started = Date.now();
    const res = await api.launchExternal(game.path);
    await sleep(Math.max(0, 1400 - (Date.now() - started)));
    hideLaunching();
    if (!res.ok) {
      const msg = {
        'no-emulator': 'No encuentro snes9x.exe. Revísalo en Ajustes.',
        'no-rom': 'Ese archivo ya no está en la carpeta. Vuelve a buscar los juegos.',
        spawn: 'Snes9x no pudo abrirse: ' + (res.message || ''),
      }[res.reason] || 'No se pudo abrir el juego.';
      toast(msg, 'error');
      return;
    }
    state.config.recents = res.recents;
    updateCounts();
    renderHero();
  }

  async function pickFolder() {
    const config = await api.pickRomFolder();
    if (!config) return;
    applyConfig(config);
    showApp();
    await loadGames();
  }

  async function pickEmulator() {
    const config = await api.pickEmulator();
    if (!config) return;
    applyConfig(config);
    toast('Emulador listo ✔');
  }

  function showApp() {
    els.welcome.hidden = true;
    els.app.hidden = false;
  }

  async function setUiMode(mode, { silent = false } = {}) {
    if (state.config.uiMode === mode) return;
    applyConfig(await api.setConfig({ uiMode: mode }));
    api.toggleFullscreen(mode === 'mando');
    if (!silent) toast(mode === 'mando' ? '🎮 Modo Mando: usa tu mando para todo' : '🖥️ Modo PC: ratón y teclado');
    sfx.play('select');
    requestAnimationFrame(() => highlight(true));
  }

  function openSettings() {
    els.settings.hidden = false;
    sfx.play('open');
    settingsFocus = 0;
    focusSettings(0);
  }
  function closeSettings() {
    els.settings.hidden = true;
    sfx.play('close');
  }

  // Navegación de Ajustes con mando: recorre los controles en orden.
  let settingsFocus = 0;
  function settingsControls() {
    return $$('#settings button, #settings input[type=checkbox]').filter((el) => !el.closest('[hidden]'));
  }
  function focusSettings(delta) {
    const list = settingsControls();
    if (!list.length) return;
    settingsFocus = (settingsFocus + delta + list.length) % list.length;
    const el = list[settingsFocus];
    (el.type === 'checkbox' ? el.closest('label') : el).scrollIntoView({ block: 'nearest' });
    el.focus();
  }

  // ---------- Reproductor integrado ----------
  const player = (() => {
    const root = $('#player');
    const stage = $('#player-stage');
    const pause = $('#pause');
    const mainView = $('#pause-main');
    const slotsView = $('#pause-slots');
    const items = [...pause.querySelectorAll('.pause-item')];
    let game = null;
    let opts = {};
    let frame = null;
    let started = false;
    let idleTimer = null;
    let focusIndex = 0;
    let lastShot = null; // captura tomada justo antes de pausar
    let slotMode = 'save';
    let slotButtons = [];
    let slotFocus = 0;
    let slotUrls = [];
    let speedMode = '';
    let sramReady = false; // no aceptamos guardados del juego hasta haber cargado la partida real

    const emu = () => frame?.contentWindow?.EJS_emulator || null;
    const gm = () => emu()?.gameManager || null;
    const isOpen = () => !root.hidden;
    const isPaused = () => !pause.hidden;
    const inSlots = () => isPaused() && !slotsView.hidden;

    function accentColor() {
      return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#8b5cf6';
    }

    function open(g, o = {}) {
      game = g;
      opts = o;
      started = false;
      sramReady = false;
      lastShot = null;
      $('#player-title').textContent = g.title;
      $('#pause-title').textContent = g.title;
      pause.hidden = true;
      showLaunching(g.title);
      // A las ROMs sin extensión les damos una (".sfc") para que el núcleo las reconozca.
      const rom = romUrl(g.path) + (g.noExt ? `/${g.id}.sfc` : '');
      const q = new URLSearchParams({ rom, title: g.title, id: g.id, color: accentColor() });
      frame = document.createElement('iframe');
      frame.title = g.title;
      frame.allow = 'fullscreen; gamepad; autoplay';
      frame.src = 'player.html?' + q.toString();
      stage.replaceChildren(frame);
      root.hidden = false;
      document.title = `${g.title} · Snes9x`;
      if (state.config.fullscreen || state.config.uiMode === 'mando') api.toggleFullscreen(true);
      setTimeout(() => {
        if (game === g && !started) fail('El juego tarda demasiado en arrancar. Prueba en modo Snes9x clásico (Ajustes).');
      }, 25000);
    }

    async function onStarted() {
      started = true;
      const e = emu();
      // La partida (SRAM) ya la colocó el reproductor antes de arrancar (ver getSram).
      // A partir de aquí los guardados del juego ya contienen la partida real.
      setTimeout(() => { if (frame) sramReady = true; }, 1500);
      if (opts.resume) {
        const st = await api.readData('states', `${game.id}-auto`);
        if (st) { try { e.gameManager.loadState(st); } catch {} }
      }
      hideLaunching();
      state.config.recents = await api.markPlayed(game.path);
      updateCounts();
      focusGame();
      wake();
    }

    function focusGame() {
      if (!frame) return;
      frame.focus();
      try { frame.contentWindow.focus(); } catch {}
    }

    function fail(message) {
      hideLaunching();
      toast(message, 'error');
      close(false);
    }

    // Captura del juego (para miniaturas). El núcleo debe estar corriendo; si tarda, seguimos sin ella.
    async function grabShot() {
      const g = gm();
      if (!g) return null;
      try {
        return await Promise.race([g.screenshot(), sleep(700).then(() => null)]);
      } catch { return null; }
    }

    async function autoSave() {
      const g = gm();
      if (!g || !started) return;
      try {
        const shot = isPaused() ? lastShot : await grabShot();
        await api.writeData('states', `${game.id}-auto`, g.getState());
        if (shot) await api.writeData('shots', `${game.id}-auto`, shot);
      } catch (err) { console.warn('Autoguardado falló', err); }
    }

    async function close(save = true) {
      if (!isOpen()) return;
      setSpeed('');
      const g = gm();
      if (save && g && started) {
        await autoSave();
        sramReady = true;
        try { g.saveSaveFiles(); } catch {}
        await sleep(250);
      }
      sramReady = false;
      sfx.play('close');
      pause.hidden = true;
      stage.replaceChildren(); // destruye el emulador por completo
      frame = null;
      game = null;
      root.hidden = true;
      root.classList.remove('idle');
      document.title = 'Snes9x Launcher';
      if (state.config.uiMode !== 'mando') api.toggleFullscreen(false);
      highlight(true);
      renderHero();
    }

    async function setPaused(on, view = 'main') {
      const e = emu();
      if (!e || !started) return;
      if (on) {
        if (!isPaused()) {
          setSpeed('');
          lastShot = await grabShot();
          e.pause?.(true);
          sfx.play('open');
        }
        pause.hidden = false;
        root.classList.remove('idle');
        if (view === 'main') showMain(); else showSlots(view);
      } else {
        pause.hidden = true;
        sfx.play('close');
        e.play?.(true);
        focusGame();
        wake();
      }
    }

    function showMain() {
      slotsView.hidden = true;
      mainView.hidden = false;
      focusIndex = Math.max(0, focusIndex);
      moveFocus(0);
    }

    function moveFocus(delta) {
      focusIndex = (focusIndex + delta + items.length) % items.length;
      items.forEach((b, i) => b.classList.toggle('focus', i === focusIndex));
      items[focusIndex].focus();
      if (delta) sfx.play('move');
    }

    // ---- Ranuras ----
    async function showSlots(mode) {
      slotMode = mode;
      mainView.hidden = true;
      slotsView.hidden = false;
      $('#slots-label').textContent = mode === 'save' ? 'Guardar partida' : 'Cargar partida';
      $('#slots-title').textContent = mode === 'save' ? 'Elige dónde guardar' : 'Elige qué partida cargar';
      slotUrls.forEach(URL.revokeObjectURL);
      slotUrls = [];
      const info = await api.listSlots(game.id);
      const list = mode === 'save' ? info.filter((s) => s.slot !== 'auto') : info;
      const box = $('#slots');
      box.replaceChildren();
      slotButtons = [];
      for (const s of list) {
        const btn = document.createElement('button');
        btn.className = 'slot' + (s.exists ? '' : ' empty');
        btn.disabled = mode === 'load' && !s.exists;
        const thumb = document.createElement('div');
        thumb.className = 'slot-thumb';
        if (s.exists) {
          const url = blobUrl(await api.readData('shots', `${game.id}-${s.slot}`));
          if (url) { slotUrls.push(url); const img = document.createElement('img'); img.src = url; img.alt = ''; thumb.appendChild(img); }
        }
        if (!thumb.firstChild) thumb.textContent = s.exists ? '💾' : '+';
        const name = document.createElement('b');
        name.textContent = s.slot === 'auto' ? 'Autoguardado' : `Ranura ${s.slot}`;
        const when = document.createElement('small');
        when.textContent = s.exists ? fmtDate(s.time) : 'Vacía';
        btn.append(thumb, name, when);
        btn.addEventListener('click', () => chooseSlot(s));
        btn.addEventListener('mouseenter', () => { slotFocus = slotButtons.indexOf(btn); markSlot(); });
        box.appendChild(btn);
        slotButtons.push(btn);
      }
      slotFocus = Math.max(0, slotButtons.findIndex((b) => !b.disabled));
      markSlot();
    }

    function markSlot() {
      slotButtons.forEach((b, i) => b.classList.toggle('focus', i === slotFocus));
      slotButtons[slotFocus]?.focus();
    }

    function moveSlot(delta) {
      if (!slotButtons.length) return;
      let i = slotFocus;
      for (let n = 0; n < slotButtons.length; n++) {
        i = (i + delta + slotButtons.length) % slotButtons.length;
        if (!slotButtons[i].disabled) break;
      }
      if (i !== slotFocus) sfx.play('move');
      slotFocus = i;
      markSlot();
    }

    async function chooseSlot(s) {
      if (slotMode === 'save') {
        await saveToSlot(s.slot, lastShot);
        await setPaused(false);
      } else if (s.exists) {
        await loadFromSlot(s.slot);
        await setPaused(false);
      }
    }

    async function saveToSlot(slot, shot) {
      const g = gm();
      if (!g || !started) return;
      try {
        const ok = await api.writeData('states', `${game.id}-${slot}`, g.getState());
        if (shot) await api.writeData('shots', `${game.id}-${slot}`, shot);
        sfx.play(ok ? 'save' : 'error');
        toast(ok ? `💾 Guardado en la ranura ${slot}` : 'No se pudo guardar la partida', ok ? '' : 'error');
      } catch { toast('Este juego no permite guardar ahora mismo', 'error'); }
    }

    async function loadFromSlot(slot) {
      const g = gm();
      if (!g || !started) return;
      const data = await api.readData('states', `${game.id}-${slot}`);
      if (!data) return toast('Esa ranura está vacía', 'error');
      try {
        g.loadState(data);
        sfx.play('select');
        toast(slot === 'auto' ? '⏪ Autoguardado cargado' : `⏪ Ranura ${slot} cargada`);
      } catch { toast('No se pudo cargar la partida', 'error'); }
    }

    function openControls() {
      const e = emu();
      if (!e?.controlMenu) return;
      pause.hidden = true;
      e.controlMenu.style.display = '';
      const watch = setInterval(() => {
        if (!emu() || e.controlMenu.style.display === 'none') { clearInterval(watch); if (isOpen()) setPaused(true); }
      }, 200);
    }

    async function act(name) {
      sfx.play('select');
      switch (name) {
        case 'resume': return setPaused(false);
        case 'save': return showSlots('save');
        case 'load': return showSlots('load');
        case 'restart': gm()?.restart(); toast('Juego reiniciado'); return setPaused(false);
        case 'controls': return openControls();
        case 'exit': return close();
      }
    }

    // ---- Avance rápido / rebobinar ----
    function setSpeed(mode) {
      const g = gm();
      if (mode === speedMode) return;
      if (g) {
        try {
          if (speedMode === 'ff') g.functions.toggleFastForward(0);
          if (speedMode === 'rw') g.functions.toggleRewind(0);
          if (mode === 'ff') g.functions.toggleFastForward(1);
          if (mode === 'rw') g.functions.toggleRewind(1);
        } catch {}
      }
      speedMode = mode;
      const pill = $('#speed');
      pill.hidden = !mode;
      if (mode) {
        $('#speed-icon').textContent = mode === 'ff' ? '⏩' : '⏪';
        $('#speed-text').textContent = mode === 'ff' ? 'Avance rápido' : 'Rebobinando';
        pill.className = `speed ${mode}`;
      }
    }

    // La barra superior se esconde sola mientras juegas.
    function wake() {
      root.classList.remove('idle');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { if (isOpen() && !isPaused()) root.classList.add('idle'); }, 2500);
    }

    async function quickSave() {
      if (!started || isPaused()) return;
      await saveToSlot('1', await grabShot());
    }

    // Teclado (llega del documento o reenviado desde el juego).
    function onKey(e, down = true) {
      const key = e.key;
      if (!started) return;
      if (key === ' ' || key === 'Backspace') {
        if (isPaused()) return;
        e.preventDefault?.();
        setSpeed(down ? (key === ' ' ? 'ff' : 'rw') : '');
        return;
      }
      if (!down) return;
      if (key === 'Escape') {
        e.preventDefault?.();
        if (inSlots()) { sfx.play('back'); showMain(); } else setPaused(!isPaused());
        return;
      }
      if (key === 'F11') { e.preventDefault?.(); api.toggleFullscreen(); return; }
      if (key === 'F5') { e.preventDefault?.(); quickSave(); return; }
      if (key === 'F8') { e.preventDefault?.(); if (!isPaused()) loadFromSlot('1'); return; }
      if (!isPaused()) return;
      const delta = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[key];
      if (delta === undefined) return;
      e.preventDefault?.();
      if (inSlots()) moveSlot(delta); else moveFocus(delta);
    }

    // Mando.
    function onPad({ type, name }) {
      if (!started) return;
      if (!isPaused()) {
        if (type === 'press' && (name === 'HOME' || ((name === 'START' || name === 'SELECT') && pad.isHeld('START') && pad.isHeld('SELECT')))) {
          setPaused(true);
        } else if (name === 'RT' || name === 'LT') {
          if (type === 'press') setSpeed(name === 'RT' ? 'ff' : 'rw');
          if (type === 'release') setSpeed('');
        }
        return;
      }
      if (type === 'release') return;
      if (inSlots()) {
        if (name === 'LEFT' || name === 'UP') moveSlot(-1);
        else if (name === 'RIGHT' || name === 'DOWN') moveSlot(1);
        else if (name === 'A') slotButtons[slotFocus]?.click();
        else if (name === 'B') { sfx.play('back'); showMain(); }
        return;
      }
      if (name === 'UP') moveFocus(-1);
      else if (name === 'DOWN') moveFocus(1);
      else if (name === 'A' && type === 'press') items[focusIndex].click();
      else if ((name === 'B' || name === 'START' || name === 'HOME') && type === 'press') setPaused(false);
    }

    // El reproductor (iframe) pide la partida guardada justo antes de arrancar el juego:
    // primero la del launcher; si no hay, la del Snes9x clásico.
    window.launcherBridge = {
      async getSram() {
        if (!game) return null;
        const own = await api.readData('saves', game.id);
        if (own) return own;
        const classic = await api.classicSram(game.path);
        if (classic) toast('💾 Importé tu partida del Snes9x clásico');
        return classic;
      },
    };

    items.forEach((b, i) => {
      b.addEventListener('click', () => act(b.dataset.act));
      b.addEventListener('mouseenter', () => { focusIndex = i; items.forEach((x, j) => x.classList.toggle('focus', j === i)); });
    });
    pause.addEventListener('click', (e) => { if (e.target === pause) setPaused(false); });
    root.addEventListener('mousemove', wake);
    $('#slots-back').addEventListener('click', () => { sfx.play('back'); showMain(); });
    $('#player-back').addEventListener('click', () => close());
    $('#player-menu').addEventListener('click', () => setPaused(true));
    $('#player-save').addEventListener('click', () => setPaused(true, 'save'));
    $('#player-load').addEventListener('click', () => setPaused(true, 'load'));
    $('#player-fs').addEventListener('click', () => api.toggleFullscreen());

    window.addEventListener('message', (ev) => {
      if (ev.origin !== location.origin || ev.data?.source !== 'player' || !frame || ev.source !== frame.contentWindow) return;
      const msg = ev.data;
      if (msg.type === 'started') onStarted();
      else if (msg.type === 'sram' && game && sramReady) api.writeData('saves', game.id, msg.data);
      else if (msg.type === 'key') onKey({ key: msg.key }, msg.down !== false);
      else if (msg.type === 'error' && !started) fail('No se pudo abrir el juego: ' + msg.message);
    });

    return { open, close, isOpen, onKey, onPad, act };
  })();

  // ---------- Eventos de la biblioteca ----------
  let searchTimer;
  els.search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.query = els.search.value.trim(); state.selected = 0; render(); }, 90);
  });

  $$('.nav-item[data-view]').forEach((btn) => btn.addEventListener('click', () => { sfx.play('move'); setView(btn.dataset.view); }));

  $$('.chip').forEach((chip) => chip.addEventListener('click', () => {
    state.kind = chip.dataset.kind;
    $$('.chip').forEach((c) => c.setAttribute('aria-checked', String(c === chip)));
    sfx.play('move');
    state.selected = 0;
    render();
  }));
  els.regionSel.addEventListener('change', () => { state.region = els.regionSel.value; state.selected = 0; render(); });
  els.folderSel.addEventListener('change', () => { state.folder = els.folderSel.value; state.selected = 0; render(); });
  $('#filters-clear').addEventListener('click', () => { sfx.play('back'); clearFilters(); });

  $('#welcome-pick').addEventListener('click', pickFolder);
  $('#change-folder').addEventListener('click', pickFolder);
  $('#set-pick-folder').addEventListener('click', pickFolder);
  $('#rescan').addEventListener('click', () => loadGames());
  $('#get-covers').addEventListener('click', fetchCovers);
  $('#covers-go').addEventListener('click', fetchCovers);
  $('#covers-close').addEventListener('click', () => { store.set('coversDismissed', String(state.games.length)); els.coversBanner.hidden = true; });
  $('#hero-continue').addEventListener('click', () => continueHero());
  $('#hero-restart').addEventListener('click', () => continueHero(true));
  $('#banner-pick-emu').addEventListener('click', pickEmulator);
  $('#set-pick-emu').addEventListener('click', pickEmulator);
  $('#open-settings').addEventListener('click', openSettings);
  $('#close-settings').addEventListener('click', closeSettings);
  els.settings.addEventListener('click', (e) => { if (e.target === els.settings) closeSettings(); });

  $('#set-fullscreen').addEventListener('change', async (e) => applyConfig(await api.setConfig({ fullscreen: e.target.checked })));
  $('#set-hidemenu').addEventListener('change', async (e) => applyConfig(await api.setConfig({ hideMenu: e.target.checked })));
  $('#set-sounds').addEventListener('change', async (e) => { applyConfig(await api.setConfig({ sounds: e.target.checked })); sfx.play('select'); });
  $$('.seg-play').forEach((seg) => seg.addEventListener('click', async () => applyConfig(await api.setConfig({ playMode: seg.dataset.mode }))));
  $$('.seg-ui, .mode-btn').forEach((b) => b.addEventListener('click', () => setUiMode(b.dataset.ui)));
  $$('.theme-chip').forEach((chip) => chip.addEventListener('click', async () => { applyConfig(await api.setConfig({ theme: chip.dataset.theme })); sfx.play('select'); }));
  api.onFullscreen?.(() => requestAnimationFrame(() => highlight(false)));

  // ---------- Teclado ----------
  document.addEventListener('keydown', (e) => {
    if (player.isOpen()) { if (els.launching.hidden) player.onKey(e, true); return; }
    if (els.app.hidden || !els.launching.hidden) return;
    if (!els.settings.hidden) { if (e.key === 'Escape') closeSettings(); return; }

    const inSearch = document.activeElement === els.search;
    const inField = inSearch || document.activeElement?.tagName === 'SELECT';
    if ((e.key === '/' && !inSearch) || (e.ctrlKey && e.key.toLowerCase() === 'f')) {
      e.preventDefault();
      els.search.focus();
      els.search.select();
      return;
    }
    if (e.key === 'Escape') {
      if (els.search.value) { els.search.value = ''; state.query = ''; render(); sfx.play('back'); }
      els.search.blur();
      return;
    }
    if (!inField && e.key.toLowerCase() === 'c' && !e.ctrlKey) { continueHero(); return; }

    const n = state.visible.length;
    if (!n) return;
    const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns(), ArrowUp: -columns() };
    if (e.key in moves) {
      if (inSearch && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
      if (document.activeElement?.tagName === 'SELECT') return;
      e.preventDefault();
      if (inSearch) els.search.blur();
      moveSelection(moves[e.key]);
    } else if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') {
      e.preventDefault();
      const game = state.visible[state.selected];
      if (game) launch(game);
    } else if (!inField && e.key.toLowerCase() === 'f' && !e.ctrlKey) {
      const game = state.visible[state.selected];
      if (game) toggleFavorite(game, els.grid.children[state.selected]?.querySelector('.fav'));
    }
  });
  document.addEventListener('keyup', (e) => { if (player.isOpen()) player.onKey(e, false); });

  // ---------- Mando ----------
  pad.on((ev) => {
    if (ev.type === 'connected') { if (state.config?.uiMode !== 'mando') toast('🎮 Mando conectado. Pulsa cualquier botón para pasar al Modo Mando'); return; }
    if (ev.type === 'disconnected') return;
    if (player.isOpen()) { if (els.launching.hidden) player.onPad(ev); return; }
    if (ev.type === 'release' || !els.launching.hidden) return;
    const { name } = ev;

    if (!els.welcome.hidden) { if (name === 'A' && ev.type === 'press') pickFolder(); return; }
    if (!els.settings.hidden) {
      if (name === 'DOWN' || name === 'RIGHT') focusSettings(1);
      else if (name === 'UP' || name === 'LEFT') focusSettings(-1);
      else if (name === 'A' && ev.type === 'press') { document.activeElement?.click(); sfx.play('select'); }
      else if ((name === 'B' || name === 'START') && ev.type === 'press') closeSettings();
      return;
    }
    // Primer uso del mando en la biblioteca: pasamos a Modo Mando.
    if (state.config.uiMode !== 'mando' && ev.type === 'press') { setUiMode('mando'); return; }

    if (document.activeElement === els.search) els.search.blur();
    const cols = columns();
    switch (name) {
      case 'LEFT': return moveSelection(-1);
      case 'RIGHT': return moveSelection(1);
      case 'UP': return moveSelection(-cols);
      case 'DOWN': return moveSelection(cols);
    }
    if (ev.type !== 'press') return;
    const game = state.visible[state.selected];
    switch (name) {
      case 'A': if (game) launch(game); break;
      case 'X': continueHero(); break;
      case 'Y': if (game) toggleFavorite(game, els.grid.children[state.selected]?.querySelector('.fav')); break;
      case 'B':
        if (state.query || filtersActive()) { els.search.value = ''; state.query = ''; clearFilters(); sfx.play('back'); }
        else if (state.view !== 'all') setView('all');
        break;
      case 'LB': case 'RB': {
        const i = VIEWS.indexOf(state.view);
        setView(VIEWS[(i + (name === 'RB' ? 1 : -1) + VIEWS.length) % VIEWS.length]);
        sfx.play('move');
        break;
      }
      case 'START': openSettings(); break;
    }
  });

  // ---------- Fondo animado: estrellas/píxeles flotando ----------
  function startBackground() {
    const canvas = $('#bg');
    const ctx = canvas.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w, h, stars;
    const resize = () => {
      w = canvas.width = innerWidth * devicePixelRatio;
      h = canvas.height = innerHeight * devicePixelRatio;
      canvas.style.width = innerWidth + 'px';
      canvas.style.height = innerHeight + 'px';
      stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 9000) }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        s: (Math.random() < 0.15 ? 3 : Math.random() < 0.5 ? 2 : 1) * devicePixelRatio,
        v: (0.08 + Math.random() * 0.25) * devicePixelRatio,
        t: Math.random() * Math.PI * 2,
      }));
    };
    resize();
    addEventListener('resize', resize);
    const draw = () => {
      // Mientras juegas no hace falta animar el fondo.
      if (!player.isOpen()) {
        const rgb = getComputedStyle(document.documentElement).getPropertyValue('--star').trim() || '255,255,255';
        ctx.clearRect(0, 0, w, h);
        for (const st of stars) {
          if (!reduce) { st.y -= st.v; st.t += 0.02; if (st.y < -4) { st.y = h + 4; st.x = Math.random() * w; } }
          ctx.fillStyle = `rgba(${rgb}, ${0.25 + Math.sin(st.t) * 0.2})`;
          ctx.fillRect(Math.round(st.x), Math.round(st.y), st.s, st.s);
        }
      }
      if (!reduce && !document.hidden) requestAnimationFrame(draw);
    };
    draw();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !reduce) draw(); });
  }

  // ---------- Inicio ----------
  async function init() {
    startBackground();
    applyConfig(await api.getConfig());
    if (state.config.uiMode === 'mando') api.toggleFullscreen(true);
    if (!state.config.romFolder) {
      els.welcome.hidden = false;
      return;
    }
    showApp();
    await loadGames({ quiet: true });
  }

  init();

  // Solo para pruebas automáticas (LAUNCHER_AUTOPLAY): abre el juego cuyo nombre contiene el texto dado.
  api.onDebugAutoplay?.((text) => {
    const g = state.games.find((x) => normalize(x.file).includes(normalize(text.replace(/[*!]/g, ''))));
    if (!g) return console.log('autoplay: no encontrado', text);
    launch(g);
    if (text.endsWith('!')) return setTimeout(() => player.close(), 12000); // sale y autoguarda
    setTimeout(() => player.onKey({ key: 'Escape' }, true), 9000); // muestra el menú de pausa
    if (text.endsWith('*')) setTimeout(() => player.act('save'), 11000); // abre las ranuras
    if (text.endsWith('**')) setTimeout(() => document.querySelector('.slot')?.click(), 14000); // guarda en la ranura 1
  });

  // ---------- Datos de ejemplo (solo previsualización en navegador) ----------
  function demoApi() {
    const names = [
      'Chrono Quest (USA)', 'Star Pilot 2 (Europe)', 'Pixel Kart Racing (USA)', 'Dragon Saga III (Japan)',
      'Mega Robo X (USA) [!]', 'Puzzle Bobble Pop (World)', 'Super Soccer Stars (Spain)', 'Ninja Legends [HACK]',
      'Space Harrier Zero (Europe)', 'Castle Knights (USA)', 'Ocean Odyssey (Japan)', 'Turbo Racer 64 (USA)',
    ];
    const map = { USA: 'USA', Europe: 'EUR', Japan: 'JPN', World: 'MUNDO', Spain: 'ESP' };
    const cfg = { romFolder: 'C:\\Juegos\\ROMs', emulatorPath: '', playMode: 'integrado', uiMode: 'pc', sounds: true, fullscreen: false, hideMenu: false, theme: 'galaxia', favorites: [], recents: [] };
    const games = names.map((n, i) => {
      const ext = i % 4 === 0 ? 'zip' : 'sfc';
      const region = (n.match(/\((\w+)\)/) || [])[1];
      return {
        path: `C:\\Juegos\\ROMs\\${i % 3 === 0 ? 'RPG\\' : ''}${n}.${ext}`, file: `${n}.${ext}`, title: n.replace(/\s*[([].*$/, ''),
        region: map[region] || '', hack: /HACK/.test(n), ext: ext.toUpperCase(), size: (1 + (i % 4)) * 1048576,
        folder: i % 3 === 0 ? 'RPG' : '', cover: '', id: String(i).padStart(16, '0'),
      };
    });
    cfg.recents = [games[0].path];
    return {
      getConfig: async () => cfg,
      setConfig: async (p) => Object.assign(cfg, p),
      pickRomFolder: async () => cfg,
      scanRoms: async () => ({ ok: true, games }),
      pickEmulator: async () => cfg,
      launchExternal: async (p) => { cfg.recents = [p, ...cfg.recents.filter((x) => x !== p)]; return { ok: true, recents: cfg.recents }; },
      markPlayed: async (p) => (cfg.recents = [p, ...cfg.recents.filter((x) => x !== p)]),
      readData: async () => null,
      writeData: async () => true,
      classicSram: async () => null,
      listSlots: async () => ['auto', '1', '2', '3', '4'].map((slot) => ({ slot, exists: slot === 'auto', time: Date.now() - 600000 })),
      toggleFullscreen: async () => false,
    };
  }
})();

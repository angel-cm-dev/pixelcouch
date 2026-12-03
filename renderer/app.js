// PixelCouch UI: library, search, filters, box art, "Continue playing",
// embedded player with save slots, fast-forward/rewind, PC/Controller modes and sounds.
(() => {
  'use strict';

  // Outside Electron (design preview / screenshots) we use demo data.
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
  const t = (k, v) => window.i18n.t(k, v);
  const PLAY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>';
  const STAR_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';

  // ---------- Utilities ----------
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
    if (s < 60) return t('time.now');
    const m = Math.round(s / 60);
    if (m < 60) return t('time.min', { n: m });
    const h = Math.round(m / 60);
    if (h < 24) return t('time.hour', { n: h });
    const d = Math.round(h / 24);
    return d === 1 ? t('time.yesterday') : t('time.days', { n: d });
  }

  const fmtDate = (ms) => new Date(ms).toLocaleString(window.i18n.locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  // ROMs y portadas se sirven por el protocolo interno app://rom/ (solo dentro de la carpeta elegida).
  const romUrl = (p) => 'app://rom/' + encodeURIComponent(p);
  const coverSrc = (g) => (window.launcher ? romUrl(g.cover) : g.cover);

  function blobUrl(bytes) {
    if (!bytes || !bytes.length) return '';
    const type = bytes[0] === 0x3c ? 'image/svg+xml' : 'image/png'; // "<" = SVG (demo data)
    return URL.createObjectURL(new Blob([bytes], { type }));
  }

  function toast(message, type = '') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    els.toasts.appendChild(el);
    if (type === 'error') sfx.play('error');
    setTimeout(() => { el.classList.add('leave'); el.addEventListener('animationend', () => el.remove()); }, 3200);
  }

  const gameById = (id) => state.games.find((g) => g.id === id);

  // ---------- Data ----------
  async function loadGames({ quiet = false } = {}) {
    const res = await api.scanRoms();
    state.games = res.games || [];
    cards.clear();
    if (res.config) state.config = res.config; // the scan may have updated favorites and recents
    if (!quiet) toast(state.games.length ? t('toast.found', { n: state.games.length }) : t('toast.noneFound'));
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
    html.dataset.kids = config.kids?.on ? 'on' : 'off';
    sky?.refresh();
    tintSky();
    sfx.setEnabled(config.sounds !== false);
    const oldLang = window.i18n.lang;
    window.i18n.set(config.lang || 'auto');
    if (window.i18n.lang !== oldLang) cards.clear();
    $$('.seg-lang').forEach((s) => s.setAttribute('aria-checked', String(s.dataset.lang === (config.lang || 'auto'))));
    const folder = config.romFolder || '';
    els.folderName.textContent = folder ? folder.split(/[\\/]/).filter(Boolean).pop() : t('top.folderName');
    els.folderName.parentElement.title = folder || t('top.folder');
    $('#set-folder').textContent = folder || t('settings.notSet');
    $('#set-emu').textContent = config.emulatorPath || t('settings.notFound');
    $('#set-fullscreen').checked = !!config.fullscreen;
    $('#set-hidemenu').checked = !!config.hideMenu;
    $('#set-sounds').checked = config.sounds !== false;
    $('#set-frame').checked = config.frame !== false;
    const mode = config.playMode || 'integrado';
    $$('.seg-play').forEach((s) => s.setAttribute('aria-checked', String(s.dataset.mode === mode)));
    $$('.seg-ui, .mode-btn').forEach((s) => s.setAttribute('aria-checked', String(s.dataset.ui === (config.uiMode || 'pc'))));
    $('#row-hidemenu').hidden = mode !== 'externo';
    $('#row-emu').hidden = mode !== 'externo';
    els.emuWarning.hidden = !!config.emulatorPath || mode === 'integrado';
    $$('.theme-chip').forEach((chip) => chip.setAttribute('aria-checked', String(chip.dataset.theme === config.theme)));
    if (state.games.length) { fillFilterOptions(); render(); renderHero(); updateCoversBanner(); }
  }

  // ---------- Filters ----------
  function fillFilterOptions() {
    const regions = [...new Set(state.games.map((g) => g.region).filter(Boolean))].sort();
    const folders = [...new Set(state.games.map((g) => g.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, window.i18n.locale()));
    const fill = (sel, values, current) => {
      sel.replaceChildren(new Option(t('filters.any'), ''), ...values.map((v) => new Option(v, v)));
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

  // ---------- Library rendering ----------
  function currentList() {
    const favs = new Set(state.config.favorites);
    let list = state.games;
    if (state.view === 'all' && favs.size) list = [...list.filter((g) => favs.has(g.id)), ...list.filter((g) => !favs.has(g.id))]; // favorites come first
    if (state.view.startsWith('col:')) { const ids = new Set(window.extras.collection(state.view.slice(4))); list = list.filter((g) => ids.has(g.id)); }
    if (state.view === 'fav') list = list.filter((g) => favs.has(g.id));
    if (state.view === 'recent') list = state.config.recents.map(gameById).filter(Boolean);
    list = list.filter(window.extras.kidsAllows);
    if (state.kind === 'hack') list = list.filter((g) => g.hack);
    if (state.kind === 'orig') list = list.filter((g) => !g.hack);
    if (state.region) list = list.filter((g) => g.region === state.region);
    if (state.folder) list = list.filter((g) => g.folder === state.folder || g.folder.startsWith(state.folder + '\\') || g.folder.startsWith(state.folder + '/'));
    if (state.query) {
      const terms = normalize(state.query).split(/\s+/).filter(Boolean);
      list = list.filter((g) => {
        const hay = normalize(`${g.title} ${g.file} ${g.region} ${g.folder} ${g.hack ? 'hack' : ''}`);
        return terms.every((term) => hay.includes(term));
      });
    }
    return list;
  }

  function updateCounts() {
    const seen = state.games.filter(window.extras.kidsAllows);
    const ids = new Set(seen.map((g) => g.id));
    $('#count-all').textContent = seen.length;
    $('#count-fav').textContent = state.config.favorites.filter((id) => ids.has(id)).length;
    $('#count-recent').textContent = state.config.recents.filter((id) => ids.has(id)).length;
  }

  function render() {
    const list = currentList();
    state.visible = list;
    state.selected = list.length ? Math.min(Math.max(state.selected, 0), list.length - 1) : -1;
    updateCounts();
    $('#filters-clear').hidden = !filtersActive();

    els.viewTitle.textContent = state.view.startsWith('col:') ? state.view.slice(4) : t(`view.${state.view}`);
    els.viewSub.textContent = state.query
      ? t(list.length === 1 ? 'count.result' : 'count.results', { n: list.length, q: state.query })
      : (list.length === 1 ? t('count.game') : t('count.games', { n: list.length }));

    const favs = new Set(state.config.favorites);
    const frag = document.createDocumentFragment();
    list.forEach((g, i) => frag.appendChild(getCard(g, i, favs.has(g.id))));
    els.grid.replaceChildren(frag);
    highlight(false);

    const isEmpty = list.length === 0;
    els.grid.hidden = isEmpty;
    els.empty.hidden = !isEmpty;
    if (isEmpty) renderEmpty();
    renderHeroVisibility();
  }

  // Cards are built once and reused, so searching and filtering stay instant with big libraries.
  const cards = new Map(); // path -> card
  function getCard(g, i, isFav) {
    let card = cards.get(g.path);
    if (!card) { card = makeCard(g, i, isFav); cards.set(g.path, card); }
    card.dataset.index = i;
    card.style.setProperty('--i', Math.min(i, 30));
    card.querySelector('.fav').classList.toggle('on', isFav);
    return card;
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
    fav.title = t('card.fav');
    fav.setAttribute('aria-label', t('card.favAria', { t: g.title }));
    fav.innerHTML = STAR_ICON;
    fav.addEventListener('click', (e) => { e.stopPropagation(); toggleFavorite(g, fav); });

    const play = document.createElement('button');
    play.className = 'play';
    play.title = t('card.play');
    play.setAttribute('aria-label', t('card.playAria', { t: g.title }));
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
      const tag = document.createElement('span');
      tag.className = `tag ${cls}`;
      tag.textContent = text;
      tags.appendChild(tag);
    }
    meta.append(title, tags);
    card.append(cover, meta);
    card.addEventListener('click', () => {
      const at = Number(card.dataset.index);
      if (state.selected !== at) sfx.play('move');
      select(at);
    });
    card.addEventListener('dblclick', () => launch(g));
    card.addEventListener('contextmenu', (e) => { e.preventDefault(); select(Number(card.dataset.index)); window.extras.game(g); });
    return card;
  }

  function renderEmpty() {
    els.emptyAction.hidden = true;
    if (state.query || filtersActive()) {
      els.emptyTitle.textContent = t('empty.noMatch');
      els.emptyText.textContent = t('empty.noMatchText');
      els.emptyAction.textContent = t('empty.clearAll');
      els.emptyAction.onclick = () => { els.search.value = ''; state.query = ''; clearFilters(); };
      els.emptyAction.hidden = false;
    } else if (state.view === 'fav') {
      els.emptyTitle.textContent = t('empty.noFav');
      els.emptyText.textContent = t('empty.noFavText');
    } else if (state.view === 'recent') {
      els.emptyTitle.textContent = t('empty.noRecent');
      els.emptyText.textContent = t('empty.noRecentText');
    } else {
      els.emptyTitle.textContent = t('empty.noGames');
      els.emptyText.textContent = t('empty.noGamesText');
      els.emptyAction.textContent = t('empty.otherFolder');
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
    tintSky();
    showLeftAt(card, state.visible[state.selected]);
    if (!scroll) return;
    // On the first row scroll to the top so "Continue playing" is visible.
    if (state.selected < columns()) els.scroller.scrollTo({ top: 0, behavior: 'smooth' });
    else card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // After a moment on a game: the picture of where it was left.
  let leftTimer;
  function showLeftAt(card, g) {
    clearTimeout(leftTimer);
    els.grid.querySelectorAll('img.left-at').forEach((i) => { if (!card.contains(i)) { URL.revokeObjectURL(i.src); i.remove(); } });
    if (!g || !window.launcher) return;
    leftTimer = setTimeout(async () => {
      if (card.querySelector('.left-at')) return;
      const bytes = await api.readData('shots', `${g.id}-auto`);
      if (!bytes || !card.classList.contains('selected')) return;
      const img = document.createElement('img');
      img.className = 'left-at';
      img.alt = '';
      img.src = blobUrl(bytes);
      card.querySelector('.cover').append(img);
    }, 700);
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
    $('#open-collections').classList.toggle('active', view.startsWith('col:'));
    render();
    els.scroller.scrollTop = 0;
  }

  // ---------- Continue playing ----------
  let heroGame = null;
  let heroUrl = '';

  async function renderHero() {
    const last = (state.config.recents || []).map(gameById).find((g) => g && window.extras.kidsAllows(g));
    heroGame = last || null;
    if (!heroGame) { els.hero.hidden = true; return; }
    const g = heroGame;
    $('#hero-title').textContent = g.title;
    const slots = await api.listSlots(g.id);
    const auto = slots.find((s) => s.slot === 'auto');
    $('#hero-meta').textContent = auto?.exists ? t('hero.leftAt', { when: timeAgo(auto.time) }) : t('hero.recent');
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

  // ---------- Box art ----------
  function updateCoversBanner() {
    const missing = state.games.filter((g) => !g.cover).length;
    const dismissed = store.get('coversDismissed') === String(state.games.length);
    els.coversBanner.hidden = !window.launcher || missing < Math.max(3, state.games.length * 0.25) || dismissed || coversBusy;
    if (!coversBusy) $('#covers-text').textContent = t('covers.ask', { n: missing });
  }

  let coversBusy = false;
  async function fetchCovers() {
    if (coversBusy || !api.fetchCovers) return;
    coversBusy = true;
    els.coversBanner.hidden = false;
    $('#covers-go').hidden = true;
    $('#covers-progress').hidden = false;
    $('#covers-text').textContent = t('covers.searching');
    sfx.play('select');
    const res = await api.fetchCovers();
    coversBusy = false;
    $('#covers-go').hidden = false;
    $('#covers-progress').hidden = true;
    if (!res.ok) {
      toast(res.reason === 'network' ? t('covers.network') : t('covers.busy'), 'error');
      updateCoversBanner();
      return;
    }
    store.set('coversDismissed', String(state.games.length));
    els.coversBanner.hidden = true;
    toast(res.total ? t('covers.done', { found: res.found, missing: res.missing }) : t('covers.none'));
    await loadGames({ quiet: true });
  }

  api.onCoversProgress?.((p) => {
    const bar = $('#covers-progress i');
    if (p.phase === 'index') $('#covers-text').textContent = t('covers.index');
    else {
      $('#covers-text').textContent = t('covers.progress', p);
      bar.style.width = `${Math.round((p.done / p.total) * 100)}%`;
    }
  });

  // ---------- Actions ----------
  async function toggleFavorite(game, button) {
    const favs = new Set(state.config.favorites);
    const on = !favs.has(game.id);
    on ? favs.add(game.id) : favs.delete(game.id);
    state.config = await api.setConfig({ favorites: [...favs] });
    sfx.play(on ? 'fav' : 'unfav');
    if (button) {
      button.classList.toggle('on', on);
      button.classList.remove('pop');
      void button.offsetWidth;
      button.classList.add('pop');
    }
    toast(t(on ? 'toast.favOn' : 'toast.favOff', { t: game.title }));
    if (state.view === 'fav') render(); else updateCounts();
  }

  function showLaunching(title) {
    els.launchTitle.className = '';
    $('.launch-label').textContent = t('launch.label');
    els.launchTitle.textContent = title;
    els.launching.querySelector('.couch').replaceChildren(els.launching.querySelector('.couch svg').cloneNode(true)); // plays the animation again
    els.launching.classList.remove('out');
    els.launching.hidden = false;
  }

  function hideLaunching() {
    if (els.launching.hidden) return;
    els.launching.classList.add('out');
    setTimeout(() => { if (els.launching.classList.contains('out')) els.launching.hidden = true; }, 640);
  }

  function launch(game, opts = {}) {
    if (!window.extras.kidsAllows(game)) return undefined;
    if (window.extras.kidsOver()) { toast(t('kids.over'), 'error'); return undefined; }
    sfx.play('launch');
    // The web core cannot read .jma: always open it in classic Snes9x.
    const external = state.config.playMode === 'externo' || game.ext === 'JMA';
    return external ? launchExternal(game) : player.open(game, opts);
  }

  async function launchExternal(game) {
    if (!state.config.emulatorPath) {
      toast(t('toast.needEmu'), 'error');
      return pickEmulator();
    }
    showLaunching(game.title);
    const started = Date.now();
    const res = await api.launchExternal(game.path);
    await sleep(Math.max(0, 1400 - (Date.now() - started)));
    hideLaunching();
    if (!res.ok) {
      const msg = {
        'no-emulator': t('toast.errNoEmu'),
        'no-rom': t('toast.errNoRom'),
        spawn: t('toast.errSpawn', { m: res.message || '' }),
      }[res.reason] || t('toast.errGeneric');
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
    toast(t('toast.emuReady'));
  }

  function showApp() {
    els.welcome.hidden = true;
    els.app.hidden = false;
  }

  async function setUiMode(mode, { silent = false } = {}) {
    if (state.config.uiMode === mode) return;
    applyConfig(await api.setConfig({ uiMode: mode }));
    api.toggleFullscreen(mode === 'mando');
    if (!silent) toast(t(mode === 'mando' ? 'toast.modePad' : 'toast.modePc'));
    sfx.play('select');
    requestAnimationFrame(() => highlight(true));
  }

  function openSettings() {
    if (window.extras.kidsOn()) { window.extras.grownUp(reallyOpenSettings); return; }
    reallyOpenSettings();
  }
  function reallyOpenSettings() {
    els.settings.hidden = false;
    sfx.play('open');
    settingsFocus = 0;
    focusSettings(0);
  }
  function closeSettings() {
    els.settings.hidden = true;
    sfx.play('close');
  }

  // Controller navigation in Settings: walks the controls in order.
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

  // ---------- Embedded player ----------
  const player = (() => {
    const root = $('#player');
    const stage = $('#player-stage');
    const pause = $('#pause');
    const mainView = $('#pause-main');
    const slotsView = $('#pause-slots');
    const videoView = $('#pause-video');
    const cheatsView = $('#pause-cheats');
    const items = [...pause.querySelectorAll('.pause-item')];
    let cheatList = [];
    let cheatsFor = ''; // id of the game cheatList belongs to
    let game = null;
    let opts = {};
    let frame = null;
    let started = false;
    let idleTimer = null;
    let focusIndex = 0;
    let lastShot = null; // screenshot taken right before pausing
    let slotMode = 'save';
    let slotButtons = [];
    let slotFocus = 0;
    let slotUrls = [];
    let speedMode = '';
    let kidsTimer = null;
    let sramReady = false; // ignore in-game saves until the real save has been loaded

    const emu = () => frame?.contentWindow?.EJS_emulator || null;
    const gm = () => emu()?.gameManager || null;
    const isOpen = () => !root.hidden;
    const isPaused = () => !pause.hidden;
    const inSlots = () => isPaused() && !slotsView.hidden;
    const subView = () => (!isPaused() ? null : !videoView.hidden ? videoView : !cheatsView.hidden ? cheatsView : null);
    const subControls = (view) => [...view.querySelectorAll('button, input:not([type=file])')].filter((el) => !el.closest('[hidden]'));
    const typing = () => document.activeElement?.tagName === 'INPUT' && document.activeElement.type !== 'checkbox';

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
      // Extension-less ROMs get a ".sfc" suffix so the core recognises them.
      const rom = romUrl(g.path) + (g.noExt ? `/${g.id}.sfc` : '');
      const q = new URLSearchParams({ rom, title: g.title, id: g.id, color: accentColor(), lang: window.i18n.lang });
      frame = document.createElement('iframe');
      frame.title = g.title;
      frame.allow = 'fullscreen; gamepad; autoplay';
      frame.src = 'player.html?' + q.toString();
      stage.replaceChildren(frame);
      root.hidden = false;
      sky?.run(false);
      window.music.here(window.music.state.inGame);
      document.title = `${g.title} · PixelCouch`;
      if (state.config.fullscreen || state.config.uiMode === 'mando') api.toggleFullscreen(true);
      setTimeout(() => {
        if (game === g && !started) fail(t('toast.slow'));
      }, 25000);
    }

    async function onStarted() {
      started = true;
      const e = emu();
      // The player placed the SRAM before boot (see getSram).
      // From now on in-game saves contain the real save data.
      setTimeout(() => { if (frame) sramReady = true; }, 1500);
      if (opts.resume) {
        const st = await api.readData('states', `${game.id}-auto`);
        if (st) { try { e.gameManager.loadState(st); } catch {} }
      }
      applyProfile();
      applyControls();
      await loadCheats();
      if (!frame) return;
      placeSides();
      clearInterval(kidsTimer);
      kidsTimer = setInterval(async () => {
        if (isPaused() || !isOpen()) return;
        const left = await window.extras.kidsMinute();
        if (left === 'over') { toast(t('kids.over'), 'error'); close(); } else if (left === 'five') toast(t('kids.five'));
      }, 60000);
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

    // Game screenshot for thumbnails. The core must be running; if it is slow we go on without one.
    async function grabShot() {
      const g = gm();
      if (!g) return null;
      try {
        return await Promise.race([g.screenshot(), sleep(700).then(() => null)]);
      } catch { return null; }
    }

    // ---- Animated sides ----
    function placeSides() {
      const el = $('#sides');
      let aspect = 4 / 3;
      try { aspect = gm().getVideoDimensions('aspect') || aspect; } catch {}
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const pic = h * aspect;
      const show = !!started && !!sides && state.config.frame !== false && w - pic > 16;
      el.hidden = !show;
      sides?.run(show);
      if (!show) return;
      // Half a pixel inside the picture, so no dark line is left between them.
      sides.edges((w - pic) / 2 / w + 0.5 / w, (w + pic) / 2 / w - 0.5 / w);
      sides.tint(hueRgb(hashHue(game.title), 0.7, 0.8));
    }
    new ResizeObserver(() => { if (isOpen() && started) placeSides(); }).observe(stage);
    function applyControls() { try { frame?.contentWindow?.pixelInput?.set(window.extras.gameControls(game.id)); } catch {} }
    function loadBytes(data) {
      try { gm().loadState(data); sfx.play('select'); toast(t('toast.autoLoaded')); } catch { toast(t('toast.loadFail'), 'error'); }
      setPaused(false);
    }

    async function autoSave() {
      const g = gm();
      if (!g || !started) return;
      try {
        const shot = isPaused() ? lastShot : await grabShot();
        await api.writeData('states', `${game.id}-auto`, g.getState());
        if (shot) await api.writeData('shots', `${game.id}-auto`, shot);
      } catch (err) { console.warn('Autosave failed', err); }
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
      clearInterval(kidsTimer);
      window.extras.close();
      sides?.run(false);
      $('#sides').hidden = true;
      sky?.run(true);
      window.music.here(true);
      started = false;
      sfx.play('close');
      pause.hidden = true;
      stage.replaceChildren(); // fully destroys the emulator
      frame = null;
      game = null;
      root.hidden = true;
      root.classList.remove('idle');
      document.title = 'PixelCouch';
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
          try { frame.contentWindow.pixelInput.release(); } catch {}
          lastShot = await grabShot();
          e.pause?.(true);
          sfx.play('open');
        }
        pause.hidden = false;
        root.classList.remove('idle');
        if (view === 'main') showMain(); else { showOnly(slotsView); showSlots(view); }
      } else {
        pause.hidden = true;
        sfx.play('close');
        e.play?.(true);
        focusGame();
        wake();
      }
    }

    function showOnly(view) {
      for (const v of [mainView, slotsView, videoView, cheatsView]) v.hidden = v !== view;
    }

    // ---- Picture profiles ----
    const PROFILES = ['mejora', 'antiguo', 'curva', 'suave', 'original'];
    const validProfile = (p) => (PROFILES.includes(p) ? p : '');
    const currentProfile = () => validProfile(state.config.videoByGame?.[game.id]) || validProfile(state.config.videoProfile) || 'mejora';
    const pixelVideo = () => frame?.contentWindow?.pixelVideo;

    function applyProfile() {
      try { pixelVideo()?.apply(currentProfile()); } catch (err) { console.warn('Picture profile failed', err); }
    }

    function showVideo() {
      showOnly(videoView);
      const now = currentProfile();
      $('#profiles').replaceChildren(...PROFILES.map((name) => {
        const btn = document.createElement('button');
        btn.className = 'profile';
        btn.dataset.profile = name;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', String(name === now));
        const art = document.createElement('i');
        art.setAttribute('aria-hidden', 'true');
        const label = document.createElement('b');
        label.textContent = t(`profile.${name}`);
        const text = document.createElement('small');
        text.textContent = t(`profile.${name}.d`);
        btn.append(art, label, text);
        btn.addEventListener('click', () => chooseProfile(name));
        return btn;
      }));
      $(`#profiles [data-profile="${now}"]`).focus();
    }

    async function chooseProfile(name) {
      sfx.play('select');
      state.config = await api.setConfig({ videoByGame: { ...state.config.videoByGame, [game.id]: name } });
      applyProfile();
      showVideo();
    }

    async function profileForAll() {
      const name = currentProfile();
      state.config = await api.setConfig({ videoProfile: name, videoByGame: {} });
      sfx.play('select');
      toast(t('video.allDone', { p: t(`profile.${name}`) }));
    }

    // ---- Cheats ----
    async function loadCheats() {
      const id = game.id;
      let list = [];
      try {
        const bytes = await api.readData('cheats', id);
        if (bytes) list = window.cheats.clean(JSON.parse(new TextDecoder().decode(bytes)));
      } catch (err) { console.warn('Cheats file could not be read', err); }
      if (game?.id !== id) return;
      cheatList = list;
      cheatsFor = id;
      applyCheats();
    }

    function applyCheats() {
      const g = gm();
      if (!g) return;
      g.resetCheat();
      cheatList.filter((c) => c.on).forEach((c, i) => g.setCheat(i, 1, c.code));
    }

    async function saveCheats() {
      if (cheatsFor !== game.id) return;
      applyCheats();
      const ok = await api.writeData('cheats', game.id, new TextEncoder().encode(JSON.stringify(cheatList)));
      if (!ok) toast(t('cheats.saveFail'), 'error');
    }

    function renderCheats() {
      const box = $('#cheat-list');
      if (!cheatList.length) {
        const p = document.createElement('p');
        p.className = 'view-note';
        p.textContent = t('cheats.none');
        box.replaceChildren(p);
        return;
      }
      box.replaceChildren(...cheatList.map((c, i) => {
        const row = document.createElement('div');
        row.className = 'cheat-row';
        const label = document.createElement('label');
        label.className = 'toggle';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = c.on;
        input.addEventListener('change', () => { c.on = input.checked; sfx.play('select'); saveCheats(); });
        const sw = document.createElement('span');
        sw.className = 'switch';
        sw.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.className = 'cheat-name';
        name.textContent = c.name;
        const code = document.createElement('code');
        code.textContent = c.code;
        label.append(input, sw, name, code);
        const del = document.createElement('button');
        del.className = 'btn btn-ghost btn-sm';
        del.textContent = '✕';
        del.title = t('cheats.delete', { t: c.name });
        del.setAttribute('aria-label', del.title);
        del.addEventListener('click', () => {
          cheatList.splice(i, 1);
          sfx.play('back');
          saveCheats();
          renderCheats();
          subControls(cheatsView)[0]?.focus();
        });
        row.append(label, del);
        return row;
      }));
    }

    function showCheats() {
      showOnly(cheatsView);
      $('#cheat-error').hidden = true;
      renderCheats();
      subControls(cheatsView)[0]?.focus();
    }

    function addCheat(e) {
      e.preventDefault();
      const code = window.cheats.normalizeCode($('#cheat-code').value);
      $('#cheat-error').hidden = !!code;
      if (!code) { sfx.play('error'); $('#cheat-code').focus(); return; }
      const known = cheatList.find((c) => c.code === code);
      if (known) known.on = true;
      else cheatList = window.cheats.clean([...cheatList, { name: $('#cheat-name').value, code, on: true }]);
      $('#cheat-form').reset();
      sfx.play('save');
      saveCheats();
      renderCheats();
      $('#cheat-name').focus();
    }

    async function importCheats(e) {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const before = cheatList.length;
      const text = file.size < 2 * 1024 * 1024 ? await file.text() : '';
      if (!game) return;
      cheatList = window.cheats.clean([...cheatList, ...window.cheats.parseFile(text)]);
      const n = cheatList.length - before;
      toast(n ? t('cheats.imported', { n }) : t('cheats.importNone'), n ? '' : 'error');
      if (n) saveCheats();
      renderCheats();
    }

    // Keyboard and controller movement inside Picture and Cheats.
    function moveSub(delta) {
      const list = subControls(subView());
      if (!list.length) return;
      const at = list.indexOf(document.activeElement);
      const el = list[(at + delta + list.length) % list.length];
      el.focus();
      (el.type === 'checkbox' ? el.closest('label') : el).scrollIntoView({ block: 'nearest' });
      sfx.play('move');
    }

    function showMain() {
      showOnly(mainView);
      const on = cheatList.filter((c) => c.on).length;
      $('#pause-video-now').textContent = t(`profile.${currentProfile()}`);
      $('#pause-cheats-now').textContent = on ? t('pause.cheatsOn', { n: on }) : '';
      focusIndex = Math.max(0, focusIndex);
      moveFocus(0);
    }

    function moveFocus(delta) {
      focusIndex = (focusIndex + delta + items.length) % items.length;
      items.forEach((b, i) => b.classList.toggle('focus', i === focusIndex));
      items[focusIndex].focus();
      if (delta) sfx.play('move');
    }

    // ---- Save slots ----
    async function showSlots(mode) {
      slotMode = mode;
      showOnly(slotsView);
      $('#slots-trash').hidden = mode === 'save';
      $('#slots-label').textContent = t(mode === 'save' ? 'slots.save' : 'slots.load');
      $('#slots-title').textContent = t(mode === 'save' ? 'slots.saveTitle' : 'slots.loadTitle');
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
        name.textContent = s.slot === 'auto' ? t('slots.auto') : t('slots.slot', { n: s.slot });
        const when = document.createElement('small');
        when.textContent = s.exists ? fmtDate(s.time) : t('slots.empty');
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
        toast(ok ? t('toast.saved', { n: slot }) : t('toast.saveFail'), ok ? '' : 'error');
      } catch { toast(t('toast.saveNow'), 'error'); }
    }

    async function loadFromSlot(slot) {
      const g = gm();
      if (!g || !started) return;
      const data = await api.readData('states', `${game.id}-${slot}`);
      if (!data) return toast(t('toast.slotEmpty'), 'error');
      try {
        g.loadState(data);
        sfx.play('select');
        toast(slot === 'auto' ? t('toast.autoLoaded') : t('toast.slotLoaded', { n: slot }));
      } catch { toast(t('toast.loadFail'), 'error'); }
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
        case 'restart': gm()?.restart(); toast(t('toast.restarted')); return setPaused(false);
        case 'video': return showVideo();
        case 'buttons': return window.extras.controlsPage(game);
        case 'cheats': return showCheats();
        case 'controls': return openControls();
        case 'exit': return close();
      }
    }

    // ---- Fast-forward / rewind ----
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
      try { pixelVideo()?.hold(!!mode); } catch {}
      const pill = $('#speed');
      pill.hidden = !mode;
      if (mode) {
        $('#speed-icon').textContent = mode === 'ff' ? '⏩' : '⏪';
        $('#speed-text').textContent = t(mode === 'ff' ? 'speed.ff' : 'speed.rw');
        pill.className = `speed ${mode}`;
      }
    }

    // The top bar hides itself while you play.
    function wake() {
      root.classList.remove('idle');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { if (isOpen() && !isPaused()) root.classList.add('idle'); }, 2500);
    }

    async function quickSave() {
      if (!started || isPaused()) return;
      await saveToSlot('1', await grabShot());
    }

    // Keyboard (from this document or forwarded by the game frame).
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
        if (inSlots() || subView()) { sfx.play('back'); showMain(); } else setPaused(!isPaused());
        return;
      }
      if (key === 'F11') { e.preventDefault?.(); api.toggleFullscreen(); return; }
      if (key === 'F5') { e.preventDefault?.(); quickSave(); return; }
      if (key === 'F8') { e.preventDefault?.(); if (!isPaused()) loadFromSlot('1'); return; }
      if (!isPaused()) return;
      if (typing() && (key === 'ArrowLeft' || key === 'ArrowRight')) return; // move inside the text
      const delta = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[key];
      if (delta === undefined) return;
      e.preventDefault?.();
      if (inSlots()) moveSlot(delta); else if (subView()) moveSub(delta); else moveFocus(delta);
    }

    // Controller.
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
      if (subView()) {
        if (name === 'LEFT' || name === 'UP') moveSub(-1);
        else if (name === 'RIGHT' || name === 'DOWN') moveSub(1);
        else if (name === 'A' && type === 'press') document.activeElement?.click();
        else if (name === 'B' && type === 'press') { sfx.play('back'); showMain(); }
        return;
      }
      if (name === 'UP') moveFocus(-1);
      else if (name === 'DOWN') moveFocus(1);
      else if (name === 'A' && type === 'press') items[focusIndex].click();
      else if ((name === 'B' || name === 'START' || name === 'HOME') && type === 'press') setPaused(false);
    }

    // The player iframe asks for the save right before the game boots:
    // ours first; otherwise the one from classic Snes9x.
    window.launcherBridge = {
      async getSram() {
        if (!game) return null;
        const own = await api.readData('saves', game.id);
        if (own) return own;
        const classic = await api.classicSram(game.path);
        if (classic) toast(t('toast.imported'));
        return classic;
      },
    };

    items.forEach((b, i) => {
      b.addEventListener('click', () => act(b.dataset.act));
      b.addEventListener('mouseenter', () => { focusIndex = i; items.forEach((x, j) => x.classList.toggle('focus', j === i)); });
    });
    pause.addEventListener('click', (e) => { if (e.target === pause) setPaused(false); });
    root.addEventListener('mousemove', wake);
    $('#slots-trash').addEventListener('click', () => { sfx.play('select'); window.extras.trash(game, loadBytes); });
    $('#slots-back').addEventListener('click', () => { sfx.play('back'); showMain(); });
    $$('.sub-back').forEach((b) => b.addEventListener('click', () => { sfx.play('back'); showMain(); }));
    $('#video-all').addEventListener('click', profileForAll);
    $('#cheat-form').addEventListener('submit', addCheat);
    $('#cheat-import').addEventListener('click', () => $('#cheat-file').click());
    $('#cheat-file').addEventListener('change', importCheats);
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
      else if (msg.type === 'video' && msg.level > 0) toast(t('video.lighter'));
      else if (msg.type === 'error' && !started) fail(t('toast.openFail', { m: msg.message }));
    });

    return { open, close, isOpen, onKey, onPad, act, applyControls, placeSides, focusPause: () => { if (isPaused() && !mainView.hidden) moveFocus(0); } };
  })();

  // ---------- Library events ----------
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
  $$('.seg-lang').forEach((b) => b.addEventListener('click', async () => { applyConfig(await api.setConfig({ lang: b.dataset.lang })); sfx.play('select'); }));
  $$('.theme-chip').forEach((chip) => chip.addEventListener('click', async () => { applyConfig(await api.setConfig({ theme: chip.dataset.theme })); sfx.play('select'); }));
  api.onFullscreen?.(() => requestAnimationFrame(() => highlight(false)));

  // ---------- Panel pages ----------
  window.extras.init({
    api, state, sfx, toast, launch, render,
    setConfig: async (patch) => { state.config = await api.setConfig(patch); return state.config; },
    toggleFavorite: (g) => { const i = state.visible.indexOf(g); toggleFavorite(g, els.grid.children[i]?.querySelector('.fav')); },
    openCollection: (n) => setView(`col:${n}`),
    collectionRemoved: (n) => { if (state.view === `col:${n}`) setView('all'); },
    applyControls: () => player.applyControls(),
    kidsChanged: () => { applyConfig(state.config); setView('all'); renderHero(); },
    closed: () => { if (player.isOpen()) player.focusPause(); else highlight(false); },
  });
  $('#open-music').addEventListener('click', () => { sfx.play('select'); window.extras.music(); });
  $('#open-collections').addEventListener('click', () => window.extras.collections());
  for (const [id, run] of [['#set-music', () => window.extras.music()], ['#set-kids', () => window.extras.kidsPage()], ['#set-backup', () => window.extras.backup()]]) {
    $(id).addEventListener('click', () => { closeSettings(); run(); });
  }
  $('#set-frame').addEventListener('change', async (e) => applyConfig(await api.setConfig({ frame: e.target.checked })));

  // ---------- Keyboard ----------
  document.addEventListener('keydown', (e) => {
    if (window.extras.onKey(e)) return;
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
  document.addEventListener('keyup', (e) => { if (player.isOpen() && !window.extras.isOpen()) player.onKey(e, false); });

  // ---------- Controller ----------
  pad.on((ev) => {
    if (ev.type === 'connected') { if (state.config?.uiMode !== 'mando') toast(t('toast.padConnected')); return; }
    if (ev.type === 'disconnected') return;
    if (window.extras.onPad(ev)) return;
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
    // First controller input in the library switches to Controller mode.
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
        setView(VIEWS[(Math.max(0, i) + (name === 'RB' ? 1 : -1) + VIEWS.length) % VIEWS.length]);
        sfx.play('move');
        break;
      }
      case 'START': openSettings(); break;
      case 'SELECT': if (game) window.extras.game(game); break;
    }
  });

  // ---------- Living background ----------
  let sky = null;
  let sides = null;
  const hueRgb = (h, sat = 0.72, val = 0.62) => {
    const f = (n) => { const k = (n + h / 60) % 6; return val - val * sat * Math.max(0, Math.min(k, 4 - k, 1)); };
    return [f(5), f(3), f(1)];
  };
  function gameTint(g) {
    const theme = document.documentElement.dataset.theme;
    if (!g) return null;
    if (theme === 'portatil') return [0.19, 0.38, 0.19];
    if (theme === 'medianoche') return hueRgb(hashHue(g.title), 0.7, 0.27);
    return theme === 'consola' ? hueRgb(hashHue(g.title), 0.45, 0.9) : hueRgb(hashHue(g.title));
  }
  const tintSky = () => sky?.tint(gameTint(state.visible[state.selected]));
  function startBackground() {
    sky = window.makeSky($('#bg'), 'sky');
    sides = window.makeSky($('#sides'), 'sides');
    sky?.run(true);
  }

  // ---------- Startup ----------
  async function init() {
    startBackground();
    const config = await api.getConfig();
    window.music.init(config.music, (m) => api.setConfig({ music: m }).then((c) => { if (c) state.config = c; }));
    applyConfig(config);
    // Welcome screen (not in the demo used for screenshots).
    const seen = performance.now();
    if (window.launcher && config.romFolder) {
      els.launchTitle.className = 'word';
      els.launchTitle.innerHTML = 'Pixel<b>Couch</b>';
      $('.launch-label').textContent = t('splash.text');
      els.launching.classList.remove('out');
      els.launching.hidden = false;
      sfx.play('start');
    }
    const endSplash = async () => {
      if (els.launching.hidden) return;
      await sleep(Math.max(0, 1900 - (performance.now() - seen)));
      hideLaunching();
      setTimeout(() => { $('.launch-label').textContent = t('launch.label'); els.launchTitle.className = ''; }, 700);
      window.music.here(true);
    };
    if (state.config.uiMode === 'mando') api.toggleFullscreen(true);
    if (!state.config.romFolder) {
      els.welcome.hidden = false;
      return;
    }
    showApp();
    try { await loadGames({ quiet: true }); } finally { await endSplash(); }
    if (!window.launcher) window.music.here(false);
  }

  init();

  // Demo mode only: lets build/screenshots.js stage the player and pause screens.
  if (!window.launcher) window.__pixelcouchDemo = { art: demoArt, t };

  // Automated testing only (PIXELCOUCH_AUTOPLAY): opens the first game whose file name contains the text.
  api.onDebugAutoplay?.((text) => {
    const g = state.games.find((x) => normalize(x.file).includes(normalize(text.replace(/[*!]/g, ''))));
    if (!g) return console.log('autoplay: not found', text);
    launch(g);
    if (text.endsWith('!')) return setTimeout(() => player.close(), 12000); // exit and autosave
    setTimeout(() => player.onKey({ key: 'Escape' }, true), 9000); // show the pause menu
    if (text.endsWith('*')) setTimeout(() => player.act('save'), 11000); // open the save slots
    if (text.endsWith('**')) setTimeout(() => document.querySelector('.slot')?.click(), 14000); // save to slot 1
  });

  // ---------- Demo data (browser preview and screenshots) ----------
  // Fictional games with generated art, so screenshots never contain copyrighted material.
  function demoApi() {
    const names = [
      'Chrono Quest (USA)', 'Star Pilot 2 (Europe)', 'Pixel Kart Racing (USA)', 'Dragon Saga III (Japan)',
      'Mega Robo X (USA) [!]', 'Bubble Pop Party (World)', 'Super Soccer Stars (Spain)', 'Ninja Legends - Turbo [HACK]',
      'Nebula Raiders (Europe)', 'Castle Knights (USA)', 'Ocean Odyssey (Japan)', 'Turbo Racer 64 (USA)',
      'Moonlight Tactics (USA)', 'Crystal Caverns (Europe)', 'Neon Brawlers (USA)', 'Sky Pirates (Japan)',
      'Jungle Rumble (USA)', 'Frost Fortress (Europe)', 'Retro Rally DX [HACK]', 'Wizard Tower (USA)',
    ];
    const regions = { USA: 'USA', Europe: 'EUR', Japan: 'JPN', World: 'WORLD', Spain: 'ESP' };
    const cfg = { romFolder: 'D:\\Games\\SNES', emulatorPath: '', playMode: 'integrado', uiMode: 'pc', lang: 'auto', sounds: true, fullscreen: false, hideMenu: false, theme: 'galaxia', favorites: [], recents: [], videoProfile: 'mejora', videoByGame: {} };
    const params = new URLSearchParams(location.search);
    if (params.get('theme')) cfg.theme = params.get('theme');
    if (params.get('ui')) cfg.uiMode = params.get('ui');
    if (params.get('lang')) cfg.lang = params.get('lang');
    const games = names.map((n, i) => {
      const ext = i % 4 === 0 ? 'zip' : 'sfc';
      const region = (n.match(/\((\w+)\)/) || [])[1];
      const title = n.replace(/\s*[([].*$/, '');
      return {
        path: `D:\\Games\\SNES\\${i % 3 === 0 ? 'RPG\\' : ''}${n}.${ext}`, file: `${n}.${ext}`, title,
        region: regions[region] || '', hack: /HACK/.test(n), ext: ext.toUpperCase(), size: (1 + (i % 4)) * 1048576,
        folder: i % 3 === 0 ? 'RPG' : '', cover: demoArt(title, hashHue(title), true), id: String(i).padStart(16, '0'),
      };
    });
    cfg.recents = [games[0].id, games[3].id];
    cfg.favorites = [games[0].id, games[4].id, games[10].id];
    const played = (p) => { const { id } = games.find((g) => g.path === p); return (cfg.recents = [id, ...cfg.recents.filter((x) => x !== id)]); };
    const enc = (s) => new TextEncoder().encode(s);
    return {
      getConfig: async () => cfg,
      setConfig: async (p) => Object.assign(cfg, p),
      pickRomFolder: async () => cfg,
      scanRoms: async () => ({ ok: true, games }),
      pickEmulator: async () => cfg,
      launchExternal: async (p) => ({ ok: true, recents: played(p) }),
      markPlayed: async (p) => played(p),
      readData: async (kind, key) => (kind === 'shots' ? enc(demoArt('', (parseInt(key.slice(-1), 10) || 3) * 47, false)) : null),
      writeData: async () => true,
      classicSram: async () => null,
      listSlots: async () => ['auto', '1', '2', '3', '4'].map((slot, i) => ({ slot, exists: i < 3, time: Date.now() - (i + 1) * 3_600_000 })),
      toggleFullscreen: async () => false,
      trashList: async () => [],
      trashRead: async () => null,
      kidsCheck: async () => true,
      kidsSetPin: async () => true,
    };
  }

  // Procedural pixel-art scene (SVG). With a title it becomes a box-art style cover.
  function demoArt(title, hue, asCover) {
    const w = asCover ? 160 : 256;
    const h = asCover ? 120 : 224;
    let seed = hue * 9301 + title.length * 49297;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const sky1 = `hsl(${hue} 70% 30%)`;
    const sky2 = `hsl(${(hue + 40) % 360} 80% 60%)`;
    const stars = Array.from({ length: 18 }, () => `<rect x="${Math.round(rnd() * w)}" y="${Math.round(rnd() * h * 0.5)}" width="2" height="2" fill="#fff" opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"/>`).join('');
    const ridge = (base, amp, step, color) => {
      let d = `M0 ${h}`;
      for (let x = 0; x <= w; x += step) d += ` L${x} ${Math.round(base - rnd() * amp)}`;
      return `<path d="${d} L${w} ${h} Z" fill="${color}"/>`;
    };
    const sunX = Math.round(w * (0.25 + rnd() * 0.5));
    const label = title
      ? `<rect x="0" y="${h - 30}" width="${w}" height="30" fill="rgba(0,0,0,.55)"/><text x="${w / 2}" y="${h - 11}" font-family="Consolas,monospace" font-weight="700" font-size="${Math.min(15, 220 / title.length)}" fill="#fff" text-anchor="middle">${title.toUpperCase().replace(/&/g, '&amp;')}</text>`
      : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">`
      + `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky1}"/><stop offset="1" stop-color="${sky2}"/></linearGradient></defs>`
      + `<rect width="${w}" height="${h}" fill="url(#s)"/>${stars}`
      + `<circle cx="${sunX}" cy="${Math.round(h * 0.42)}" r="${Math.round(h * 0.13)}" fill="hsl(${(hue + 180) % 360} 90% 75%)"/>`
      + ridge(h * 0.62, h * 0.18, 16, `hsl(${(hue + 260) % 360} 45% 35%)`)
      + ridge(h * 0.75, h * 0.12, 12, `hsl(${(hue + 200) % 360} 50% 22%)`)
      + ridge(h * 0.88, h * 0.06, 8, `hsl(${(hue + 150) % 360} 55% 14%)`)
      + label + '</svg>';
    return asCover ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) : svg;
  }
})();

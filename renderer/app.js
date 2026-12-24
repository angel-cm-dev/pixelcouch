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
    kind: 'all', region: '', folder: '', genre: '', year: '', players: '', status: '',
    hidden: [], picked: new Set(), // taken out of the library, and chosen with Ctrl
    visible: [], selected: -1,
    stats: {}, facts: null, // play time, and year and genre of each game
  };

  const FILTERS = ['region', 'folder', 'genre', 'year', 'players', 'status'];
  const VIEWS = ['all', 'fav', 'recent'];
  const SORTS = ['name', 'recent', 'time', 'year'];
  const t = (k, v) => window.i18n.t(k, v);
  const T = window.extras.T;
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
  const coverSrc = (g) => g.ownCover || (!g.cover ? '' : window.launcher ? romUrl(g.cover) : g.cover);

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
    const at = state.visible[state.selected]?.path;
    state.games = res.games || [];
    state.hidden = res.hidden || [];
    cards.clear();
    state.facts = null;
    if (state.config.sort === 'year' || state.config.moreFilters) loadFacts();
    if (res.config) state.config = res.config; // the scan may have updated favorites and recents
    if (!quiet) toast(state.games.length ? t('toast.found', { n: state.games.length }) : t('toast.noneFound'));
    fillFilterOptions();
    render();
    const back = state.visible.findIndex((g) => g.path === at);
    if (back > 0) { state.selected = back; highlight(false); }
    renderHero();
    updateCoversBanner();
    api.taskbar();
  }

  let zoomed = 1;
  /** The name of who plays, once there is more than one person. */
  function showWho() {
    $('#who-name').textContent = state.config.profiles?.length ? window.desk.who() : T('Perfiles', 'Profiles');
  }
  function applyConfig(config) {
    state.config = config;
    const html = document.documentElement;
    html.dataset.theme = config.theme || 'galaxia';
    html.dataset.ui = config.uiMode || 'pc';
    html.dataset.kids = config.kids?.on ? 'on' : 'off';
    html.dataset.layout = config.layout === 'list' ? 'list' : 'grid';
    html.dataset.contrast = config.contrast ? 'on' : 'off';
    const size = Math.min(320, Math.max(130, Number(config.cardSize) || 176));
    html.style.setProperty('--card', `${size}px`);
    $('#card-size').value = size;
    $('#layout').setAttribute('aria-pressed', String(config.layout === 'list'));
    const zoom = { big: 1.2, huge: 1.4 }[config.textSize] || 1;
    if (zoom !== zoomed) { zoomed = zoom; api.zoom(zoom); }
    $$('.seg-text').forEach((s) => s.setAttribute('aria-checked', String(s.dataset.size === (config.textSize || 'normal'))));
    $('#set-contrast').checked = !!config.contrast;
    $('#more-filters').hidden = !config.moreFilters;
    $('#filters-more').setAttribute('aria-expanded', String(!!config.moreFilters));
    html.dataset.particles = config.particles ? 'on' : 'off';
    $('#set-particles').checked = !!config.particles;
    showSky();
    sky?.refresh();
    windowBar();
    tintSky();
    sfx.setEnabled(config.sounds !== false);
    const oldLang = window.i18n.lang;
    window.i18n.set(config.lang || 'auto');
    if (window.i18n.lang !== oldLang) cards.clear();
    showWho();
    $$('.seg-lang').forEach((s) => s.setAttribute('aria-checked', String(s.dataset.lang === (config.lang || 'auto'))));
    const folder = config.romFolder || '';
    const more = config.folders?.length ? ` +${config.folders.length}` : '';
    els.folderName.textContent = folder ? folder.split(/[\\/]/).filter(Boolean).pop() + more : t('top.folderName');
    els.folderName.parentElement.title = folder || t('top.folder');
    $('#set-folder').textContent = folder || t('settings.notSet');
    $('#set-emu').textContent = config.emulatorPath || t('settings.notFound');
    $('#set-fullscreen').checked = !!config.fullscreen;
    $('#set-hidemenu').checked = !!config.hideMenu;
    $('#set-sounds').checked = config.sounds !== false;
    $('#set-frame').checked = config.frame !== false;
    $('#sort').replaceChildren(...SORTS.map((k) => new Option(t(`sort.${k}`), k)));
    $('#sort').value = SORTS.includes(config.sort) ? config.sort : 'name';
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
    const fill = (sel, values, current, label, first) => {
      sel.replaceChildren(new Option(first || T('Todos', 'Any'), ''), ...values.map((v) => new Option(label ? label(v) : v, v)));
      sel.value = values.includes(current) ? current : '';
    };
    fill(els.regionSel, regions, state.region, null, t('filters.region'));
    fill(els.folderSel, folders, state.folder, null, t('filters.folder'));
    state.region = els.regionSel.value;
    state.folder = els.folderSel.value;
    $('#folder-filter-wrap').hidden = folders.length === 0;
    const facts = state.games.map((g) => state.facts?.[g.id]).filter(Boolean);
    const of = (key) => [...new Set(facts.map((f) => String(f[key] || '')).filter(Boolean))].sort();
    if (state.facts) {
      fill($('#filter-genre'), of('genre'), state.genre, window.more.genre);
      fill($('#filter-year'), of('year'), state.year, (v) => v);
      for (const k of ['genre', 'year']) state[k] = $(`#filter-${k}`).value;
    }
    fill($('#filter-players'), ['1', '2'], state.players, (v) => (v === '1' ? T('Para uno', 'For one') : T('Dos o más', 'Two or more')));
    fill($('#filter-status'), ['todo', 'now', 'done', 'none'], state.status, (v) => window.desk.statusName(v));
  }

  const filtersActive = () => state.kind !== 'all' || FILTERS.some((k) => state[k]);

  function clearFilters() {
    state.kind = 'all';
    for (const k of FILTERS) { state[k] = ''; $(`#filter-${k}`).value = ''; }
    $$('.chip').forEach((c) => c.setAttribute('aria-checked', String(c.dataset.kind === 'all')));
    render();
  }

  // ---------- Library rendering ----------
  function currentList() {
    const favs = new Set(state.config.favorites);
    let list = state.games;
    const sort = state.config.sort || 'name';
    if (sort === 'name' && state.view === 'all' && favs.size) list = [...list.filter((g) => favs.has(g.id)), ...list.filter((g) => !favs.has(g.id))]; // favorites come first
    if (state.view.startsWith('col:')) { const ids = new Set(window.extras.collection(state.view.slice(4))); list = list.filter((g) => ids.has(g.id)); }
    if (state.view === 'fav') list = list.filter((g) => favs.has(g.id));
    if (state.view === 'recent') list = state.config.recents.map(gameById).filter(Boolean);
    else if (sort !== 'name') {
      const value = { recent: (g) => state.stats[g.id]?.last || 0, time: (g) => state.stats[g.id]?.time || 0, year: (g) => -(Number(state.facts?.[g.id]?.year) || 9999) }[sort];
      if (value) list = [...list].sort((a, b) => value(b) - value(a));
    }
    list = list.filter(window.extras.kidsAllows);
    if (state.kind === 'hack') list = list.filter((g) => g.hack);
    if (state.kind === 'orig') list = list.filter((g) => !g.hack);
    if (state.region) list = list.filter((g) => g.region === state.region);
    if (state.folder) list = list.filter((g) => g.folder === state.folder || g.folder.startsWith(state.folder + '\\') || g.folder.startsWith(state.folder + '/'));
    if (state.facts) {
      const f = (g) => state.facts[g.id] || {};
      if (state.genre) list = list.filter((g) => f(g).genre === state.genre);
      if (state.year) list = list.filter((g) => String(f(g).year || '') === state.year);
      if (state.players) list = list.filter((g) => f(g).players && (Number(f(g).players) > 1) === (state.players === '2'));
    }
    if (state.status) list = list.filter((g) => (state.config.marks[g.id]?.status || 'none') === state.status);
    if (state.query) {
      const terms = normalize(state.query).split(/\s+/).filter(Boolean);
      list = list.filter((g) => {
        const hay = normalize(`${g.title} ${g.file} ${g.region} ${g.folder} ${g.hack ? 'hack' : ''}`);
        return terms.every((term) => hay.includes(term));
      });
    }
    return list;
  }

  async function loadFacts() {
    const facts = await api.infoAll(state.games.map((g) => ({ id: g.id, title: g.realTitle || g.title })));
    if (!facts) { toast(t('covers.network'), 'error'); return; }
    state.facts = facts;
    fillFilterOptions();
    render();
  }
  async function setSort(sort) {
    applyConfig(await api.setConfig({ sort }));
    state.selected = 0;
    render();
    if (sort === 'year' && !state.facts) loadFacts();
  }
  /** Any game of what is shown now, better one that was never played. */
  function surprise() {
    if (!state.visible.length) return;
    const fresh = state.visible.filter((g) => !state.stats[g.id]);
    const from = fresh.length ? fresh : state.visible;
    const g = from[Math.floor(Math.random() * from.length)];
    select(state.visible.indexOf(g));
    window.extras.game(g);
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

    showPicked();
    const favs = new Set(state.config.favorites);
    const drawn = list.map((g, i) => getCard(g, i, favs.has(g.id)));
    const now = els.grid.children;
    // Nothing is put again when the same games stay in the same place.
    if (now.length !== drawn.length || drawn.some((c, i) => now[i] !== c)) els.grid.replaceChildren(...drawn);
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
    card.classList.toggle('picked', state.picked.has(g.id));
    const m = window.desk.mark(g.id);
    const tag = card.querySelector('.tag.state');
    tag.hidden = !m.status;
    tag.className = `tag state ${m.status}`;
    tag.textContent = m.status ? window.desk.statusName(m.status) : '';
    const s = state.stats[g.id];
    const facts = card.querySelectorAll('.facts span');
    facts[0].textContent = m.stars ? '★'.repeat(m.stars) : '';
    facts[1].textContent = s?.time ? window.more.playTime(s.time) : '';
    facts[2].textContent = s?.last ? timeAgo(s.last) : '';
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
    if (coverSrc(g)) {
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
    for (const [text, cls] of [[g.region, 'region'], [g.hack ? 'Hack' : '', 'hack']]) {
      if (!text) continue;
      const tag = document.createElement('span');
      tag.className = `tag ${cls}`;
      tag.textContent = text;
      tags.appendChild(tag);
    }
    const status = document.createElement('span');
    status.className = 'tag state';
    tags.prepend(status);
    const facts = document.createElement('div'); // only seen in the list
    facts.className = 'facts';
    facts.append(...[0, 1, 2].map(() => document.createElement('span')));
    meta.append(title, tags);
    card.append(cover, meta, facts);
    card.addEventListener('click', (e) => {
      const at = Number(card.dataset.index);
      if (!window.extras.kidsOn() && (e.ctrlKey || e.shiftKey || state.picked.size)) { pick(g, at, e.shiftKey); return; }
      if (state.selected !== at) sfx.play('move');
      select(at);
    });
    card.addEventListener('dblclick', () => { if (performance.now() - lastPick > 600) launch(g); });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      select(Number(card.dataset.index));
      if (window.extras.kidsOn() || state.config.uiMode === 'mando') window.extras.game(g); else window.desk.menu(g, e.clientX, e.clientY);
    });
    return card;
  }

  // ---------- Several games at once ----------
  let lastPick = -9999;
  let pickedAt = 0;
  function pick(g, at = state.visible.indexOf(g), range = false) {
    lastPick = performance.now();
    if (range) for (let i = Math.min(pickedAt, at); i <= Math.max(pickedAt, at); i++) state.picked.add(state.visible[i].id);
    else if (!state.picked.delete(g.id)) state.picked.add(g.id);
    pickedAt = at;
    sfx.play('move');
    select(at);
    markPicked();
  }
  function markPicked() {
    state.visible.forEach((g, i) => els.grid.children[i]?.classList.toggle('picked', state.picked.has(g.id)));
    showPicked();
  }
  function showPicked() {
    for (const id of state.picked) if (!gameById(id)) state.picked.delete(id);
    $('#picked').hidden = !state.picked.size;
    $('#picked-count').textContent = T(state.picked.size === 1 ? '1 elegido' : `${state.picked.size} elegidos`, `${state.picked.size} selected`);
  }
  function pickNone() { state.picked.clear(); render(); }
  const pickedGames = () => state.games.filter((g) => state.picked.has(g.id));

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
    state.picked.clear();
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
    const src = heroUrl || coverSrc(g);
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
    const missing = state.games.filter((g) => !coverSrc(g)).length;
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
    const first = !els.welcome.hidden;
    const config = await api.pickRomFolder();
    if (!config) return false;
    applyConfig(config);
    showApp();
    await loadGames({ quiet: first });
    if (first) firstSteps();
    return true;
  }
  /** After the first folder: box art and controller. */
  function firstSteps() { if (state.games.length) window.plus.guideCovers(); else window.plus.guide(); }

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
    let clip = null; // { recorder, media, timer, since }
    let goalInfo = null; // { list, error } of this game
    let counter = null; // play time
    let unsaved = 0;
    let frozen = false; // stopped on one frame, without the menu
    let small = false; // small window on top of the others
    let before = null; // what the last save or load replaced: { type, state, slot, shot }
    let sinceMoment = 0; // seconds played since the last picture of the timeline
    let run = null; // challenge going on: { id, name, best, noRewind, noSlow, pal, from, end, cheated }
    let home = null; // the player's own game while an old challenge is played: { state, shot, keep }. Nothing of the challenge is saved over it
    let moving = false; // going in or out of a challenge
    let clock = null;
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
      frozen = false;
      before = null;
      sinceMoment = 0;
      endRun();
      home = null;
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
      showSky();
      windowBar();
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
      if (opts.resume || opts.run || opts.slot) {
        const st = await api.readData('states', `${game.id}-${opts.slot || 'auto'}`);
        if (st) { try { e.gameManager.loadState(st); } catch {} }
      }
      applyProfile();
      applyControls();
      applySet();
      await loadCheats();
      if (!frame) return;
      if (state.config.marks[game.id]?.status === 'todo') window.desk.setMark(game.id, { status: 'now' });
      api.taskbar();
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
      startCounting();
      loadGoals();
      if (opts.run) { const id = game.id; await sleep(400); if (game?.id === id) await window.plus.begin(game, opts.run); } // the save above has to be in place first
    }

    // ---- Play time ----
    async function count(seconds, first) { if (game) state.stats = (await api.addTime(game.id, seconds, first)) || state.stats; }
    function startCounting() {
      clearInterval(counter);
      unsaved = 0;
      count(0, true);
      let ticks = 0;
      counter = setInterval(() => {
        if (!isPaused() && !frozen) { unsaved++; sinceMoment++; }
        const every = state.config.timeline ?? 5;
        if (every && sinceMoment >= every * 60 && !isPaused() && !frozen && !speedMode) { sinceMoment = 0; keepMoment(); }
        if (unsaved >= 30) { count(unsaved); unsaved = 0; }
        if (++ticks % 120 === 0 && goalInfo?.list?.length) api.retroPing();
      }, 1000);
    }

    // ---- Timeline ----
    async function keepMoment() {
      const g = gm();
      if (!g || !started || home) return false;
      try { return await api.addMoment(game.id, g.getState(), await grabShot()); } catch (err) { console.warn('Timeline failed', err); return false; }
    }

    // ---- Achievements ----
    async function loadGoals() {
      const g = game;
      goalInfo = null;
      try { frame?.contentWindow?.pixelGoals?.start([]); } catch {}
      if (!g || !started || window.extras.kidsOn()) return;
      const r = await api.retroGame(g.path);
      if (game !== g || !r) return;
      goalInfo = r;
      const left = r.list.filter((a) => !a.won);
      if (left.length && cheatList.some((c) => c.on)) { toast(T('Con trucos encendidos no se ganan logros', 'No achievements while cheats are on')); return; }
      frame?.contentWindow?.pixelGoals?.start(left);
      if (r.list.length) toast(T(`🏆 ${r.list.length - left.length} de ${r.list.length} logros`, `🏆 ${r.list.length - left.length} of ${r.list.length} achievements`));
    }
    async function wonGoal(id) {
      const a = goalInfo?.list.find((g) => g.id === id);
      if (!a || a.won || cheatList.some((c) => c.on)) return;
      a.won = true;
      sfx.play('save');
      toast(`🏆 ${a.title} — ${a.text}`);
      if (!(await api.retroAward(id))) toast(T('Se enviará cuando haya internet', 'It will be sent when there is internet'), 'error');
    }

    // ---- Pictures and clips ----
    /** The original picture is tiny, so it is enlarged with sharp pixels and the shape of a TV. */
    async function enlarge(png) {
      const img = await createImageBitmap(new Blob([png], { type: 'image/png' }));
      if (img.width > 640) return png;
      const k = Math.max(1, Math.round(896 / img.height));
      const big = new OffscreenCanvas(img.width * k, img.height * k);
      const pen = big.getContext('2d');
      pen.imageSmoothingEnabled = false;
      pen.drawImage(img, 0, 0, big.width, big.height);
      let aspect = 4 / 3;
      try { aspect = gm().getVideoDimensions('aspect') || aspect; } catch {}
      const out = new OffscreenCanvas(Math.round(big.height * aspect), big.height);
      out.getContext('2d').drawImage(big, 0, 0, out.width, out.height);
      return new Uint8Array(await (await out.convertToBlob({ type: 'image/png' })).arrayBuffer());
    }
    async function takeShot() {
      if (!started) return;
      const png = isPaused() ? lastShot : await grabShot();
      const name = png && game ? await api.saveShot(game.title, await enlarge(png)) : null;
      sfx.play(name ? 'save' : 'error');
      toast(name ? T('📷 Foto guardada en Imágenes › PixelCouch', '📷 Picture saved in Pictures › PixelCouch') : T('No se pudo tomar la foto', 'The picture could not be taken'), name ? '' : 'error');
    }
    const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm'];
    async function startClip() {
      if (!started || clip) return;
      const me = { recorder: null, media: null, timer: null, since: Date.now(), last: Promise.resolve() };
      clip = me;
      try {
        me.media = await frame.contentWindow.pixelLive.stream(720);
        const mimeType = TYPES.find((m) => MediaRecorder.isTypeSupported(m));
        me.recorder = new MediaRecorder(me.media, { mimeType, videoBitsPerSecond: 8e6, audioBitsPerSecond: 160e3 });
        await api.clipStart(game.title, mimeType.includes('mp4') ? 'mp4' : 'webm');
        me.recorder.ondataavailable = (e) => { if (e.data.size) me.last = me.last.then(async () => api.clipPart(new Uint8Array(await e.data.arrayBuffer()))).catch(() => {}); };
        me.recorder.onerror = () => endClip();
        me.recorder.start(1000);
      } catch (err) {
        console.warn('Clip failed', err);
        me.media?.getTracks().forEach((k) => k.stop());
        clip = null;
        api.clipEnd(false);
        toast(T('No se pudo grabar el video', 'The clip could not be recorded'), 'error');
        return;
      }
      sfx.play('select');
      $('#rec').hidden = false;
      const show = () => {
        const s = Math.floor((Date.now() - me.since) / 1000);
        $('#rec-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        if (s >= 300) endClip(); // five minutes at most
      };
      show();
      me.timer = setInterval(show, 500);
    }
    async function endClip() {
      const me = clip;
      if (!me?.recorder) return;
      clip = null;
      clearInterval(me.timer);
      $('#rec').hidden = true;
      if (me.recorder.state !== 'inactive') await new Promise((done) => { me.recorder.onstop = done; me.recorder.stop(); setTimeout(done, 3000); });
      await me.last;
      me.media.getTracks().forEach((k) => k.stop());
      const name = await api.clipEnd(true);
      sfx.play(name ? 'save' : 'error');
      toast(name ? T('🎬 Video guardado en Videos › PixelCouch', '🎬 Clip saved in Videos › PixelCouch') : T('No se pudo guardar el video', 'The clip could not be saved'), name ? '' : 'error');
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
    /** A new size empties the picture. While stopped, a frame draws it again once the engine has changed its size. */
    function redraw() {
      const f = frame;
      for (const ms of [80, 300, 700]) setTimeout(() => { if (f === frame && (isPaused() || frozen)) f.contentWindow.pixelPlay.step(); }, ms);
    }
    const PAD = { tv: 0.065, arcade: 0.05 };
    function placeSides() {
      if (!frame) return;
      const el = $('#sides');
      const bezel = $('#bezel');
      const set = window.desk.settings(game.id);
      const kind = small ? 'none' : set.frame;
      let aspect = 4 / 3;
      try { aspect = gm().getVideoDimensions('aspect') || aspect; } catch {}
      const fullW = stage.clientWidth;
      const fullH = stage.clientHeight;
      const edge = started ? Math.round(Math.min(fullW, fullH) * (PAD[kind] || 0)) : 0;
      if (started && (isPaused() || frozen) && frame.style.width && (frame.style.width !== `${fullW - edge * 2}px` || frame.style.height !== `${fullH - edge * 2}px`)) redraw();
      Object.assign(frame.style, { left: `${edge}px`, top: `${edge}px`, width: `${fullW - edge * 2}px`, height: `${fullH - edge * 2}px` });
      const look = [['brightness', set.bright], ['contrast', set.contrast], ['saturate', set.color]].filter(([, v]) => v !== 100).map(([k, v]) => `${k}(${v}%)`).join(' ');
      frame.style.filter = look;
      const w = fullW - edge * 2;
      const h = fullH - edge * 2;
      const tall = w / h < aspect; // the window is taller than the picture: bands above and below
      const long = tall ? h : w;
      const pic = tall ? w / aspect : h * aspect;
      const drawn = started && (PAD[kind] || (kind === 'art' && long - pic > 16));
      bezel.hidden = !drawn;
      if (drawn) {
        const pw = tall ? w : pic;
        const ph = tall ? pic : h;
        const x0 = (fullW - pw) / 2;
        const y0 = (fullH - ph) / 2;
        const r = kind === 'tv' ? Math.round(ph * 0.03) : 0;
        bezel.dataset.kind = kind;
        // A hole for the picture, with round corners on the wooden TV.
        bezel.style.clipPath = `path(evenodd, "M0 0H${fullW}V${fullH}H0Z M${x0 + r} ${y0}h${pw - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${ph - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - pw}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - ph}a${r} ${r} 0 0 1 ${r} ${-r}Z")`;
        Object.assign(bezel.firstElementChild.style, { left: `${x0}px`, top: `${y0}px`, width: `${pw}px`, height: `${ph}px`, borderRadius: `${r}px` });
        bezel.style.setProperty('--edge', `${edge}px`);
        bezel.lastElementChild.style.backgroundImage = kind === 'art' ? `url("${coverSrc(game) || $('#hero-img').src}")` : '';
        bezel.style.setProperty('--hue', hashHue(game.title));
      }
      const show = !!started && !!sides && kind === 'lights' && long - pic > 16;
      el.hidden = !show;
      sides?.run(show);
      if (!show) return;
      // Half a pixel inside the picture, so no dark line is left between them.
      sides.edges((long - pic) / 2 / long + 0.5 / long, (long + pic) / 2 / long - 0.5 / long, tall);
      sides.tint(hueRgb(hashHue(game.title), 0.7, 0.8));
    }
    new ResizeObserver(() => { if (isOpen() && started) placeSides(); }).observe(stage);
    function applyControls() {
      if (game) showKeys();
      try {
        frame?.contentWindow?.pixelInput?.set(window.extras.gameControls(game.id));
        frame?.contentWindow?.pixelInput?.setKeys(state.config.keys);
        frame?.contentWindow?.pixelInput?.setVibration(state.config.rumble);
      } catch {}
    }
    /** Volume, speeds, frame, color and combined buttons of this game. */
    function applySet() {
      if (!frame || !started) return;
      try { frame.contentWindow.pixelPlay.set(window.desk.settings(game.id), window.desk.macros(game.id)); } catch (err) { console.warn('Settings failed', err); }
      placeSides();
    }
    /** Every load goes through here, so it can be undone. */
    function putState(data) {
      freeze(false); // the engine only takes it while it runs
      const g = gm();
      const now = { type: 'load', state: home?.state || g.getState() };
      g.loadState(data);
      before = now;
      if (run) toast(T('El reto terminó: cargaste otra partida', 'The challenge is over: another save was loaded'));
      endRun();
      home = null;
    }
    // ---- Challenges ----
    const runFrames = () => { try { return Math.max(0, (run.end || frame.contentWindow.pixelPlay.frame()) - run.from); } catch { return 0; } };
    function endRun() { run = null; clearInterval(clock); clock = null; $('#run').hidden = true; }
    function showClock() {
      if (!run) return;
      $('#run-time').textContent = window.pixelRuns.clock(runFrames(), run.pal);
      $('#run-best').textContent = run.best ? `🏁 ${window.pixelRuns.clock(run.best, run.pal)}` : '';
      $('#run').classList.toggle('late', !!run.best && runFrames() > run.best);
    }
    /** With a state it starts there and the player's own game waits in "home"; without one it starts right here. */
    async function beginRun(...a) { moving = true; try { return await enterRun(...a); } finally { moving = false; } }
    async function enterRun(r, pal, state) {
      if (!gm() || !started) return false;
      const me = game;
      setSpeed('');
      if (state) {
        if (!home) {
          const mine = { state: gm().getState(), shot: isPaused() ? lastShot : await grabShot(), keep: !opts.run };
          try { gm().saveSaveFiles(); } catch {}
          await sleep(250); // what the game had saved is written before anything changes
          if (game !== me) return false;
          home = mine;
        }
        endRun();
        before = null;
        freeze(false);
        try { gm().loadState(state); } catch { home = null; toast(t('toast.loadFail'), 'error'); return false; }
        try { frame.contentWindow.pixelGoals.again(); } catch {}
      }
      if (isPaused()) await setPaused(false);
      if (state) await sleep(60); // the engine takes the save in its next frame
      if (game !== me) return false;
      run = { ...r, pal, from: frame.contentWindow.pixelPlay.frame(), end: 0, cheated: cheatList.some((c) => c.on) };
      $('#run-name').textContent = r.name;
      $('#run').hidden = false;
      showClock();
      clearInterval(clock);
      clock = setInterval(showClock, 100);
      return true;
    }
    const runNow = () => (run ? { ...run, frames: runFrames() } : null);
    /** 'home': back to the player's own game. 'stay': this becomes the player's game, and F3 undoes it. */
    async function leaveRun(how) { moving = true; try { await exitRun(how); } finally { moving = false; } }
    async function exitRun(how) {
      const mine = home;
      endRun();
      if (!mine) return;
      if (how === 'home') {
        if (isPaused()) await setPaused(false);
        gm().loadState(mine.state);
        await sleep(120);
        toast(T('↩ Volviste a tu partida', '↩ Back to your own game'));
      } else before = { type: 'load', state: mine.state };
      home = null;
      opts.run = '';
    }
    async function finishRun() {
      if (!run || isPaused()) return;
      run.end = frame.contentWindow.pixelPlay.frame();
      const g = game;
      await setPaused(true);
      if (run && game === g) window.plus.finished(g, runNow());
    }
    async function undo() {
      if (!started || !before) { toast(T('No hay nada que deshacer', 'There is nothing to undo'), 'error'); return; }
      const b = before;
      before = null;
      try {
        freeze(false);
        if (b.type === 'load') { endRun(); home = null; gm().loadState(b.state); frame.contentWindow.pixelGoals.again(); } else if (b.state) {
          await api.writeData('states', `${game.id}-${b.slot}`, b.state);
          if (b.shot) await api.writeData('shots', `${game.id}-${b.slot}`, b.shot);
        } else await api.clearSlot(`${game.id}-${b.slot}`);
        sfx.play('back');
        toast(b.type === 'load' ? T('↩ Volviste a donde estabas', '↩ Back to where you were') : T(`↩ La ranura ${b.slot} quedó como antes`, `↩ Slot ${b.slot} is as it was before`));
      } catch { toast(t('toast.loadFail'), 'error'); }
    }
    // ---- Frame by frame, slow motion and small window ----
    const notInRun = (what) => toast(what === 'rw' ? T('En este reto no se rebobina', 'No rewind in this challenge') : T('En este reto no hay cámara lenta', 'No slow motion in this challenge'), 'error');
    function pill(icon, text, cls) { $('#speed').hidden = !text; $('#speed-icon').textContent = icon; $('#speed-text').textContent = text; $('#speed').className = `speed ${cls}`; }
    function freeze(on) {
      if (!started || on === frozen) return;
      if (on) setSpeed('');
      frozen = on;
      try { frame.contentWindow.pixelPlay.freeze(on); } catch {}
      if (on) pill('⏯', T('Cuadro por cuadro · F7 avanza · F2 sigue', 'Frame by frame · F7 next · F2 play'), 'ff'); else pill('', '', '');
    }
    async function stepFrame() { if (!started || isPaused()) return; if (run?.noSlow) { notInRun('sm'); return; } if (!frozen) freeze(true); else await frame.contentWindow.pixelPlay.step(); }
    async function mini(on = !small) {
      if (on === small) return;
      small = await api.miniWindow(on);
      document.documentElement.dataset.mini = small ? 'on' : 'off';
      placeSides();
      if (started && !isPaused()) focusGame();
    }
    function loadBytes(data, message = t('toast.autoLoaded')) {
      try { putState(data); frame.contentWindow.pixelGoals.again(); sfx.play('select'); toast(message); } catch { toast(t('toast.loadFail'), 'error'); }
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
      freeze(false);
      await mini(false);
      await endClip();
      window.netplay.stop();
      clearInterval(counter);
      if (unsaved) { await count(unsaved); unsaved = 0; }
      goalInfo = null;
      const g = gm();
      if (save && g && started && home) {
        // A challenge was on: the player's own game is kept as it was before it.
        if (home.keep) {
          await api.writeData('states', `${game.id}-auto`, home.state);
          if (home.shot) await api.writeData('shots', `${game.id}-auto`, home.shot);
        }
      } else if (save && g && started) {
        await autoSave();
        sramReady = true;
        try { g.saveSaveFiles(); } catch {}
        await sleep(250);
      }
      sramReady = false;
      endRun();
      home = null;
      clearInterval(kidsTimer);
      window.extras.close();
      sides?.run(false);
      $('#sides').hidden = true;
      $('#bezel').hidden = true;
      showSky();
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
      windowBar();
      if (state.config.uiMode !== 'mando') api.toggleFullscreen(false);
      render();
      highlight(true);
      renderHero();
      window.more.syncNow();
      api.copyNow();
      if (state.stale) { state.stale = false; loadGames({ quiet: true }); }
    }

    async function setPaused(on, view = 'main') {
      const e = emu();
      if (!e || !started) return;
      if (on) {
        if (!isPaused()) {
          setSpeed('');
          freeze(false);
          try { frame.contentWindow.pixelInput.release(); } catch {}
          lastShot = await grabShot();
          e.pause?.(true);
          sfx.play('open');
        }
        showKeys();
        pause.hidden = false;
        root.classList.remove('idle');
        if (view === 'main') showMain(); else { showOnly(slotsView); showSlots(view); }
      } else {
        pause.hidden = true;
        sfx.play('close');
        e.play?.(true);
        focusGame();
        wake();
        if (home && !run && !moving) await leaveRun('home'); // the challenge ended and nothing was chosen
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
      if (run && cheatList.some((c) => c.on)) run.cheated = true;
      if (cheatList.some((c) => c.on)) { try { frame.contentWindow.pixelGoals.start([]); } catch {} }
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
      $('#pause-run').hidden = !run && !home;
      $('#pause-run-now').textContent = '';
      if (run) $('#pause-run-now').textContent = window.pixelRuns.clock(runFrames(), run.pal);
      $('#pause-cheats-now').textContent = on ? t('pause.cheatsOn', { n: on }) : '';
      focusIndex = Math.max(0, focusIndex);
      moveFocus(0);
    }

    function moveFocus(delta) {
      if (delta || items[focusIndex].hidden) do focusIndex = (focusIndex + (delta || 1) + items.length) % items.length; while (items[focusIndex].hidden);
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
        const data = g.getState();
        const old = { type: 'save', slot, state: await api.readData('states', `${game.id}-${slot}`), shot: await api.readData('shots', `${game.id}-${slot}`) };
        const ok = await api.writeData('states', `${game.id}-${slot}`, data);
        if (ok) before = old;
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
        putState(data);
        frame.contentWindow.pixelGoals.again();
        sfx.play('select');
        toast(slot === 'auto' ? t('toast.autoLoaded') : t('toast.slotLoaded', { n: slot }));
      } catch { toast(t('toast.loadFail'), 'error'); }
    }

    async function act(name) {
      sfx.play('select');
      switch (name) {
        case 'resume': return setPaused(false);
        case 'save': return showSlots('save');
        case 'load': return showSlots('load');
        case 'run': return window.plus.running(game);
        case 'notes': return window.plus.notes(game);
        case 'restart':
          if (home) await leaveRun('home'); else endRun();
          gm()?.restart(); toast(t('toast.restarted')); return setPaused(false);
        case 'video': return showVideo();
        case 'buttons': return window.extras.controlsPage(game);
        case 'cheats': return showCheats();
        case 'more': return window.more.inGame(game);
        case 'controls': return window.extras.keysPage();
        case 'exit': return close();
      }
    }

    // ---- Fast-forward / rewind ----
    function setSpeed(mode) {
      const g = gm();
      if (mode === speedMode) return;
      if (run && ((mode === 'rw' && run.noRewind) || (mode === 'sm' && run.noSlow))) { notInRun(mode); return; }
      if (g) {
        try {
          if (speedMode === 'ff') g.functions.toggleFastForward(0);
          if (speedMode === 'rw') g.functions.toggleRewind(0);
          if (speedMode === 'sm') g.functions.toggleSlowMotion(0);
          if (mode === 'sm') g.functions.toggleSlowMotion(1);
          if (mode === 'ff') g.functions.toggleFastForward(1);
          if (mode === 'rw') g.functions.toggleRewind(1);
          if (mode === 'rw' || speedMode === 'rw') frame.contentWindow.pixelGoals.hold(mode === 'rw');
        } catch {}
      }
      speedMode = mode;
      try { pixelVideo()?.hold(!!mode); } catch {}
      const pill = $('#speed');
      pill.hidden = !mode;
      if (mode) {
        $('#speed-icon').textContent = { ff: '⏩', rw: '⏪', sm: '🐢' }[mode];
        $('#speed-text').textContent = mode === 'sm' ? T('Cámara lenta · F2 para salir', 'Slow motion · F2 to leave') : t(`speed.${mode}`);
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
        if (frozen) { if (down) freeze(false); return; }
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
      if (key === 'F9') { e.preventDefault?.(); takeShot(); return; }
      if (key === 'F10') { e.preventDefault?.(); if (clip) endClip(); else if (!isPaused()) startClip(); return; }
      if (key === 'F2') { e.preventDefault?.(); if (isPaused()) return; if (frozen) freeze(false); else setSpeed(speedMode === 'sm' ? '' : 'sm'); return; }
      if (key === 'F3') { e.preventDefault?.(); if (!isPaused()) undo(); return; }
      if (key === 'F4' && !e.altKey) { e.preventDefault?.(); finishRun(); return; }
      if (key === 'F6') { e.preventDefault?.(); mini(); return; }
      if (key === 'F7') { e.preventDefault?.(); stepFrame(); return; }
      if (key === 'F5') { e.preventDefault?.(); quickSave(); return; }
      if (key === 'F8') { e.preventDefault?.(); if (!isPaused()) loadFromSlot('1'); return; }
      if (!isPaused()) return;
      if (typing() && (key === 'ArrowLeft' || key === 'ArrowRight')) return; // move inside the text
      const delta = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[key];
      if (delta === undefined) return;
      e.preventDefault?.();
      if (inSlots()) moveSlot(delta); else if (subView()) moveSub(delta); else moveFocus(delta);
    }

    /** RT or LT chosen as a button of the game: then it does only that. */
    function triggerTaken(name) {
      const label = name === 'RT' ? 'RIGHT_BOTTOM_SHOULDER' : 'LEFT_BOTTOM_SHOULDER';
      return window.pixelKeys.clean(state.config.keys).some((p) => p.pad.some((l) => l.includes(label))) || (state.config.macros?.[game?.id] || []).some((m) => m.pad === label);
    }
    /** The help of the pause shows the real keys of this game. */
    function showKeys() {
      const keys = window.pixelKeys.clean(state.config.keys)[0].key;
      const { as } = window.extras.gameControls(game.id);
      root.querySelectorAll('[data-key-of]').forEach((el) => {
        const at = Number(el.dataset.keyOf);
        const from = at < 8 ? keys.filter((_, i) => as[i] === at) : [keys[at]];
        el.textContent = from.filter(Boolean).map(window.extras.keyText).join(' ') || '—';
      });
    }

    // Controller.
    function onPad({ type, name }) {
      if (!started) return;
      if (!isPaused()) {
        if (type === 'press' && (name === 'HOME' || ((name === 'START' || name === 'SELECT') && pad.isHeld('START') && pad.isHeld('SELECT')))) {
          setPaused(true);
        } else if ((name === 'RT' || name === 'LT') && !triggerTaken(name)) {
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
    $('#slots-line').addEventListener('click', () => { sfx.play('select'); window.desk.timeline(game, window.extras.close); });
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
    $('#player-mini').addEventListener('click', () => mini());

    window.addEventListener('message', (ev) => {
      if (ev.origin !== location.origin || ev.data?.source !== 'player' || !frame || ev.source !== frame.contentWindow) return;
      const msg = ev.data;
      if (msg.type === 'started') onStarted();
      else if (msg.type === 'sram' && game && sramReady && !home) api.writeData('saves', game.id, msg.data);
      else if (msg.type === 'key') onKey({ key: msg.key }, msg.down !== false);
      else if (msg.type === 'goal') wonGoal(msg.id);
      else if (msg.type === 'video' && msg.level > 0) toast(t('video.lighter'));
      else if (msg.type === 'error' && !started) fail(t('toast.openFail', { m: msg.message }));
    });

    return {
      open, close, isOpen, onKey, onPad, act, beginRun, leaveRun, run: runNow, stopRun: endRun, hasHome: () => !!home,
      startPoint: async () => (started ? { state: gm().getState(), shot: isPaused() ? lastShot : await grabShot() } : null),
      picture: async () => { const png = isPaused() ? lastShot : await grabShot(); return png ? enlarge(png) : null; }, applyControls, loadGoals, applySet, undo, mini, keepMoment, load: loadBytes,
      canUndo: () => before?.type || '', slow: () => setSpeed('sm'), step: () => freeze(true), frozen: () => frozen,
      shot: takeShot, clip: () => (clip ? endClip() : startClip()), recording: () => !!clip,
      resume: () => { if (isPaused()) setPaused(false); },
      goals: () => (started ? goalInfo || { list: [] } : null),
      goalSteps: () => { try { return frame.contentWindow.pixelGoals.progress(); } catch { return {}; } },
      live: () => frame.contentWindow.pixelLive.stream(480),
      friendButtons: (ids) => { try { frame.contentWindow.pixelInput.remote(ids); } catch {} },
      friendLeft: () => { try { frame.contentWindow.pixelInput.remote([]); } catch {} },
      playing: () => game?.id || '',
      placeSides, focusPause: () => { if (isPaused() && !mainView.hidden) moveFocus(0); },
    };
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
  for (const k of FILTERS) $(`#filter-${k}`).addEventListener('change', (e) => { state[k] = e.target.value; state.selected = 0; render(); });
  $('#filters-more').addEventListener('click', async () => {
    const on = !state.config.moreFilters;
    if (!on) for (const k of ['genre', 'year', 'players', 'status']) state[k] = '';
    sfx.play('move');
    applyConfig(await api.setConfig({ moreFilters: on }));
    if (on && !state.facts) loadFacts();
  });
  $('#layout').addEventListener('click', async () => { sfx.play('move'); applyConfig(await api.setConfig({ layout: state.config.layout === 'list' ? 'grid' : 'list' })); highlight(true); });
  $('#card-size').addEventListener('input', (e) => document.documentElement.style.setProperty('--card', `${e.target.value}px`));
  $('#card-size').addEventListener('change', async (e) => { state.config = await api.setConfig({ cardSize: Number(e.target.value) }); e.target.blur(); });
  $('#picked-fav').addEventListener('click', () => window.desk.favorites(pickedGames()));
  $('#picked-col').addEventListener('click', () => { sfx.play('select'); window.desk.intoCollection(pickedGames()); });
  $('#picked-mark').addEventListener('click', () => { sfx.play('select'); window.desk.markMany(pickedGames()); });
  $('#picked-hide').addEventListener('click', () => window.desk.hide(pickedGames()));
  $('#picked-none').addEventListener('click', () => { sfx.play('back'); pickNone(); });
  $('#sort').addEventListener('change', (e) => { sfx.play('move'); setSort(e.target.value); });
  $('#random').addEventListener('click', () => { sfx.play('select'); surprise(); });
  $('#filters-clear').addEventListener('click', () => { sfx.play('back'); clearFilters(); });

  $('#welcome-pick').addEventListener('click', pickFolder);
  $('#change-folder').addEventListener('click', () => { sfx.play('select'); window.desk.folders(); });
  $('#set-pick-folder').addEventListener('click', () => { closeSettings(); window.desk.folders(); });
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
  $$('.seg-text').forEach((b) => b.addEventListener('click', async () => { applyConfig(await api.setConfig({ textSize: b.dataset.size })); sfx.play('select'); }));
  $('#set-particles').addEventListener('change', async (e) => applyConfig(await api.setConfig({ particles: e.target.checked })));
  $('#set-contrast').addEventListener('change', async (e) => applyConfig(await api.setConfig({ contrast: e.target.checked })));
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
  window.more.init({
    api, state, sfx, toast, player, coverSrc, timeAgo, gameById,
    setConfig: async (patch) => { state.config = await api.setConfig(patch); return state.config; },
    reload: () => loadGames({ quiet: true }),
    saved: () => renderHero(), // saves arrived from the TV
  });
  window.desk.init({
    api, state, sfx, toast, player, launch, render, timeAgo, gameById, pick: (g) => pick(g), pickNone, pickFolder, showWho,
    setConfig: async (patch) => { state.config = await api.setConfig(patch); return state.config; },
    toggleFavorite: (g) => { const i = state.visible.indexOf(g); toggleFavorite(g, els.grid.children[i]?.querySelector('.fav')); },
    reload: () => loadGames({ quiet: true }),
    refresh: async () => { applyConfig(await api.getConfig()); await loadGames({ quiet: true }); },
    showFrame: () => { $('#set-frame').checked = state.config.frame !== false; },
    switchProfile: async (id) => {
      const config = await api.useProfile(id);
      state.stats = await api.stats();
      cards.clear();
      applyConfig(config);
      setView('all');
      await renderHero();
      api.taskbar();
    },
  });
  window.ficha.init({
    api, state, sfx, toast, launch, timeAgo, gameById, coverSrc, initials, hashHue, formatSize, render,
    toggleFavorite: (g) => { const i = state.visible.indexOf(g); return toggleFavorite(g, els.grid.children[i]?.querySelector('.fav')); },
    reload: () => loadGames({ quiet: true }),
  });
  window.plus.init({
    api, state, sfx, toast, player, launch, timeAgo, gameById, coverSrc, pickFolder, fetchCovers,
  });
  // A game was copied into one of the folders, or taken out of it.
  api.onLibraryChanged?.(async () => {
    if (player.isOpen()) { state.stale = true; return; }
    const known = new Set(state.games.map((g) => g.path));
    await loadGames({ quiet: true });
    const fresh = state.games.filter((g) => !known.has(g.path)).length;
    if (fresh) toast(T(fresh === 1 ? '1 juego nuevo' : `${fresh} juegos nuevos`, fresh === 1 ? '1 new game' : `${fresh} new games`));
  });
  $('#open-who').addEventListener('click', () => { sfx.play('select'); window.desk.profiles(); });
  $('#open-today').addEventListener('click', () => { sfx.play('select'); window.plus.today(); });
  $('#open-stats').addEventListener('click', () => { sfx.play('select'); window.desk.stats(); });
  $('#open-music').addEventListener('click', () => { sfx.play('select'); window.extras.music(); });
  $('#open-collections').addEventListener('click', () => window.extras.collections());
  for (const [id, run] of [['#set-today', () => window.plus.today()], ['#set-guide', () => window.plus.guide()], ['#set-music', () => window.extras.music()], ['#set-kids', () => window.extras.kidsPage()], ['#set-backup', () => window.extras.backup()], ['#set-play', () => window.desk.playPage(null)], ['#set-check', () => window.desk.check()], ['#set-who', () => window.desk.profiles()], ['#set-keys', () => window.extras.keysPage()],
    ['#set-tv', () => window.more.tv()], ['#set-gallery', () => window.more.gallery()], ['#set-goals', () => window.more.goals()], ['#set-online', () => window.more.join()], ['#set-update', () => window.more.update()]]) {
    $(id).addEventListener('click', () => { closeSettings(); run(); });
  }
  $('#set-frame').addEventListener('change', async (e) => applyConfig(await api.setConfig({ frame: e.target.checked })));

  // ---------- Files dropped on the window, and games opened from Windows ----------
  let dragging = 0;
  const canDrop = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const dropHere = () => !player.isOpen() && !window.more.guestOpen() && !window.extras.kidsOn() && els.launching.hidden;
  document.addEventListener('dragenter', (e) => { if (canDrop(e)) { dragging++; $('#drop').hidden = !dropHere(); } });
  document.addEventListener('dragleave', (e) => { if (canDrop(e) && --dragging <= 0) { dragging = 0; $('#drop').hidden = true; } });
  document.addEventListener('dragover', (e) => { if (!canDrop(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = dropHere() ? 'copy' : 'none'; });
  document.addEventListener('drop', (e) => {
    if (!canDrop(e)) return;
    e.preventDefault(); // otherwise the window would open the file itself
    dragging = 0;
    $('#drop').hidden = true;
    if (dropHere() && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  });
  async function addFiles(files) {
    const r = await api.addFiles(Array.from(files)); // the bridge accepts files, but not a FileList
    if (r.needFolder) { toast(T('Primero elige tu carpeta de juegos', 'Choose your game folder first'), 'error'); return; }
    if (r.folder) { applyConfig(await api.getConfig()); showApp(); await loadGames({ quiet: true }); firstSteps(); return; }
    if (r.added) { sfx.play('save'); await loadGames({ quiet: true }); }
    const parts = [];
    if (r.added) parts.push(T(r.added === 1 ? '1 juego agregado' : `${r.added} juegos agregados`, r.added === 1 ? '1 game added' : `${r.added} games added`));
    if (r.same) parts.push(T(`${r.same} ya estaban`, `${r.same} already there`));
    if (r.skipped) parts.push(T(`${r.skipped} no son juegos de Super Nintendo`, `${r.skipped} are not Super Nintendo games`));
    if (parts.length) toast(parts.join(' · '), r.added || r.same ? '' : 'error');
    if (r.patches.length) window.more.patchFor(r.patches[0]);
  }
  async function openFromWindows(g) {
    if (!g) return;
    if (window.more.guestOpen()) return;
    els.settings.hidden = true;
    window.extras.close();
    if (player.isOpen()) await player.close();
    launch(gameById(g.id) || g, { resume: (await api.listSlots(g.id)).some((s) => s.slot === 'auto' && s.exists) });
  }
  api.onOpenGame?.(openFromWindows);
  api.onClosing?.(async () => { try { await player.close(); } finally { api.saved(); } });

  // ---------- New versions ----------
  api.onUpdate?.((u) => {
    const box = $('#update-banner');
    box.hidden = u.state === 'error';
    $('#update-go').hidden = u.state !== 'ready';
    if (u.state === 'ready') $('#update-text').textContent = T(`Hay una versión nueva: ${u.version}`, `There is a new version: ${u.version}`);
    if (u.state === 'download') $('#update-text').textContent = T(`Descargando… ${u.percent} %`, `Downloading… ${u.percent}%`);
    if (u.state === 'install') $('#update-text').textContent = T('Instalando. PixelCouch se abre solo al terminar.', 'Installing. PixelCouch opens again by itself.');
    if (u.state === 'error') toast(T('No se pudo descargar. Prueba más tarde.', 'It could not be downloaded. Try later.'), 'error');
  });
  $('#update-go').addEventListener('click', () => { sfx.play('select'); api.goUpdate(); });

  // ---------- Keyboard ----------
  document.addEventListener('keydown', (e) => {
    if (window.more.guestOpen()) return;
    if (window.extras.onKey(e)) return;
    if (window.desk.onKey(e)) return;
    if (player.isOpen()) { if (els.launching.hidden) player.onKey(e, true); return; }
    if (els.app.hidden || !els.launching.hidden) return;
    if (!els.settings.hidden) { if (e.key === 'Escape') closeSettings(); return; }

    const inSearch = document.activeElement === els.search;
    const inField = inSearch || document.activeElement?.tagName === 'SELECT' || document.activeElement === $('#card-size');
    if ((e.key === '/' && !inSearch) || (e.ctrlKey && e.key.toLowerCase() === 'f')) {
      e.preventDefault();
      els.search.focus();
      els.search.select();
      return;
    }
    if (e.key === 'Escape') {
      if (state.picked.size) { sfx.play('back'); pickNone(); return; }
      if (els.search.value) { els.search.value = ''; state.query = ''; render(); sfx.play('back'); }
      els.search.blur();
      return;
    }
    if (!inField && e.key.toLowerCase() === 'c' && !e.ctrlKey) { continueHero(); return; }

    const n = state.visible.length;
    if (!n) return;
    if (!inField && !window.extras.kidsOn()) {
      if (e.ctrlKey && e.key.toLowerCase() === 'a') { e.preventDefault(); state.visible.forEach((g) => state.picked.add(g.id)); markPicked(); return; }
      if (e.key === 'Delete' && state.picked.size) { window.desk.hide(pickedGames()); return; }
    }
    if (document.activeElement === $('#card-size')) return;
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
    } else if (!inField && e.key.toLowerCase() === 'i' && !e.ctrlKey) {
      if (state.visible[state.selected]) window.ficha.open(state.visible[state.selected]);
    } else if (!inField && e.key.toLowerCase() === 'f' && !e.ctrlKey) {
      const game = state.visible[state.selected];
      if (game) toggleFavorite(game, els.grid.children[state.selected]?.querySelector('.fav'));
    }
  });
  document.addEventListener('keyup', (e) => { if (player.isOpen() && !window.extras.isOpen()) player.onKey(e, false); });

  // ---------- Controller ----------
  pad.on((ev) => {
    if (ev.type === 'connected') { if (state.config?.uiMode !== 'mando') toast(t('toast.padConnected')); return; }
    if (ev.type === 'disconnected' || window.more.guestOpen()) return;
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
  /** The moving background is an option, and it rests while a game is on. */
  function showSky() { sky?.run(!!state.config?.particles && !state.config.contrast && $('#player').hidden); }
  /** The window bar: black and with the name of the game while playing. */
  function windowBar() {
    const on = !$('#player').hidden;
    $('#bar-title').textContent = on ? $('#player-title').textContent : '';
    api.bar?.(on ? '#ffffff' : getComputedStyle(document.documentElement).getPropertyValue('--text').trim());
  }
  const tintSky = () => sky?.tint(gameTint(state.visible[state.selected]));
  function startBackground() {
    sky = window.makeSky($('#bg'), 'sky');
    sides = window.makeSky($('#sides'), 'sides');
  }

  // ---------- Startup ----------
  async function init() {
    startBackground();
    let config = await api.getConfig();
    if (config.keysVersion !== 2) config = await api.setConfig({ keys: window.pixelKeys.renew(config.keys), keysVersion: 2 }) || config;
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
    state.stats = await api.stats();
    if (!state.config.romFolder) {
      els.welcome.hidden = false;
      openFromWindows(await api.openReady());
      return;
    }
    showApp();
    try { await loadGames({ quiet: true }); } finally { await endSplash(); }
    openFromWindows(await api.openReady());
    window.more.syncNow();
    setInterval(() => { if (!player.isOpen() && document.hasFocus()) window.more.syncNow(); }, 60000);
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
    const cfg = { romFolder: 'D:\\Games\\SNES', emulatorPath: '', playMode: 'integrado', uiMode: 'pc', lang: 'auto', sounds: true, fullscreen: false, hideMenu: false, theme: 'galaxia', favorites: [], recents: [], videoProfile: 'mejora', videoByGame: {}, folders: [], hidden: [], profile: '', profiles: [], marks: {}, gameSet: {}, playSet: {}, macros: {}, timeline: 5, layout: 'grid', cardSize: 176 };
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
      readData: async (kind, key) => (kind === 'shots' || kind === 'runshots' ? enc(demoArt('', (parseInt(key.slice(-1), 10) || 3) * 47, false)) : null),
      writeData: async () => true,
      classicSram: async () => null,
      listSlots: async () => ['auto', '1', '2', '3', '4', '5', '6', '7', '8'].map((slot, i) => ({ slot, exists: i < 3, time: Date.now() - (i + 1) * 3_600_000 })),
      toggleFullscreen: async () => false,
      trashList: async () => [],
      trashRead: async () => null,
      kidsCheck: async () => true,
      kidsSetPin: async () => true,
      openReady: async () => null,
      stats: async () => ({}),
      addTime: async () => ({}),
      infoAll: async () => null,
      infoText: async () => null,
      addFiles: async () => ({ added: 0, same: 0, skipped: 0, patches: [] }),
      patchGame: async () => null,
      pickCover: async () => null,
      clearCover: async () => {},
      saveShot: async () => null,
      clipStart: async () => true,
      clipPart: async () => true,
      clipEnd: async () => null,
      mediaList: async () => [],
      mediaOpen: async () => {},
      mediaFolder: async () => {},
      mediaTrash: async () => {},
      syncState: async () => ({ on: false }),
      syncPair: async () => ({ ok: false, reason: 'away' }),
      syncRun: async () => ({ ok: false, reason: 'off' }),
      syncOff: async () => {},
      retroState: async () => ({ user: '' }),
      retroLogin: async () => ({ ok: false }),
      retroLogout: async () => {},
      retroGame: async () => null,
      retroAward: async () => false,
      retroPing: async () => {},
      checkUpdate: async () => ({ version: '' }),
      goUpdate: async () => {},
      addFolder: async () => null,
      dropFolder: async () => {},
      useProfile: async () => cfg,
      addProfile: async () => cfg,
      renameProfile: async () => cfg,
      removeProfile: async () => cfg,
      copyState: async () => ({ dir: '', last: 0, places: [] }),
      copyTo: async () => null,
      copyNow: async () => ({ ok: false }),
      copyOff: async () => {},
      addMoment: async () => true,
      moments: async () => [],
      readMoment: async () => null,
      clearSlot: async () => true,
      days: async () => ({}),
      shortcut: async () => false,
      showGame: async () => {},
      trashGames: async () => 0,
      checkLibrary: async () => ({ same: [], damaged: [], total: games.length }),
      miniWindow: async () => false,
      zoom: async () => {},
      taskbar: async () => {},
      removeData: async () => true,
      isPal: async () => false,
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

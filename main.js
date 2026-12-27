// PixelCouch — main process: window, settings, ROM scanning, saves, box art and launching.
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net } = require('electron');
const path = require('path');
const { Readable } = require('stream');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const saves = require('./backup');
const covers = require('./covers');
const features = require('./features');
const updates = require('./update');
const desktop = require('./desktop');

const ROM_EXTENSIONS = new Set(['.sfc', '.smc', '.fig', '.swc', '.bs', '.st', '.zip', '.jma']);
const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
const MAX_DEPTH = 4;
const DEBUG = !!process.env.PIXELCOUCH_DEBUG;

// Internal app:// scheme. app://launcher/... serves the UI and the core, app://rom/... serves ROMs and covers.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);
const BAR = 36; // height of the window bar
// Let game audio start without waiting for a click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Playing with a friend in the same house needs the real address of each PC.
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns');

// One window only: two copies would write over each other's settings. A second start brings this one to the front.
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', (_e, argv) => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
  openFromWindows(argv);
});

// ---------- Settings ----------
const configPath = () => path.join(app.getPath('userData'), 'config.json');

const defaultConfig = {
  romFolder: '',
  emulatorPath: '',
  playMode: 'integrado', // 'integrado' = inside PixelCouch, 'externo' = classic Snes9x window
  fullscreen: false,
  hideMenu: false,
  theme: 'galaxia',
  lang: 'auto', // 'auto' | 'en' | 'es'
  sounds: true,
  uiMode: 'pc', // 'pc' (mouse & keyboard) or 'mando' (controller, big screen)
  videoProfile: 'mejora', // default picture profile, see renderer/video.js
  videoByGame: {}, // game id -> profile
  frame: true, // animated sides beside the game
  music: {}, // see renderer/music.js
  collections: null, // name -> game ids
  controls: {}, // game id -> buttons and turbo
  kids: {}, // kids mode
  rumble: 'normal', // off | soft | normal | strong
  keysVersion: 1, // 2: the keys follow the letters of the buttons
  keys: null, // keyboard and controllers, see renderer/keys.js
  titles: {}, // game id -> name chosen by the player
  sort: 'name', // name | recent | time | year
  folders: [], // more folders with games, besides romFolder
  hidden: [], // game ids taken out of the library (the files stay)
  profile: '', // who plays; '' is the first one
  profiles: [], // { id, name } of the others
  mainProfile: '', // name of the first one
  byProfile: {}, // what belongs to the ones not playing now, see desktop.js
  marks: {}, // game id -> { status, stars, note }
  gameSet: {}, // game id -> sound, picture, speeds and frame, see renderer/desk.js
  playSet: {}, // the same for every game
  macros: {}, // game id -> moves made with one key
  updates: {}, // new versions, see update.js
  timeline: 5, // minutes between automatic saves, 0 = off
  layout: 'grid', // grid | list
  cardSize: 176,
  moreFilters: false,
  textSize: 'normal', // normal | big | huge
  contrast: false,
  particles: false, // moving background
  favorites: [], // game ids
  recents: [], // game ids
};

// Every save keeps the previous good file as config.json.bak, and a damaged file falls back to it.
function readConfigFile(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch { return null; }
}

function loadConfig() {
  const saved = readConfigFile(configPath()) || readConfigFile(configPath() + '.bak') || {};
  const cfg = { ...defaultConfig, ...saved };
  for (const key of ['favorites', 'recents']) if (!Array.isArray(cfg[key])) cfg[key] = [];
  if (!cfg.videoByGame || typeof cfg.videoByGame !== 'object') cfg.videoByGame = {};
  return desktop.clean(cfg);
}

function saveConfig(cfg) {
  const file = configPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Only a readable file may become the backup.
  if (readConfigFile(file)) fs.copyFileSync(file, file + '.bak');
  // Write aside, then swap: a crash midway never leaves a half-written file.
  fs.writeFileSync(file + '.tmp', JSON.stringify(cfg, null, 2));
  fs.renameSync(file + '.tmp', file);
}

// Early builds were called "Snes9x Launcher": move their settings and saves over once.
function migrateFromOldName() {
  const oldDir = path.join(app.getPath('appData'), 'Snes9x Launcher');
  const newDir = app.getPath('userData');
  if (fs.existsSync(path.join(newDir, 'config.json')) || !fs.existsSync(path.join(oldDir, 'config.json'))) return;
  fs.mkdirSync(newDir, { recursive: true });
  for (const item of ['config.json', 'saves', 'states', 'shots']) {
    const from = path.join(oldDir, item);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(newDir, item), { recursive: true });
  }
}

let config;
let mainWindow;

const isInside = (parent, child) => {
  if (!parent) return false;
  const rel = path.relative(parent, child);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
};

// Small translations for native dialogs (the UI itself uses renderer/i18n.js).
const DIALOG_TEXT = {
  en: { pickFolder: 'Choose the folder with your ROMs', pickEmu: 'Choose snes9x.exe', pickPatch: 'Choose the patch', pickCover: 'Choose a picture', pickCopy: 'Choose where to keep the copies', recent: 'Recent games' },
  es: { pickFolder: 'Elige la carpeta donde están tus ROMs', pickEmu: 'Elige snes9x.exe', pickPatch: 'Elige el parche', pickCover: 'Elige una imagen', pickCopy: 'Elige dónde guardar las copias', recent: 'Juegos recientes' },
};
function dialogText(key) {
  const lang = config.lang === 'es' || config.lang === 'en' ? config.lang : (app.getLocale().startsWith('es') ? 'es' : 'en');
  return DIALOG_TEXT[lang][key];
}

// Look for snes9x.exe in the usual places (next to the app, in the ROM folder…).
function findEmulator() {
  const names = ['snes9x-x64.exe', 'snes9x.exe'];
  const dirs = [
    path.join(__dirname, 'emulator'),
    path.join(__dirname, 'emulador'),
    __dirname,
    config.romFolder,
    config.romFolder && path.dirname(config.romFolder),
  ].filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) return full;
    }
  }
  return '';
}

// ---------- ROM library ----------
// Strips tags like (USA) [!] [Esp] (V1.1) and returns a clean title, region and whether it is a hack.
const REGION_MAP = {
  u: 'USA', usa: 'USA', e: 'EUR', europe: 'EUR', eur: 'EUR', j: 'JPN', japan: 'JPN', jap: 'JPN',
  s: 'ESP', spain: 'ESP', esp: 'ESP', 't+spa': 'ESP', spa: 'ESP', f: 'FRA', france: 'FRA',
  g: 'GER', germany: 'GER', world: 'WORLD',
};
function cleanName(fileName) {
  const base = fileName.replace(/\.[^.]+$/, '');
  const tags = [...base.matchAll(/[([]([^)\]]+)[)\]]/g)].map((m) => m[1]);
  let title = base.replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/_/g, ' ');
  // Drop loose trailing tokens such as "U ESP IPS".
  const trailing = [];
  title = title.replace(/(\s+(U|E|J|S|ESP|USA|EUR|JAP|IPS|SPA))+\s*$/i, (m) => { trailing.push(...m.trim().split(/\s+/)); return ''; });
  title = title.replace(/\s+/g, ' ').trim().replace(/^(.*), (The|El|La|Los|Las)$/i, '$2 $1');
  const parts = [...tags.flatMap((t) => t.split(/[,\s-]+/)), ...trailing].map((p) => p.toLowerCase());
  // Spanish translations win if present.
  const region = parts.includes('esp') || parts.includes('t+spa') || parts.includes('spa') ? 'ESP'
    : (parts.map((p) => REGION_MAP[p]).find(Boolean) || '');
  const hack = /hack/i.test(fileName);
  return { title: title || base, region, hack };
}

// Reads each folder once and remembers its file names, so looking for covers costs no extra disk access.
function folderReader() {
  const cache = new Map();
  return (dir) => {
    if (!cache.has(dir)) {
      cache.set(dir, fs.promises.readdir(dir, { withFileTypes: true })
        .then((entries) => ({ entries, files: new Map(entries.filter((e) => !e.isDirectory()).map((e) => [e.name.toLowerCase(), e.name])) }))
        .catch(() => ({ entries: [], files: new Map() })));
    }
    return cache.get(dir);
  };
}

async function findCover(readFolder, dir, baseName) {
  for (const d of [dir, path.join(dir, 'covers'), path.join(dir, 'portadas'), path.join(dir, 'boxart')]) {
    const { files } = await readFolder(d);
    for (const ext of IMAGE_EXTENSIONS) {
      const name = files.get((baseName + ext).toLowerCase());
      if (name) return path.join(d, name);
    }
  }
  return '';
}

// Stable id (name + size): saves, favorites and cheats survive moving the folder.
const gameId = (fileName, size) => crypto.createHash('sha1').update(`${fileName.toLowerCase()}:${size}`).digest('hex').slice(0, 16);
const GAME_ID = /^[a-f0-9]{16}$/;

async function scanFolder(root) {
  const games = [];
  const readFolder = folderReader();
  const looksLikeRom = (s) => s >= 128 * 1024 && s <= 8 * 1024 * 1024 + 512 && (s % 1024 === 0 || s % 1024 === 512);
  const addFile = async (dir, entry) => {
    // Extension-less files count only if their size looks like a SNES ROM (whole KB, with or without a 512-byte header).
    const realExt = path.extname(entry.name).toLowerCase();
    const ext = /^\.[a-z0-9+]{1,4}$/.test(realExt) && !/^\.\d+$/.test(realExt) ? realExt : '';
    if (ext && !ROM_EXTENSIONS.has(ext)) return;
    const full = path.join(dir, entry.name);
    let size = 0;
    try { size = (await fs.promises.stat(full)).size; } catch {}
    const noExt = ext === '' && !/^\.\d+$/.test(realExt) && looksLikeRom(size);
    if (!ext && !noExt) return;
    const baseName = ext ? entry.name.slice(0, -ext.length) : entry.name;
    const { title, region, hack } = cleanName(entry.name);
    const cover = await findCover(readFolder, dir, baseName);
    games.push({
      path: full,
      file: entry.name,
      title,
      region,
      hack: hack || /hack/i.test(path.relative(root, dir)),
      ext: noExt ? 'ROM' : ext.slice(1).toUpperCase(),
      noExt,
      size,
      folder: path.relative(root, dir),
      cover,
      id: gameId(entry.name, size),
    });
  };
  const walk = async (dir, depth) => {
    const { entries } = await readFolder(dir);
    await Promise.all(entries.map((entry) => {
      if (!entry.isDirectory()) return addFile(dir, entry);
      return depth < MAX_DEPTH && !entry.name.startsWith('.') ? walk(path.join(dir, entry.name), depth + 1) : null;
    }));
  };
  await walk(root, 0);
  games.sort((a, b) => a.title.localeCompare(b.title) || a.path.localeCompare(b.path));
  return games;
}

// Every folder with games. The first one also receives the games that are added.
const roots = () => [config.romFolder, ...config.folders].filter(Boolean);
const inLibrary = (file) => roots().some((r) => isInside(r, file));
const dataRoot = () => desktop.profileRoot(config);
let library = []; // the last scan
async function scanAll() {
  const seen = new Set();
  const all = [];
  for (const root of roots()) {
    if (!fs.existsSync(root)) continue;
    for (const g of await scanFolder(root)) {
      const key = g.path.toLowerCase();
      if (seen.has(key)) continue; // a folder inside another one
      seen.add(key);
      if (root !== config.romFolder) g.folder = path.join(path.basename(root), g.folder);
      all.push(g);
    }
  }
  return all.sort((a, b) => a.title.localeCompare(b.title) || a.path.localeCompare(b.path));
}

// Names and pictures chosen by the player.
function withOwnNames(games) {
  const own = features.ownCovers();
  return games.map((g) => ({ ...g, realTitle: g.title, title: config.titles?.[g.id] || g.title, ownCover: own[g.id] || '' }));
}

// Games opened from Windows (double click) may live outside the folder.
const opened = new Set();
const isPlayable = (file) => typeof file === 'string' && fs.existsSync(file) && (inLibrary(file) || opened.has(path.normalize(file)));
let pendingOpen = null; // opened before the interface was ready
let uiReady = false;
async function openFromWindows(argv) {
  const file = argv.slice(1).find((a) => !a.startsWith('-') && ROM_EXTENSIONS.has(path.extname(a).toLowerCase()) && path.isAbsolute(a) && fs.existsSync(a));
  if (!file) return;
  const full = path.normalize(file);
  const { size } = fs.statSync(full);
  if (!size || size > 32 * 1048576) return;
  opened.add(full);
  const name = path.basename(full);
  const [game] = withOwnNames([{ path: full, file: name, ...cleanName(name), ext: path.extname(name).slice(1).toUpperCase(), noExt: false, size, folder: '', cover: '', id: gameId(name, size) }]);
  if (uiReady) mainWindow.webContents.send('open:game', game); else pendingOpen = game;
}

// Version 1.0 stored favorites and recents as file paths: turn them into ids.
// Paths that match nothing yet (say, an unplugged drive) are kept for a later scan.
function migratePathsToIds(games) {
  let changed = false;
  for (const key of ['favorites', 'recents']) {
    const next = config[key].map((entry) => {
      if (GAME_ID.test(entry)) return entry;
      const name = String(entry).split(/[\\/]/).pop();
      const sameName = games.filter((g) => g.file === name);
      const hit = games.find((g) => g.path === entry) || (sameName.length === 1 ? sameName[0] : null);
      return hit ? hit.id : entry;
    });
    const unique = [...new Set(next)];
    if (JSON.stringify(unique) !== JSON.stringify(config[key])) { config[key] = unique; changed = true; }
  }
  if (changed) saveConfig(config);
}

// ---------- app:// protocol ----------
const ALLOWED_APP_DIRS = [
  path.join(__dirname, 'renderer'),
  path.join(__dirname, 'vendor'), // Snes9x core + EmulatorJS (copied by build/copy-vendor.js)
];

/** A picture or clip. A clip is asked for in pieces, which is what lets it start and jump at once. */
function part(file, range) {
  const size = fs.statSync(file).size;
  const type = { '.mp4': 'video/mp4', '.webm': 'video/webm' }[path.extname(file).toLowerCase()] || 'image/png';
  const m = /^bytes=(\d+)-(\d*)$/.exec(range || '');
  const start = m ? Number(m[1]) : 0;
  const end = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  const headers = { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' };
  if (m) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status: m ? 206 : 200, headers });
}

async function handleAppRequest(request) {
  const url = new URL(request.url);
  let file;
  if (url.host === 'launcher') {
    file = path.normalize(path.join(__dirname, decodeURIComponent(url.pathname)));
    if (!ALLOWED_APP_DIRS.some((dir) => isInside(dir, file))) return new Response('Forbidden', { status: 403 });
  } else if (url.host === 'rom') {
    // app://rom/<encoded path>[/<name>.sfc] — the optional suffix only gives extension-less ROMs an extension.
    file = path.normalize(decodeURIComponent(url.pathname.slice(1).split('/')[0]));
    if (!isPlayable(file)) return new Response('Forbidden', { status: 403 });
  } else if (url.host === 'cover' || url.host === 'media') {
    file = features.fileFor(url.host, url.pathname);
    if (!file) return new Response('Not found', { status: 404 });
  } else {
    return new Response('Not found', { status: 404 });
  }
  if (!fs.existsSync(file)) return new Response('Not found', { status: 404 });
  if (url.host === 'media') return part(file, request.headers.get('range'));
  const res = await net.fetch(pathToFileURL(file).toString());
  const headers = new Headers(res.headers);
  headers.set('Access-Control-Allow-Origin', 'app://launcher');
  if (file.endsWith('.wasm')) headers.set('Content-Type', 'application/wasm');
  return new Response(res.body, { status: res.status, headers });
}

// ---------- Saves (SRAM, state slots and screenshots) ----------
// key = game id, or "id-auto" / "id-1".."id-8" for slots.
const SAFE_KEY = /^[a-f0-9]{16}(-(auto|[1-8]))?$/;
const DATA_EXT = { saves: '.srm', states: '.state', shots: '.png', cheats: '.json' };
// Notes and challenges: one list for each game, plus a file for each picture or starting point (id-time).
const OWN_FILES = { notes: ['notes', '.json'], notepics: ['notes', '.jpg'], runs: ['runs', '.json'], runstates: ['runs', '.state'], runshots: ['runs', '.png'] };
const SLOTS = ['auto', '1', '2', '3', '4', '5', '6', '7', '8'];
function ownFile(kind, key) {
  if (!Object.hasOwn(OWN_FILES, kind) || typeof key !== 'string') return null;
  const [folder, ext] = OWN_FILES[kind];
  if (!(ext === '.json' ? /^[a-f0-9]{16}$/ : /^[a-f0-9]{16}-\d{13}$/).test(key)) return null;
  const dir = path.join(dataRoot(), folder);
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, key + ext);
}
function dataFile(kind, key) {
  if (!DATA_EXT[kind] || typeof key !== 'string' || !SAFE_KEY.test(key)) return null;
  const dir = path.join(dataRoot(), kind);
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, key + DATA_EXT[kind]);
}

// Reuse a save made by classic Snes9x: next to the ROM or in the emulator's "Saves" folder.
function findClassicSram(romPath) {
  const file0 = path.basename(romPath);
  const name = /\.[a-z]{2,4}$/i.test(file0) ? file0.replace(/\.[^.]+$/, '') : file0;
  const dirs = [path.dirname(romPath)];
  if (config.emulatorPath) dirs.push(path.join(path.dirname(config.emulatorPath), 'Saves'));
  for (const dir of dirs) {
    for (const ext of ['.srm', '.SRM', '.Srm']) {
      const file = path.join(dir, name + ext);
      if (fs.existsSync(file)) return file;
    }
  }
  return null;
}

// ---------- Automatic box art (see covers.js) ----------
const getUrl = (url) => net.fetch(url, { headers: { 'User-Agent': 'PixelCouch' }, signal: AbortSignal.timeout(30000) });
async function loadThumbIndex() {
  const cache = path.join(app.getPath('userData'), 'covers-index-2.json');
  const read = () => { try { const l = JSON.parse(fs.readFileSync(cache, 'utf8')); return Array.isArray(l) && l.length ? l : null; } catch { return null; } };
  try { if (Date.now() - fs.statSync(cache).mtimeMs < 7 * 24 * 3600 * 1000 && read()) return read(); } catch {}
  try {
    const names = await covers.loadNames(getUrl);
    fs.writeFileSync(cache, JSON.stringify(names));
    return names;
  } catch (err) {
    const old = read(); // better an old list than none
    if (old) return old;
    throw err;
  }
}

let coversRunning = false;
async function fetchCovers(send) {
  if (coversRunning) return { ok: false, reason: 'busy' };
  coversRunning = true;
  try {
    const games = (await scanAll()).filter((g) => !g.cover);
    if (!games.length) return { ok: true, found: 0, missing: 0, total: 0 };
    send({ phase: 'index', done: 0, total: games.length });
    const match = covers.buildMatcher(await loadThumbIndex());
    let done = 0;
    let found = 0;
    const queue = [...games];
    const worker = async () => {
      while (queue.length) {
        const g = queue.shift();
        let name = match(g.title);
        if (!name && !/^(ZIP|JMA)$/.test(g.ext)) {
          try { name = match(covers.insideTitle(await fs.promises.readFile(g.path))); } catch {}
        }
        if (name) {
          try {
            const data = await covers.download(getUrl, name);
            if (data) {
              const dir = path.join(path.dirname(g.path), 'covers');
              fs.mkdirSync(dir, { recursive: true });
              const base = g.noExt ? path.basename(g.path) : path.basename(g.path).replace(/\.[^.]+$/, '');
              fs.writeFileSync(path.join(dir, base + '.png'), data);
              found++;
            }
          } catch {}
        }
        done++;
        send({ phase: 'download', done, total: games.length, found });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return { ok: true, found, missing: games.length - found, total: games.length };
  } catch (err) {
    return { ok: false, reason: 'network', message: String(err.message || err) };
  } finally {
    coversRunning = false;
  }
}

// ---------- Window ----------
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 820,
    minHeight: 560,
    backgroundColor: '#0f0f14',
    // PixelCouch draws up to the top; Windows only adds its three buttons.
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: config.theme === 'consola' ? '#1d1b2a' : '#f4f4f7', height: BAR },
    title: 'PixelCouch',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // With the bar drawn by PixelCouch, Windows often never says "ready to show": the loaded page is enough.
  let shown = false;
  const show = () => { if (!shown && !mainWindow.isDestroyed()) { shown = true; mainWindow.show(); } };
  mainWindow.once('ready-to-show', show);
  mainWindow.webContents.once('did-finish-load', show);
  mainWindow.webContents.once('did-fail-load', show);
  mainWindow.webContents.on('render-process-gone', (_e, details) => console.error('[pixelcouch] renderer gone:', details.reason));

  // Development helpers (see README → "Automated testing").
  if (DEBUG) {
    mainWindow.webContents.on('did-finish-load', () => console.log('[pixelcouch] UI loaded'));
    mainWindow.webContents.on('console-message', (_e, level, message) => console.log('[renderer]', level, message));
    if (process.env.PIXELCOUCH_AUTOPLAY) {
      mainWindow.webContents.once('did-finish-load', () => {
        setTimeout(() => mainWindow.webContents.send('debug:autoplay', process.env.PIXELCOUCH_AUTOPLAY), 1500);
      });
    }
    if (process.env.PIXELCOUCH_SHOTS) {
      let n = 0;
      const timer = setInterval(async () => {
        if (mainWindow.isDestroyed()) return clearInterval(timer);
        const img = await mainWindow.webContents.capturePage();
        fs.writeFileSync(path.join(process.env.PIXELCOUCH_SHOTS, `shot-${++n}.png`), img.toPNG());
      }, 4000);
    }
  }

  // Closing in the middle of a game saves it first.
  let closing = false;
  mainWindow.on('close', (e) => {
    if (closing || !uiReady || mainWindow.webContents.isCrashed()) return;
    e.preventDefault();
    closing = true;
    const go = () => { if (!mainWindow.isDestroyed()) mainWindow.close(); };
    ipcMain.once('window:saved', go);
    setTimeout(go, 4000);
    mainWindow.webContents.send('window:closing');
  });
  mainWindow.on('enter-full-screen', () => mainWindow.webContents.send('window:fullscreen', true));
  mainWindow.on('leave-full-screen', () => mainWindow.webContents.send('window:fullscreen', false));
  mainWindow.loadURL('app://launcher/renderer/index.html');
  // External links open in the browser, never inside the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://launcher/')) e.preventDefault(); });
}

function recordRecent(romPath) {
  const id = gameId(path.basename(romPath), fs.statSync(romPath).size);
  config.recents = [id, ...config.recents.filter((p) => p !== id)].slice(0, 12);
  saveConfig(config);
  return config.recents;
}

// ---------- IPC ----------
app.whenReady().then(() => {
  if (app.isPackaged) app.setAppUserModelId('io.github.angel-cm-dev.pixelcouch'); // the same as the shortcut, so the taskbar knows both are one
  try { migrateFromOldName(); } catch (err) { console.warn('[pixelcouch] migration failed', err); }
  config = loadConfig();
  if (!config.emulatorPath || !fs.existsSync(config.emulatorPath)) {
    config.emulatorPath = findEmulator();
    saveConfig(config);
  }

  protocol.handle('app', handleAppRequest);
  features.register({
    config: () => config, saveConfig: () => saveConfig(config), win: () => mainWindow, isInside, isPlayable, inLibrary, root: dataRoot, cleanName, text: dialogText, extensions: ROM_EXTENSIONS,
  });
  updates.register({ config: () => config, saveConfig: () => saveConfig(config), win: () => mainWindow });
  desktop.register({
    config: () => config, saveConfig: () => saveConfig(config), win: () => mainWindow, root: dataRoot, roots, isInside, isPlayable, inLibrary, extensions: ROM_EXTENSIONS,
    games: () => library, romData: features.romData, text: dialogText, profileChanged: features.profileChanged,
  });
  ipcMain.handle('open:ready', () => { uiReady = true; const g = pendingOpen; pendingOpen = null; return g; });

  // The PIN of kids mode is kept apart, only as a salted hash, and never sent to the interface.
  const pinFile = () => path.join(app.getPath('userData'), 'kids-pin.json');
  const pinHash = (pin, salt) => crypto.scryptSync(String(pin), salt, 32);
  let pinWrong = 0;
  let pinWait = 0;
  ipcMain.handle('kids:setPin', (_e, pin) => {
    if (!/^\d{4,8}$/.test(pin) || config.kids?.on) return false;
    const salt = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(pinFile(), JSON.stringify({ salt, hash: pinHash(pin, salt).toString('hex') }));
    return true;
  });
  ipcMain.handle('kids:check', (_e, pin) => {
    if (Date.now() < pinWait) return false;
    try {
      const { salt, hash } = JSON.parse(fs.readFileSync(pinFile(), 'utf8'));
      const ok = crypto.timingSafeEqual(pinHash(pin, salt), Buffer.from(hash, 'hex'));
      pinWrong = ok ? 0 : pinWrong + 1;
      if (pinWrong >= 5) { pinWrong = 0; pinWait = Date.now() + 60000; }
      return ok;
    } catch { return false; }
  });

  ipcMain.handle('trash:list', (_e, id) => (GAME_ID.test(id) ? saves.trashList(dataRoot(), id) : []));
  ipcMain.handle('trash:read', (_e, name, ext) => saves.trashRead(dataRoot(), String(name), ext));

  ipcMain.handle('backup:save', async () => {
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: path.join(app.getPath('documents'), `PixelCouch-${new Date().toLocaleDateString('sv')}.zip`),
      filters: [{ name: 'PixelCouch', extensions: ['zip'] }],
    });
    if (res.canceled || !res.filePath) return null;
    try {
      const { zip, count } = saves.backup(dataRoot());
      fs.writeFileSync(res.filePath, zip);
      return { ok: true, count };
    } catch (err) { console.warn('[pixelcouch] backup', err); return { ok: false }; }
  });
  ipcMain.handle('backup:load', async () => {
    const res = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'PixelCouch', extensions: ['zip'] }] });
    if (res.canceled || !res.filePaths[0]) return null;
    try {
      if (fs.statSync(res.filePaths[0]).size > 400 * 1048576) return { ok: false };
      const count = saves.restore(dataRoot(), fs.readFileSync(res.filePaths[0]));
      return { ok: count > 0, count };
    } catch (err) { console.warn('[pixelcouch] restore', err); return { ok: false }; }
  });

  ipcMain.handle('config:get', () => config);

  ipcMain.handle('config:set', (_e, patch) => {
    const allowed = ['fullscreen', 'hideMenu', 'theme', 'favorites', 'playMode', 'sounds', 'uiMode', 'lang', 'videoProfile', 'videoByGame', 'frame', 'music', 'collections', 'controls', 'kids', 'keys', 'keysVersion', 'rumble', 'titles', 'sort', 'hidden', 'marks', 'gameSet', 'playSet', 'macros', 'timeline', 'layout', 'cardSize', 'moreFilters', 'textSize', 'particles', 'contrast'];
    for (const key of allowed) if (key in patch) config[key] = patch[key];
    saveConfig(config);
    return config;
  });

  // Color of the window buttons, to match the theme or the game.
  ipcMain.handle('window:bar', (_e, color) => {
    if (/^#[0-9a-f]{6}$/i.test(color)) mainWindow.setTitleBarOverlay?.({ color: '#00000000', symbolColor: color, height: BAR });
  });

  ipcMain.handle('roms:pickFolder', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: dialogText('pickFolder'),
      properties: ['openDirectory'],
      defaultPath: config.romFolder || app.getPath('desktop'),
    });
    if (res.canceled || !res.filePaths[0]) return null;
    config.romFolder = res.filePaths[0];
    config.folders = config.folders.filter((d) => d !== config.romFolder);
    if (!config.emulatorPath) config.emulatorPath = findEmulator();
    saveConfig(config);
    desktop.watch();
    return config;
  });

  ipcMain.handle('roms:scan', async () => {
    if (!roots().some((r) => fs.existsSync(r))) return { ok: false, games: [], hidden: [], config };
    const found = await scanAll();
    migratePathsToIds(found);
    library = withOwnNames(found);
    const out = new Set(config.hidden);
    return { ok: true, games: library.filter((g) => !out.has(g.id)), hidden: library.filter((g) => out.has(g.id)).map((g) => ({ id: g.id, title: g.title })), config };
  });

  ipcMain.handle('emulator:pick', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: dialogText('pickEmu'),
      properties: ['openFile'],
      filters: [{ name: 'Snes9x', extensions: ['exe'] }],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    config.emulatorPath = res.filePaths[0];
    saveConfig(config);
    return config;
  });

  // Open the game in classic Snes9x (separate window).
  ipcMain.handle('game:launchExternal', (_e, romPath) => {
    if (!config.emulatorPath || !fs.existsSync(config.emulatorPath)) return { ok: false, reason: 'no-emulator' };
    if (!isPlayable(romPath)) return { ok: false, reason: 'no-rom' };
    const args = [];
    if (config.fullscreen) args.push('-fullscreen');
    if (config.hideMenu) args.push('-hidemenu');
    args.push(romPath);
    try {
      const child = spawn(config.emulatorPath, args, { cwd: path.dirname(config.emulatorPath), detached: true, stdio: 'ignore' });
      child.unref();
    } catch (err) {
      return { ok: false, reason: 'spawn', message: String(err.message || err) };
    }
    return { ok: true, recents: recordRecent(romPath) };
  });

  ipcMain.handle('game:played', (_e, romPath) => {
    if (!isPlayable(romPath)) return config.recents;
    return recordRecent(romPath);
  });

  ipcMain.handle('data:read', (_e, kind, key) => {
    const file = ownFile(kind, key) || dataFile(kind, key);
    if (!file || !fs.existsSync(file)) return null;
    return new Uint8Array(fs.readFileSync(file));
  });

  ipcMain.handle('data:write', (_e, kind, key, bytes) => {
    const own = ownFile(kind, key);
    const file = own || dataFile(kind, key);
    if (!file || !(bytes instanceof Uint8Array) || bytes.length === 0 || bytes.length > 64 * 1024 * 1024) return false;
    if (own) {
      fs.writeFileSync(`${own}.tmp`, Buffer.from(bytes));
      fs.renameSync(`${own}.tmp`, own);
      return true;
    }
    if (kind === 'states') saves.keepReplaced(dataRoot(), key); // the old one goes to the trash
    fs.writeFileSync(file, Buffer.from(bytes));
    return true;
  });

  // Only a picture of a note, or the start of a challenge, that the player deleted.
  ipcMain.handle('data:remove', (_e, kind, key) => {
    const file = ['notepics', 'runstates', 'runshots'].includes(kind) ? ownFile(kind, key) : null;
    if (file) fs.rmSync(file, { force: true });
    return !!file;
  });

  // Undoing a save in an empty slot: it goes to the trash, not lost.
  ipcMain.handle('data:clearSlot', (_e, key) => {
    if (!/^[a-f0-9]{16}-[1-8]$/.test(key)) return false;
    saves.keepReplaced(dataRoot(), key);
    for (const kind of ['states', 'shots']) fs.rmSync(dataFile(kind, key), { force: true });
    return true;
  });

  // Classic Snes9x save for this ROM (imported the first time the game is opened).
  ipcMain.handle('data:classicSram', (_e, romPath) => {
    if (!isPlayable(romPath) || config.profile) return null; // it belongs to the first profile
    const file = findClassicSram(romPath);
    return file ? new Uint8Array(fs.readFileSync(file)) : null;
  });

  // Which slots exist for a game and when they were saved.
  ipcMain.handle('data:slots', (_e, id) => {
    if (!/^[a-f0-9]{16}$/.test(id)) return [];
    return SLOTS.map((slot) => {
      const file = dataFile('states', `${id}-${slot}`);
      let time = 0;
      try { time = fs.statSync(file).mtimeMs; } catch {}
      return { slot, exists: !!time, time };
    });
  });

  ipcMain.handle('covers:fetch', (e) => fetchCovers((p) => e.sender.send('covers:progress', p)));

  ipcMain.handle('window:toggleFullscreen', (_e, value) => {
    const next = typeof value === 'boolean' ? value : !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  createWindow();
  openFromWindows(process.argv);
});

app.on('window-all-closed', () => app.quit());

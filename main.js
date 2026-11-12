// PixelCouch — main process: window, settings, ROM scanning, saves, box art and launching.
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const ROM_EXTENSIONS = new Set(['.sfc', '.smc', '.fig', '.swc', '.bs', '.st', '.zip', '.jma']);
const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
const MAX_DEPTH = 4;
const DEBUG = !!process.env.PIXELCOUCH_DEBUG;

// Internal app:// scheme. app://launcher/... serves the UI and the core, app://rom/... serves ROMs and covers.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);
// Let game audio start without waiting for a click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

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
  favorites: [],
  recents: [],
};

function loadConfig() {
  try {
    return { ...defaultConfig, ...JSON.parse(fs.readFileSync(configPath(), 'utf8')) };
  } catch {
    return { ...defaultConfig };
  }
}

function saveConfig(cfg) {
  fs.mkdirSync(path.dirname(configPath()), { recursive: true });
  fs.writeFileSync(configPath(), JSON.stringify(cfg, null, 2));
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
  en: { pickFolder: 'Choose the folder with your ROMs', pickEmu: 'Choose snes9x.exe' },
  es: { pickFolder: 'Elige la carpeta donde están tus ROMs', pickEmu: 'Elige snes9x.exe' },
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

function findCover(dir, baseName) {
  const candidates = [dir, path.join(dir, 'covers'), path.join(dir, 'portadas'), path.join(dir, 'boxart')];
  for (const d of candidates) {
    for (const ext of IMAGE_EXTENSIONS) {
      const p = path.join(d, baseName + ext);
      if (fs.existsSync(p)) return p;
    }
  }
  return '';
}

function scanFolder(root) {
  const games = [];
  const walk = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < MAX_DEPTH && !entry.name.startsWith('.')) walk(full, depth + 1);
        continue;
      }
      // Extension-less files count only if their size looks like a SNES ROM (whole KB, with or without a 512-byte header).
      const realExt = path.extname(entry.name).toLowerCase();
      const ext = /^\.[a-z0-9+]{1,4}$/.test(realExt) && !/^\.\d+$/.test(realExt) ? realExt : '';
      let size = 0;
      try { size = fs.statSync(full).size; } catch {}
      const looksLikeRom = (s) => s >= 128 * 1024 && s <= 8 * 1024 * 1024 + 512 && (s % 1024 === 0 || s % 1024 === 512);
      const noExt = ext === '' && !/^\.\d+$/.test(realExt) && looksLikeRom(size);
      if (!ROM_EXTENSIONS.has(ext) && !noExt) continue;
      const baseName = ext ? entry.name.slice(0, -ext.length) : entry.name;
      const { title, region, hack } = cleanName(entry.name);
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
        cover: findCover(dir, baseName),
        // Stable id (name + size): saves survive moving the folder.
        id: crypto.createHash('sha1').update(`${entry.name.toLowerCase()}:${size}`).digest('hex').slice(0, 16),
      });
    }
  };
  walk(root, 0);
  games.sort((a, b) => a.title.localeCompare(b.title));
  return games;
}

// ---------- app:// protocol ----------
const ALLOWED_APP_DIRS = [
  path.join(__dirname, 'renderer'),
  path.join(__dirname, 'vendor'), // Snes9x core + EmulatorJS (copied by build/copy-vendor.js)
];

async function handleAppRequest(request) {
  const url = new URL(request.url);
  let file;
  if (url.host === 'launcher') {
    file = path.normalize(path.join(__dirname, decodeURIComponent(url.pathname)));
    if (!ALLOWED_APP_DIRS.some((dir) => isInside(dir, file))) return new Response('Forbidden', { status: 403 });
  } else if (url.host === 'rom') {
    // app://rom/<encoded path>[/<name>.sfc] — the optional suffix only gives extension-less ROMs an extension.
    file = path.normalize(decodeURIComponent(url.pathname.slice(1).split('/')[0]));
    if (!isInside(config.romFolder, file)) return new Response('Forbidden', { status: 403 });
  } else {
    return new Response('Not found', { status: 404 });
  }
  if (!fs.existsSync(file)) return new Response('Not found', { status: 404 });
  const res = await net.fetch(pathToFileURL(file).toString());
  const headers = new Headers(res.headers);
  headers.set('Access-Control-Allow-Origin', 'app://launcher');
  if (file.endsWith('.wasm')) headers.set('Content-Type', 'application/wasm');
  return new Response(res.body, { status: res.status, headers });
}

// ---------- Saves (SRAM, state slots and screenshots) ----------
// key = game id, or "id-auto" / "id-1".."id-4" for slots.
const SAFE_KEY = /^[a-f0-9]{16}(-(auto|[1-4]))?$/;
const DATA_EXT = { saves: '.srm', states: '.state', shots: '.png' };
const SLOTS = ['auto', '1', '2', '3', '4'];
function dataFile(kind, key) {
  if (!DATA_EXT[kind] || typeof key !== 'string' || !SAFE_KEY.test(key)) return null;
  const dir = path.join(app.getPath('userData'), kind);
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

// ---------- Automatic box art (libretro-thumbnails) ----------
const THUMBS_BASE = 'https://thumbnails.libretro.com/Nintendo%20-%20Super%20Nintendo%20Entertainment%20System/Named_Boxarts/';
const ROMAN = { ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8' };
function normTitle(s) {
  return s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[([][^)\]]*[)\]]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && w !== 'the')
    .map((w) => ROMAN[w] || w)
    .join(' ');
}
const REGION_RANK = ['(USA)', '(USA, Europe)', '(World)', '(Europe)', '(Spain)', '(Japan, USA)', '(Japan)'];
function regionScore(name) {
  const i = REGION_RANK.findIndex((r) => name.includes(r));
  return (i === -1 ? 10 : i)
    + (/\((Beta|Proto|Sample|Demo)/i.test(name) ? 20 : 0)
    + (/\((Virtual Console|Korea)/i.test(name) ? 8 : 0)
    + (/\(Rev /i.test(name) ? 1 : 0);
}

async function loadThumbIndex() {
  const cache = path.join(app.getPath('userData'), 'covers-index.json');
  try {
    const st = fs.statSync(cache);
    if (Date.now() - st.mtimeMs < 7 * 24 * 3600 * 1000) return JSON.parse(fs.readFileSync(cache, 'utf8'));
  } catch {}
  const res = await net.fetch(THUMBS_BASE);
  if (!res.ok) throw new Error('The box art server did not respond');
  const html = await res.text();
  const names = [...html.matchAll(/href="([^"?/]+)\.png"/g)].map((m) => decodeURIComponent(m[1]).replace(/&amp;/g, '&'));
  fs.writeFileSync(cache, JSON.stringify(names));
  return names;
}

function buildMatcher(names) {
  const byKey = new Map();
  for (const name of names) {
    const key = normTitle(name);
    const prev = byKey.get(key);
    if (!prev || regionScore(name) < regionScore(prev)) byKey.set(key, name);
  }
  const entries = [...byKey.entries()].map(([key, name]) => ({ key, name, tokens: new Set(key.split(' ')) }));
  return (title) => {
    const tries = [title];
    if (title.includes(' - ')) tries.push(title.split(' - ')[0]); // hacks: "Super Mario World - Brutal Mario"
    for (const t of tries) {
      const key = normTitle(t);
      if (!key) continue;
      if (byKey.has(key)) return byKey.get(key);
      // Word-overlap match (e.g. "Breath of Fire 2" vs "Breath of Fire II").
      const tokens = new Set(key.split(' '));
      let best = null;
      let bestScore = 0;
      for (const e of entries) {
        let common = 0;
        for (const tk of tokens) if (e.tokens.has(tk)) common++;
        const score = common / (tokens.size + e.tokens.size - common);
        if (score > bestScore || (score === bestScore && best && e.key.length < best.key.length)) { best = e; bestScore = score; }
      }
      if (best && bestScore >= 0.75) return best.name;
    }
    return null;
  };
}

let coversRunning = false;
async function fetchCovers(send) {
  if (coversRunning) return { ok: false, reason: 'busy' };
  coversRunning = true;
  try {
    const games = scanFolder(config.romFolder).filter((g) => !g.cover);
    if (!games.length) return { ok: true, found: 0, missing: 0, total: 0 };
    send({ phase: 'index', done: 0, total: games.length });
    const match = buildMatcher(await loadThumbIndex());
    let done = 0;
    let found = 0;
    const queue = [...games];
    const worker = async () => {
      while (queue.length) {
        const g = queue.shift();
        const name = match(g.title);
        if (name) {
          try {
            const res = await net.fetch(THUMBS_BASE + encodeURIComponent(name) + '.png');
            if (res.ok) {
              const dir = path.join(path.dirname(g.path), 'covers');
              fs.mkdirSync(dir, { recursive: true });
              const base = g.noExt ? path.basename(g.path) : path.basename(g.path).replace(/\.[^.]+$/, '');
              fs.writeFileSync(path.join(dir, base + '.png'), Buffer.from(await res.arrayBuffer()));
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
    backgroundColor: '#0d0a1a',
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
  mainWindow.once('ready-to-show', () => mainWindow.show());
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
  config.recents = [romPath, ...config.recents.filter((p) => p !== romPath)].slice(0, 12);
  saveConfig(config);
  return config.recents;
}

// ---------- IPC ----------
app.whenReady().then(() => {
  try { migrateFromOldName(); } catch (err) { console.warn('[pixelcouch] migration failed', err); }
  config = loadConfig();
  if (!config.emulatorPath || !fs.existsSync(config.emulatorPath)) {
    config.emulatorPath = findEmulator();
    saveConfig(config);
  }

  protocol.handle('app', handleAppRequest);

  ipcMain.handle('config:get', () => config);

  ipcMain.handle('config:set', (_e, patch) => {
    const allowed = ['fullscreen', 'hideMenu', 'theme', 'favorites', 'playMode', 'sounds', 'uiMode', 'lang'];
    for (const key of allowed) if (key in patch) config[key] = patch[key];
    saveConfig(config);
    return config;
  });

  ipcMain.handle('roms:pickFolder', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: dialogText('pickFolder'),
      properties: ['openDirectory'],
      defaultPath: config.romFolder || app.getPath('desktop'),
    });
    if (res.canceled || !res.filePaths[0]) return null;
    config.romFolder = res.filePaths[0];
    if (!config.emulatorPath) config.emulatorPath = findEmulator();
    saveConfig(config);
    return config;
  });

  ipcMain.handle('roms:scan', () => {
    if (!config.romFolder || !fs.existsSync(config.romFolder)) return { ok: false, games: [] };
    return { ok: true, games: scanFolder(config.romFolder) };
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
    if (!isInside(config.romFolder, romPath) || !fs.existsSync(romPath)) return { ok: false, reason: 'no-rom' };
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
    if (!isInside(config.romFolder, romPath)) return config.recents;
    return recordRecent(romPath);
  });

  ipcMain.handle('data:read', (_e, kind, key) => {
    const file = dataFile(kind, key);
    if (!file || !fs.existsSync(file)) return null;
    return new Uint8Array(fs.readFileSync(file));
  });

  ipcMain.handle('data:write', (_e, kind, key, bytes) => {
    const file = dataFile(kind, key);
    if (!file || !(bytes instanceof Uint8Array) || bytes.length === 0 || bytes.length > 64 * 1024 * 1024) return false;
    fs.writeFileSync(file, Buffer.from(bytes));
    return true;
  });

  // Classic Snes9x save for this ROM (imported the first time the game is opened).
  ipcMain.handle('data:classicSram', (_e, romPath) => {
    if (!isInside(config.romFolder, romPath)) return null;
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
});

app.on('window-all-closed', () => app.quit());

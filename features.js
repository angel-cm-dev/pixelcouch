// What the main process offers beyond the basics: adding games, patches, game info, play time, pictures and
// clips, saves shared with the TV, achievements and updates. main.js passes what it needs through register().
const fs = require('fs');
const path = require('path');
const { app, dialog, ipcMain, net, safeStorage, shell } = require('electron');
const saves = require('./backup');
const patch = require('./patch');
const info = require('./info');
const sync = require('./sync');
const retro = require('./retro');

const GAME_ID = /^[a-f0-9]{16}$/;
const MAX_FILE = 32 * 1048576;
const user = (...p) => path.join(app.getPath('userData'), ...p);
const mine = (...p) => path.join(ctx.root(), ...p); // of the person who plays
const readJson = (file, empty) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) || empty; } catch { return empty; } };
function writeJson(file, data) { fs.writeFileSync(`${file}.tmp`, JSON.stringify(data)); fs.renameSync(`${file}.tmp`, file); }
const safeName = (s) => String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 90) || 'PixelCouch';
/** A name that is not taken yet: "Game.sfc", "Game (2).sfc"… */
function freeName(dir, base, ext) {
  let file = path.join(dir, base + ext);
  for (let n = 2; fs.existsSync(file); n++) file = path.join(dir, `${base} (${n})${ext}`);
  return file;
}

let ctx; // { config, saveConfig, win, isInside, extensions, cleanName, text, isPlayable }
const isRom = (name) => ctx.extensions.has(path.extname(name).toLowerCase());
const isPatch = (name) => /\.(ips|ups|bps)$/i.test(name);
const send = (channel, data) => { const w = ctx.win(); if (w && !w.isDestroyed()) w.webContents.send(channel, data); };

/** The game itself, also when it is inside a .zip. */
function romData(file) {
  const data = fs.readFileSync(file);
  if (path.extname(file).toLowerCase() !== '.zip') return data;
  const inside = saves.readZip(data, (n) => /\.(sfc|smc|fig|swc|bs|st)$/i.test(n), 16 << 20)[0];
  if (!inside) throw Object.assign(new Error('no game inside'), { code: 'zip' });
  return inside.data;
}

// ---------- Adding games ----------
function addFiles(list) {
  const root = ctx.config().romFolder;
  const out = { added: 0, same: 0, skipped: 0, patches: [], folder: '' };
  const items = list.filter((f) => typeof f === 'string' && path.isAbsolute(f) && fs.existsSync(f)).slice(0, 5000);
  if (!root || !fs.existsSync(root)) {
    const dir = items.find((f) => fs.statSync(f).isDirectory());
    if (!dir) return { ...out, needFolder: true };
    ctx.config().romFolder = dir;
    ctx.saveConfig();
    return { ...out, folder: dir };
  }
  const copy = (from, dir) => {
    const st = fs.statSync(from);
    if (!isRom(from) || !st.size || st.size > MAX_FILE) { out.skipped++; return; }
    fs.mkdirSync(dir, { recursive: true });
    const { name, ext } = path.parse(from);
    const there = path.join(dir, name + ext);
    if (fs.existsSync(there) && fs.statSync(there).size === st.size) { out.same++; return; }
    fs.copyFileSync(from, freeName(dir, name, ext), fs.constants.COPYFILE_EXCL);
    out.added++;
  };
  const walk = (dir, to, depth) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) { if (depth < 3 && !e.name.startsWith('.')) walk(path.join(dir, e.name), path.join(to, e.name), depth + 1); } else if (e.isFile() && isRom(e.name)) copy(path.join(dir, e.name), to);
    }
  };
  for (const f of items) {
    try {
      const inside = f === root || ctx.inLibrary(f);
      if (fs.statSync(f).isDirectory()) { if (inside || ctx.isInside(f, root)) out.same++; else walk(f, path.join(root, path.basename(f)), 0); } else if (isPatch(f)) out.patches.push(f);
      else if (inside) out.same++;
      else copy(f, root);
    } catch (err) { console.warn('[pixelcouch] add', err); out.skipped++; }
  }
  return out;
}

// ---------- Patches ----------
async function patchGame(romPath, patchPath) {
  if (!ctx.isPlayable(romPath)) return { ok: false, reason: 'no-rom' };
  let file = patchPath;
  if (!file) {
    const res = await dialog.showOpenDialog(ctx.win(), { title: ctx.text('pickPatch'), properties: ['openFile'], filters: [{ name: 'IPS, UPS, BPS', extensions: ['ips', 'ups', 'bps'] }] });
    if (res.canceled || !res.filePaths[0]) return null;
    [file] = res.filePaths;
  }
  try {
    if (!isPatch(file) || fs.statSync(file).size > MAX_FILE) return { ok: false, reason: 'not-a-patch' };
    const made = patch.apply(romData(romPath), fs.readFileSync(file));
    const base = safeName(`${ctx.cleanName(path.basename(romPath)).title} - ${ctx.cleanName(path.basename(file)).title}`);
    const dir = ctx.inLibrary(romPath) ? path.dirname(romPath) : ctx.config().romFolder;
    if (!dir) return { ok: false, reason: 'no-rom' };
    const to = freeName(dir, base, '.sfc');
    fs.writeFileSync(to, made, { flag: 'wx' });
    return { ok: true, file: path.basename(to) };
  } catch (err) {
    console.warn('[pixelcouch] patch', err);
    return { ok: false, reason: err.code || 'damaged' };
  }
}

// ---------- Year, genre, players and text ----------
const getUrl = (url) => net.fetch(url, { headers: { 'User-Agent': 'PixelCouch' }, signal: AbortSignal.timeout(20000) });
let finder = null;
let loadingInfo = null;
function infoFinder() {
  if (finder) return Promise.resolve(finder);
  loadingInfo ||= (async () => {
    const file = user('info-index.json');
    let index = null;
    try { if (Date.now() - fs.statSync(file).mtimeMs < 60 * 24 * 3600 * 1000) index = readJson(file, null); } catch {}
    if (!index) {
      try { index = await info.load(getUrl); writeJson(file, index); } catch (err) { index = readJson(file, null); if (!index) throw err; }
    }
    finder = info.finder(index);
    return finder;
  })().finally(() => { loadingInfo = null; });
  return loadingInfo;
}
const known = new Map();
/** Facts of many games at once, for sorting: id -> { year, genre, players }. */
async function infoAll(list) {
  try {
    const find = await infoFinder();
    const out = {};
    for (const { id, title } of list.slice(0, 5000)) {
      if (!known.has(title)) known.set(title, find(String(title)));
      if (known.get(title)) out[id] = known.get(title);
    }
    return out;
  } catch (err) { console.warn('[pixelcouch] info', err.message); return null; }
}
async function describe(title, lang) {
  const facts = (await infoAll([{ id: 'x', title }]))?.x;
  if (!facts) return null;
  const file = user('texts.json');
  const all = readJson(file, {});
  const key = `${lang}:${facts.name}`;
  if (!(key in all)) {
    try { all[key] = await info.describe(getUrl, facts.name, lang); writeJson(file, all); } catch (err) { console.warn('[pixelcouch] text', err.message); return null; }
  }
  return all[key];
}

// ---------- Play time ----------
let stats = null;
const allStats = () => (stats ||= readJson(mine('stats.json'), {}));
/** day -> game id -> seconds, for the statistics. */
const allDays = () => readJson(mine('days.json'), {});
function addTime(id, seconds, started) {
  if (!GAME_ID.test(id) || !(seconds >= 0 && seconds <= 600)) return allStats();
  const s = allStats()[id] || { time: 0, plays: 0, last: 0 };
  s.time += Math.round(seconds);
  if (started) s.plays++;
  s.last = Date.now();
  allStats()[id] = s;
  fs.mkdirSync(ctx.root(), { recursive: true });
  writeJson(mine('stats.json'), allStats());
  if (seconds > 0) {
    const days = allDays();
    const today = new Date().toLocaleDateString('sv');
    days[today] = { ...days[today], [id]: (days[today]?.[id] || 0) + Math.round(seconds) };
    writeJson(mine('days.json'), days);
  }
  return allStats();
}

// ---------- Pictures and clips ----------
const DEBUG_MEDIA = process.env.PIXELCOUCH_DEBUG && process.env.PIXELCOUCH_MEDIA;
const mediaDir = (kind) => (DEBUG_MEDIA ? path.join(DEBUG_MEDIA, kind) : path.join(app.getPath(kind === 'video' ? 'videos' : 'pictures'), 'PixelCouch'));
const MEDIA = { shot: /\.png$/i, video: /\.(mp4|webm)$/i };
function mediaFile(kind, name) {
  if (!MEDIA[kind] || typeof name !== 'string' || name !== path.basename(name) || !MEDIA[kind].test(name)) return null;
  const file = path.join(mediaDir(kind), name);
  return fs.existsSync(file) ? file : null;
}
function newMedia(kind, title, ext) {
  const dir = mediaDir(kind);
  fs.mkdirSync(dir, { recursive: true });
  const now = new Date();
  return freeName(dir, `${safeName(title)} ${now.toLocaleDateString('sv')} ${now.toLocaleTimeString('sv').replace(/:/g, '.')}`, ext);
}
function mediaList() {
  const out = [];
  for (const kind of Object.keys(MEDIA)) {
    let names = [];
    try { names = fs.readdirSync(mediaDir(kind)).filter((n) => MEDIA[kind].test(n)); } catch {}
    for (const name of names) out.push({ kind, name, time: fs.statSync(path.join(mediaDir(kind), name)).mtimeMs });
  }
  return out.sort((a, b) => b.time - a.time).slice(0, 300);
}
let clip = null; // { file, fd, size }
function endClip(keep = true) {
  if (!clip) return null;
  const { file, fd, size } = clip;
  clip = null;
  fs.closeSync(fd);
  if (keep && size) return path.basename(file);
  fs.rmSync(file, { force: true });
  return null;
}

// ---------- Own box art ----------
const coverDir = () => user('covers');
/** id -> address of the picture chosen by the player. */
function ownCovers() {
  const out = {};
  try {
    for (const n of fs.readdirSync(coverDir())) {
      const m = n.match(/^([a-f0-9]{16})\.(png|jpg|webp)$/);
      if (m) out[m[1]] = `app://cover/${n}?${Math.round(fs.statSync(path.join(coverDir(), n)).mtimeMs)}`;
    }
  } catch {}
  return out;
}
function clearCover(id) { for (const ext of ['png', 'jpg', 'webp']) fs.rmSync(path.join(coverDir(), `${id}.${ext}`), { force: true }); }
async function pickCover(id) {
  if (!GAME_ID.test(id)) return null;
  const res = await dialog.showOpenDialog(ctx.win(), { title: ctx.text('pickCover'), defaultPath: app.getPath('pictures'), properties: ['openFile'], filters: [{ name: 'PNG, JPG, WEBP', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
  if (res.canceled || !res.filePaths[0]) return null;
  const from = res.filePaths[0];
  if (fs.statSync(from).size > 20 * 1048576) return { ok: false };
  fs.mkdirSync(coverDir(), { recursive: true });
  clearCover(id);
  fs.copyFileSync(from, path.join(coverDir(), id + path.extname(from).toLowerCase().replace('.jpeg', '.jpg')));
  return { ok: true };
}

/** app://cover/… and app://media/… */
function fileFor(host, pathname) {
  const parts = decodeURIComponent(pathname.slice(1)).split('/');
  if (host === 'media') return mediaFile(parts[0], parts[1]);
  if (host === 'cover' && /^[a-f0-9]{16}\.(png|jpg|webp)$/.test(parts[0])) return path.join(coverDir(), parts[0]);
  return null;
}

// ---------- Same saves on the TV ----------
// The key is kept here and never sent to the interface.
let syncing = false;
const tv = () => (ctx.config().profile ? null : readJson(user('tv.json'), null)); // the TV shares the saves of the first profile
const tvState = () => { const t = tv(); return { on: !!t, address: t?.address || '', last: t?.last || 0 }; };
const fetchTv = (url, o) => net.fetch(url, { ...o, bypassCustomProtocolHandlers: true });
async function syncRun(skip) {
  const t = tv();
  if (!t) return { ok: false, reason: 'off' };
  if (syncing) return { ok: false, reason: 'busy' };
  syncing = true;
  try {
    const r = await sync.sync(fetchTv, app.getPath('userData'), t, GAME_ID.test(skip) ? skip : '');
    if (tv()) writeJson(user('tv.json'), { ...t, last: Date.now() });
    return { ok: true, ...r };
  } catch (err) { return { ok: false, reason: ['code', 'busy', 'tv'].includes(err.code) ? err.code : 'away' }; } finally { syncing = false; }
}
async function syncPair(address, code) {
  const a = sync.cleanAddress(address);
  if (!a || !/^\d{6}$/.test(code)) return { ok: false, reason: 'address' };
  try {
    const key = await sync.pair(fetchTv, a, code);
    // Everything as it was before the first time, in case the player wants to go back.
    const { zip, count } = saves.backup(app.getPath('userData'));
    if (count) fs.writeFileSync(user('saves-before-tv.zip'), zip);
    writeJson(user('tv.json'), { address: a, key, last: 0 });
    return await syncRun('');
  } catch (err) { console.warn('[pixelcouch] tv', err.message); return { ok: false, reason: ['code', 'old'].includes(err.code) ? err.code : 'away' }; }
}

// ---------- Achievements ----------
// Only the token of the site is kept, encrypted by Windows. The password is used once and forgotten.
const RETRO_AGENT = `PixelCouch/${app.getVersion()} (Windows)`;
const post = (url, body) => net.fetch(url, { method: 'POST', body, headers: { 'User-Agent': RETRO_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(20000) });
function account() {
  try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(mine('retro.bin')))); } catch { return null; }
}
const retroState = () => { const a = account(); return { user: a?.user || '', points: a?.points || 0 }; };
async function retroLogin(name, password) {
  if (!name || !password) return { ok: false, reason: 'login' };
  if (!safeStorage.isEncryptionAvailable()) return { ok: false, reason: 'site' };
  try {
    const a = await retro.login(post, String(name).trim(), String(password));
    fs.mkdirSync(ctx.root(), { recursive: true });
    fs.writeFileSync(mine('retro.bin'), safeStorage.encryptString(JSON.stringify(a)));
    return { ok: true, ...retroState() };
  } catch (err) { return { ok: false, reason: err.code || 'network' }; }
}
let retroGame = null; // { id, hash, list } of the game being played
async function retroOpen(romPath) {
  retroGame = null;
  const a = account();
  if (!a || !ctx.isPlayable(romPath)) return null;
  try {
    retroGame = await retro.game(post, a, romData(romPath));
    if (retroGame) sendWaiting();
    return retroGame || { id: 0, list: [] };
  } catch (err) { console.warn('[pixelcouch] achievements', err.message); return { id: 0, list: [], error: err.code || 'network' }; }
}
// Won without internet: kept and sent later.
const waitingFile = () => mine('retro-waiting.json');
async function retroAward(id) {
  const a = account();
  const item = retroGame?.list.find((x) => x.id === id);
  if (!a || !item) return false;
  item.won = true;
  try { await retro.award(post, a, id, retroGame.hash); return true; } catch (err) {
    console.warn('[pixelcouch] award', err.message);
    if (!err.code) writeJson(waitingFile(), [...readJson(waitingFile(), []), { user: a.user, id, hash: retroGame.hash }].slice(-200));
    return false;
  }
}
async function sendWaiting() {
  const a = account();
  const list = readJson(waitingFile(), []);
  if (!a || !list.length) return;
  const left = [];
  for (const w of list) {
    if (w.user !== a.user) { left.push(w); continue; }
    try { await retro.award(post, a, w.id, w.hash); } catch (err) { if (!err.code) left.push(w); }
  }
  writeJson(waitingFile(), left);
}

// ---------- Updates ----------
let updater = null;
function startUpdates() {
  if (!app.isPackaged || process.env.PIXELCOUCH_DEBUG) return;
  try { ({ autoUpdater: updater } = require('electron-updater')); } catch (err) { console.warn('[pixelcouch] updates', err.message); return; }
  updater.autoDownload = false; // only when the player asks for it
  updater.autoInstallOnAppQuit = false;
  updater.logger = null;
  updater.on('update-available', (i) => send('update', { state: 'ready', version: i.version }));
  updater.on('download-progress', (p) => send('update', { state: 'download', percent: Math.round(p.percent) }));
  updater.on('update-downloaded', () => { send('update', { state: 'install' }); setTimeout(() => updater.quitAndInstall(true, true), 1200); });
  updater.on('error', () => {});
  const check = () => updater.checkForUpdates().catch(() => {});
  setTimeout(check, 8000);
  setInterval(check, 12 * 3600 * 1000);
}
async function checkUpdate() {
  if (!updater) return { version: app.getVersion() };
  try {
    const r = await updater.checkForUpdates();
    const next = r?.updateInfo?.version;
    return { version: app.getVersion(), next: next && r.isUpdateAvailable !== false && next !== app.getVersion() ? next : '' };
  } catch { return { version: app.getVersion(), error: true }; }
}

function register(tools) {
  ctx = tools;
  const on = (name, run) => ipcMain.handle(name, (_e, ...a) => run(...a));
  on('games:add', (list) => addFiles(Array.isArray(list) ? list : []));
  on('game:patch', (rom, file) => patchGame(String(rom), file ? String(file) : ''));
  on('info:all', (list) => infoAll(Array.isArray(list) ? list : []));
  on('info:text', (title, lang) => describe(String(title), lang === 'es' ? 'es' : 'en'));
  on('stats:get', allStats);
  on('stats:add', addTime);
  on('stats:days', allDays);
  on('cover:pick', pickCover);
  on('cover:clear', (id) => { if (GAME_ID.test(id)) clearCover(id); });
  on('media:shot', (title, bytes) => { if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > MAX_FILE) return null; const f = newMedia('shot', title, '.png'); fs.writeFileSync(f, bytes); return path.basename(f); });
  on('media:clip', (title, ext) => { endClip(false); const file = newMedia('video', title, ext === 'mp4' ? '.mp4' : '.webm'); clip = { file, fd: fs.openSync(file, 'wx'), size: 0 }; return true; });
  on('media:part', (bytes) => { if (!clip || !(bytes instanceof Uint8Array) || clip.size > 2 ** 31) return false; fs.writeSync(clip.fd, bytes); clip.size += bytes.length; return true; });
  on('media:end', endClip);
  on('media:list', mediaList);
  on('media:open', (kind, name) => { const f = mediaFile(kind, name); return f ? shell.openPath(f) : ''; });
  on('media:folder', (kind) => { const dir = mediaDir(kind === 'video' ? 'video' : 'shot'); fs.mkdirSync(dir, { recursive: true }); return shell.openPath(dir); });
  on('media:trash', async (kind, name) => { const f = mediaFile(kind, name); if (f) await shell.trashItem(f); return !!f; });
  on('sync:state', tvState);
  on('sync:pair', (address, code) => syncPair(String(address), String(code)));
  on('sync:run', syncRun);
  on('sync:off', () => { fs.rmSync(user('tv.json'), { force: true }); return tvState(); });
  on('retro:state', retroState);
  on('retro:login', retroLogin);
  on('retro:logout', () => { retroGame = null; fs.rmSync(mine('retro.bin'), { force: true }); return retroState(); });
  on('retro:game', (rom) => retroOpen(String(rom)));
  on('retro:award', (id) => retroAward(Number(id)));
  on('retro:ping', () => { const a = account(); if (a && retroGame) retro.ping(post, a, retroGame.id, retroGame.hash).catch(() => {}); });
  on('update:check', checkUpdate);
  on('update:go', () => { updater?.downloadUpdate().catch(() => send('update', { state: 'error' })); });
  app.on('will-quit', () => endClip());
  startUpdates();
}

module.exports = { register, ownCovers, fileFor, romData, profileChanged: () => { stats = null; retroGame = null; } };

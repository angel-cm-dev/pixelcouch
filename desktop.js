// What makes PixelCouch a program of Windows: several folders that refresh by themselves, a profile for each person,
// shortcuts, a small window that stays on top, automatic copies, the timeline of saves and the check of the library.
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { promisify } = require('util');
const { Worker } = require('worker_threads');
const { app, dialog, ipcMain, nativeImage, screen, shell } = require('electron');
const saves = require('./backup');
const check = require('./check');

const GAME_ID = /^[a-f0-9]{16}$/;
const PROFILE_ID = /^p[a-f0-9]{8}$/;
const DEBUG = !!process.env.PIXELCOUCH_DEBUG;
const user = (...p) => path.join(app.getPath('userData'), ...p);
const readJson = (file, empty) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) || empty; } catch { return empty; } };
function writeJson(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(`${file}.tmp`, JSON.stringify(data)); fs.renameSync(`${file}.tmp`, file); }

let ctx; // { config, saveConfig, win, root, roots, isInside, isPlayable, inLibrary, extensions, games, romData, text, profileChanged }
const send = (channel, data) => { const w = ctx.win(); if (w && !w.isDestroyed()) w.webContents.send(channel, data); };

// ---------- Folders ----------
const same = (a, b) => path.normalize(a).toLowerCase().replace(/[\\/]+$/, '') === path.normalize(b).toLowerCase().replace(/[\\/]+$/, '');
async function addFolder() {
  const res = await dialog.showOpenDialog(ctx.win(), { title: ctx.text('pickFolder'), properties: ['openDirectory'], defaultPath: ctx.config().romFolder || app.getPath('desktop') });
  if (res.canceled || !res.filePaths[0]) return null;
  return putFolder(res.filePaths[0]);
}
function putFolder(dir) {
  const c = ctx.config();
  if (!c.romFolder) c.romFolder = dir;
  else if (ctx.roots().some((r) => same(r, dir) || ctx.isInside(r, dir))) return { ok: false, reason: 'same' };
  else c.folders = [...c.folders, dir];
  ctx.saveConfig();
  watch();
  return { ok: true };
}
/** Only stops looking there. Nothing is deleted. */
function dropFolder(dir) {
  const c = ctx.config();
  c.folders = c.folders.filter((d) => d !== dir);
  ctx.saveConfig();
  watch();
}
let watchers = [];
let timer = null;
function watch() {
  for (const w of watchers) w.close();
  watchers = [];
  for (const dir of ctx.roots()) {
    if (!fs.existsSync(dir)) continue;
    try {
      const w = fs.watch(dir, { recursive: true }, (_e, name) => {
        // Pictures and saves beside the games do not change the list.
        const ext = path.extname(String(name || '')).toLowerCase();
        if (name && ext && !ctx.extensions.has(ext)) return;
        if (name && /(^|[\\/])covers$/i.test(String(name))) return;
        clearTimeout(timer);
        timer = setTimeout(() => send('library:changed'), 1500); // waits for a copy to end
      });
      w.on('error', () => w.close());
      watchers.push(w);
    } catch (err) { console.warn('[pixelcouch] watch', err.message); }
  }
}

// ---------- Profiles ----------
// The first profile lives where PixelCouch always kept its data. The others have a folder of their own.
const OWN = { favorites: () => [], recents: () => [], collections: () => null, marks: () => ({}), controls: () => ({}), macros: () => ({}), gameSet: () => ({}), videoByGame: () => ({}) };
function clean(c) {
  if (!Array.isArray(c.profiles)) c.profiles = [];
  c.profiles = c.profiles.filter((p) => PROFILE_ID.test(p?.id));
  if (!c.byProfile || typeof c.byProfile !== 'object') c.byProfile = {};
  if (!c.profiles.some((p) => p.id === c.profile)) {
    if (c.profile) load(c, ''); // the one in use is gone
    c.profile = '';
  }
  if (!Array.isArray(c.folders)) c.folders = [];
  if (!Array.isArray(c.hidden)) c.hidden = [];
  c.folders = c.folders.filter((d) => typeof d === 'string' && d);
  for (const k of ['marks', 'macros', 'gameSet', 'controls']) if (!c[k] || typeof c[k] !== 'object') c[k] = {};
  return c;
}
function load(c, id) { const saved = c.byProfile[id] || {}; for (const k of Object.keys(OWN)) c[k] = saved[k] ?? OWN[k](); }
function useProfile(id) {
  const c = ctx.config();
  if (id === c.profile || (id && !c.profiles.some((p) => p.id === id))) return c;
  c.byProfile[c.profile] = Object.fromEntries(Object.keys(OWN).map((k) => [k, c[k]]));
  load(c, id);
  delete c.byProfile[id];
  c.profile = id;
  ctx.saveConfig();
  ctx.profileChanged();
  return c;
}
function addProfile(name) {
  const c = ctx.config();
  const text = String(name).trim().slice(0, 24);
  if (!text || c.profiles.length >= 11) return c;
  c.profiles = [...c.profiles, { id: `p${crypto.randomBytes(4).toString('hex')}`, name: text }];
  ctx.saveConfig();
  return c;
}
function renameProfile(id, name) {
  const c = ctx.config();
  const text = String(name).trim().slice(0, 24);
  if (!text) return c;
  if (!id) c.mainProfile = text; else c.profiles = c.profiles.map((p) => (p.id === id ? { ...p, name: text } : p));
  ctx.saveConfig();
  return c;
}
/** The saves of that person go to the recycle bin of Windows, so a mistake can be undone. */
async function removeProfile(id) {
  const c = ctx.config();
  if (!PROFILE_ID.test(id) || !c.profiles.some((p) => p.id === id)) return c;
  if (c.profile === id) useProfile('');
  const dir = user('profiles', id);
  if (fs.existsSync(dir)) await shell.trashItem(dir);
  c.profiles = c.profiles.filter((p) => p.id !== id);
  delete c.byProfile[id];
  ctx.saveConfig();
  return c;
}
const profileRoot = (c) => (c.profile ? user('profiles', c.profile) : user());

// ---------- Automatic copies ----------
const DAYS = 10;
const plainName = (s) => String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim() || 'PixelCouch';
/** Folders of this PC that a cloud service keeps in sync. */
function cloudFolders() {
  const out = [];
  const add = (name, dir) => { try { if (dir && fs.statSync(dir).isDirectory() && !out.some((o) => same(o.dir, dir))) out.push({ name, dir }); } catch {} };
  add('OneDrive', process.env.OneDriveConsumer || process.env.OneDrive);
  add('OneDrive', process.env.OneDriveCommercial);
  for (const l of 'GHIJKLMNOPQRSTUVWXYZDEF') for (const n of ['Mi unidad', 'My Drive']) add('Google Drive', `${l}:\\${n}`);
  for (const n of ['Google Drive', 'Mi unidad', 'My Drive']) add('Google Drive', path.join(os.homedir(), n));
  add('Dropbox', path.join(os.homedir(), 'Dropbox'));
  return out;
}
const copyState = () => { const s = readJson(user('auto-copy.json'), {}); return { dir: s.dir || '', last: s.last || 0, error: !!s.error }; };
let copying = null;
function copyNow() {
  const s = readJson(user('auto-copy.json'), {});
  if (!s.dir) return Promise.resolve({ ok: false, reason: 'off' });
  copying ||= new Promise((done) => {
    const c = ctx.config();
    const day = new Date().toLocaleDateString('sv');
    const people = [{ id: '', name: '' }, ...c.profiles];
    const jobs = people.map((p) => ({
      id: p.id, root: p.id ? user('profiles', p.id) : user(), dir: path.join(s.dir, 'PixelCouch'),
      prefix: `PixelCouch ${p.id ? `${plainName(p.name)} ${p.id} ` : ''}`, day, sign: s.signs?.[p.id] || '', keep: DAYS,
    }));
    let res = null;
    const w = new Worker(path.join(__dirname, 'backup-worker.js'), { workerData: { jobs } });
    w.on('message', (m) => { res = m; });
    w.on('error', (err) => console.warn('[pixelcouch] copy', err.message));
    w.on('exit', () => {
      const error = !res || res.some((r) => r.error);
      if (error) console.warn('[pixelcouch] copy', res);
      const next = readJson(user('auto-copy.json'), {});
      if (next.dir === s.dir) writeJson(user('auto-copy.json'), { ...next, last: error ? next.last || 0 : Date.now(), error, signs: Object.fromEntries((res || []).map((r) => [r.id, r.sign])) });
      done({ ok: !error, ...copyState() });
    });
  }).finally(() => { copying = null; });
  return copying;
}
async function copyTo(dir) {
  let to = dir;
  if (!to) {
    const res = await dialog.showOpenDialog(ctx.win(), { title: ctx.text('pickCopy'), properties: ['openDirectory', 'createDirectory'] });
    if (res.canceled || !res.filePaths[0]) return null;
    [to] = res.filePaths;
  } else if (!cloudFolders().some((c) => c.dir === to)) return null;
  writeJson(user('auto-copy.json'), { dir: to });
  return copyNow();
}

// ---------- Timeline: a save every few minutes, kept apart from the slots ----------
const MOMENTS = 24; // of each game
const MOMENTS_ALL = 600 * 1048576;
const momentDir = (id) => path.join(ctx.root(), 'timeline', id);
function moments(id) {
  if (!GAME_ID.test(id)) return [];
  let names = [];
  try { names = fs.readdirSync(momentDir(id)); } catch {}
  return names.filter((n) => /^\d{13}\.state$/.test(n)).map((n) => Number(n.slice(0, 13))).sort((a, b) => b - a);
}
function dropMoment(id, time) { for (const e of ['state', 'png']) fs.rmSync(path.join(momentDir(id), `${time}.${e}`), { force: true }); }
async function addMoment(id, state, png) {
  if (!GAME_ID.test(id) || !(state instanceof Uint8Array) || !state.length || state.length > 16 << 20) return false;
  const dir = momentDir(id);
  const packed = await promisify(zlib.deflate)(state, { level: 3 });
  fs.mkdirSync(dir, { recursive: true });
  const time = Date.now();
  if (png instanceof Uint8Array && png.length && png.length < 8 << 20) fs.writeFileSync(path.join(dir, `${time}.png`), png);
  fs.writeFileSync(path.join(dir, `${time}.tmp`), packed);
  fs.renameSync(path.join(dir, `${time}.tmp`), path.join(dir, `${time}.state`));
  for (const old of moments(id).slice(MOMENTS)) dropMoment(id, old);
  pruneMoments();
  return true;
}
/** The oldest ones go first when all games together take too much room. */
function pruneMoments() {
  const all = [];
  const top = path.join(ctx.root(), 'timeline');
  for (const id of fs.readdirSync(top)) for (const time of moments(id)) all.push({ id, time, size: fs.statSync(path.join(top, id, `${time}.state`)).size });
  all.sort((a, b) => b.time - a.time);
  let total = 0;
  for (const m of all) { total += m.size; if (total > MOMENTS_ALL) dropMoment(m.id, m.time); }
}
async function readMoment(id, time, kind) {
  if (!GAME_ID.test(id) || !Number.isInteger(time) || !['state', 'png'].includes(kind)) return null;
  const file = path.join(momentDir(id), `${time}.${kind}`);
  if (!fs.existsSync(file)) return null;
  const data = fs.readFileSync(file);
  return new Uint8Array(kind === 'png' ? data : await promisify(zlib.inflate)(data, { maxOutputLength: 16 << 20 }));
}

// ---------- Shortcuts ----------
// In development the program is Electron itself, which also needs to know the folder of the app.
const args = (file) => `${app.isPackaged ? '' : `"${app.getAppPath()}" `}"${file}"`;
/** An icon file for Windows made from the box art. The format allows one PNG inside. */
function icon(id, cover) {
  try {
    let img = cover && fs.existsSync(cover) ? nativeImage.createFromPath(cover) : null;
    if (!img || img.isEmpty()) return '';
    const { width, height } = img.getSize();
    const side = Math.min(width, height);
    img = img.crop({ x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side }).resize({ width: 256, height: 256, quality: 'best' });
    const png = img.toPNG();
    const head = Buffer.alloc(22);
    head.writeUInt16LE(1, 2);
    head.writeUInt16LE(1, 4);
    head.writeUInt16LE(1, 10);
    head.writeUInt16LE(32, 12);
    head.writeUInt32LE(png.length, 14);
    head.writeUInt32LE(22, 18);
    const file = user('icons', `${id}.ico`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.concat([head, png]));
    return file;
  } catch (err) { console.warn('[pixelcouch] icon', err.message); return ''; }
}
function shortcut(id) {
  const g = ctx.games().find((o) => o.id === id);
  if (!g || !ctx.isPlayable(g.path)) return false;
  const own = ['png', 'jpg'].map((e) => user('covers', `${id}.${e}`)).find((f) => fs.existsSync(f));
  const file = path.join((DEBUG && process.env.PIXELCOUCH_DESKTOP) || app.getPath('desktop'), `${plainName(g.title).replace(/[. ]+$/, '').slice(0, 90)}.lnk`);
  const ico = icon(id, own || g.cover);
  return shell.writeShortcutLink(file, 'create', {
    target: process.execPath, args: args(g.path), cwd: path.dirname(process.execPath), description: `PixelCouch · ${g.title}`.slice(0, 200),
    icon: ico || process.execPath, iconIndex: 0,
  });
}
/** Recent games in the menu of the taskbar button. Not in kids mode. */
function taskbarItems() {
  const c = ctx.config();
  if (c.kids?.on) return [];
  return c.recents.map((id) => ctx.games().find((g) => g.id === id)).filter(Boolean).slice(0, 8)
    .map((g) => ({ type: 'task', title: g.title.slice(0, 100), description: g.title.slice(0, 200), program: process.execPath, args: args(g.path), iconPath: process.execPath, iconIndex: 0 }));
}
function taskbar() {
  if (process.platform !== 'win32' || DEBUG || !app.isPackaged) return;
  try {
    // Windows refuses a list with something the player has just taken out of it.
    const gone = new Set(app.getJumpListSettings().removedItems.map((i) => i.args));
    const items = taskbarItems().filter((i) => !gone.has(i.args));
    app.setJumpList(items.length ? [{ type: 'custom', name: ctx.text('recent'), items }] : []);
  } catch (err) { console.warn('[pixelcouch] taskbar', err.message); }
}

// ---------- Small window that stays on top ----------
let before = null;
async function mini(on) {
  const w = ctx.win();
  if (on === !!before) return !!before;
  if (on) {
    if (w.isFullScreen()) { w.setFullScreen(false); await new Promise((r) => { w.once('leave-full-screen', r); setTimeout(r, 1500); }); }
    before = { max: w.isMaximized() };
    if (before.max) w.unmaximize();
    before.bounds = w.getBounds();
    const area = screen.getDisplayMatching(before.bounds).workArea;
    w.setMinimumSize(260, 220);
    w.setAlwaysOnTop(true, 'floating');
    w.setContentSize(480, 396);
    const [width, height] = w.getSize();
    w.setPosition(area.x + area.width - width - 16, area.y + area.height - height - 16);
  } else {
    const { max, bounds } = before;
    before = null;
    w.setAlwaysOnTop(false);
    w.setMinimumSize(820, 560);
    w.setBounds(bounds);
    if (max) w.maximize();
  }
  return !!before;
}

// ---------- Check of the library ----------
let checking = false;
async function checkLibrary() {
  if (checking) return null;
  checking = true;
  const out = { same: [], damaged: [], total: 0 };
  try {
    const list = ctx.games();
    const byHash = new Map();
    for (const g of list) {
      if (++out.total % 10 === 0) send('check:progress', { done: out.total, total: list.length });
      if (g.ext === 'JMA') continue; // cannot be opened here
      try {
        const rom = await ctx.romData(g.path);
        const why = check.problem(rom);
        if (why) out.damaged.push({ id: g.id, path: g.path, why });
        const h = check.hash(rom);
        byHash.set(h, [...(byHash.get(h) || []), g.path]);
      } catch (err) { out.damaged.push({ id: g.id, path: g.path, why: g.ext === 'ZIP' ? 'zip' : 'read' }); console.warn('[pixelcouch] check', g.file, err.message); }
      await new Promise(setImmediate); // the window keeps answering
    }
    out.same = [...byHash.values()].filter((l) => l.length > 1);
  } finally { checking = false; }
  return out;
}
/** To the recycle bin of Windows, only games of the library. */
async function trashGames(list) {
  let n = 0;
  for (const f of (Array.isArray(list) ? list : []).slice(0, 500)) {
    if (typeof f !== 'string' || !ctx.inLibrary(f) || !ctx.games().some((g) => g.path === f)) continue;
    try { await shell.trashItem(path.normalize(f)); n++; } catch (err) { console.warn('[pixelcouch] trash', err.message); }
  }
  return n;
}

function register(tools) {
  ctx = tools;
  const on = (name, run) => ipcMain.handle(name, (_e, ...a) => run(...a));
  on('folders:add', addFolder);
  on('folders:drop', (dir) => dropFolder(String(dir)));
  on('profile:use', (id) => useProfile(String(id)));
  on('profile:add', addProfile);
  on('profile:rename', (id, name) => renameProfile(String(id), name));
  on('profile:remove', (id) => removeProfile(String(id)));
  on('copy:state', () => ({ ...copyState(), places: cloudFolders() }));
  on('copy:to', (dir) => copyTo(dir ? String(dir) : ''));
  on('copy:now', copyNow);
  on('copy:off', () => { fs.rmSync(user('auto-copy.json'), { force: true }); });
  on('moment:add', addMoment);
  on('moment:list', (id) => moments(String(id)));
  on('moment:read', readMoment);
  on('game:shortcut', (id) => shortcut(String(id)));
  on('game:show', (file) => { if (ctx.isPlayable(file)) shell.showItemInFolder(path.normalize(file)); });
  on('game:pal', async (file) => { try { return ctx.isPlayable(file) && check.pal(await ctx.romData(file)); } catch { return false; } });
  on('games:trash', trashGames);
  on('library:check', checkLibrary);
  on('window:mini', (v) => mini(!!v));
  on('window:zoom', (f) => ctx.win().webContents.setZoomFactor(Math.min(1.5, Math.max(1, Number(f) || 1))));
  on('taskbar', taskbar);
  watch();
  setTimeout(() => { if (copyState().dir) copyNow(); }, 15000);
}

module.exports = { register, clean, profileRoot, watch, taskbarItems, putFolder };

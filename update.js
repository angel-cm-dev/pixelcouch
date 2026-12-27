// New versions of PixelCouch: finds them, tells what changed, downloads when the player says so and installs
// without losing the game. main.js passes what it needs through register(). The page is renderer/update.js.
const fs = require('fs');
const path = require('path');

const FIRST_CHECK = 6000;
const EVERY = 6 * 3600 * 1000;
const RETRY = 15 * 60 * 1000; // after a check that failed, usually without internet
const LATER = 3 * 24 * 3600 * 1000;
const PAGE = 'https://github.com/angel-cm-dev/pixelcouch/releases/latest';
const NOTES = 'https://raw.githubusercontent.com/angel-cm-dev/pixelcouch';
const notesFile = (lang) => (lang === 'es' ? 'CHANGELOG.md' : 'CHANGELOG.en.md');

// ---------- Versions and notes, without Electron so they can be tested ----------
const VERSION = /^\d+\.\d+\.\d+$/;
/** Above 0 when a is newer than b. */
function compare(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
/** The versions of a changelog after `from` and up to `to`: [{ version, date, groups: [{ title, items }] }]. */
function parseNotes(text, from, to) {
  const list = [];
  let version = null;
  let group = null;
  for (const line of String(text).split(/\r?\n/)) {
    const head = /^## \[(\d+\.\d+\.\d+)\](?:\s*\S\s*(\d{4}-\d{2}-\d{2}))?/.exec(line);
    if (head) {
      version = { version: head[1], date: head[2] || '', groups: [] };
      group = null;
      if (compare(head[1], from) > 0 && compare(head[1], to) <= 0) list.push(version);
    } else if (/^## /.test(line)) { version = null; group = null; } else if (version && /^### /.test(line)) {
      group = { title: line.slice(4).trim(), items: [] };
      version.groups.push(group);
    } else if (group && /^[-*] /.test(line)) group.items.push(line.slice(2).replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim());
    else if (group?.items.length && /^\s+\S/.test(line)) group.items[group.items.length - 1] += ` ${line.trim()}`;
  }
  return list.filter((v) => v.groups.some((g) => g.items.length)).sort((a, b) => compare(b.version, a.version));
}
/** What is remembered between sessions, with anything strange taken out. */
function cleanPrefs(p) {
  const v = (s) => (VERSION.test(s) ? s : '');
  return { check: p?.check !== false, download: p?.download === true, skip: v(p?.skip), asked: v(p?.asked), until: Number(p?.until) || 0, seen: v(p?.seen), tried: v(p?.tried) };
}
/** May the window of a new version open by itself? The button on the side is always there. */
const shouldAsk = (p, version, now) => p.skip !== version && !(p.asked === version && now < p.until);

// ---------- The updater ----------
let ctx; // { config, saveConfig, win, electron }
let updater = null;
let status = { state: 'idle' };
let cancel = null;
let stopped = false; // the player cancelled the download
let timer = null;
const prefs = () => cleanPrefs(ctx.config().updates);
function setPrefs(patch) { ctx.config().updates = { ...prefs(), ...patch }; ctx.saveConfig(); }
const now = () => ctx.electron.app.getVersion();
const full = () => ({ ...status, current: now(), skipped: status.state === 'ready' && prefs().skip === status.version, ask: status.state === 'ready' && shouldAsk(prefs(), status.version, Date.now()), prefs: { check: prefs().check, download: prefs().download } });
function set(next) {
  status = next;
  const w = ctx.win();
  if (w && !w.isDestroyed()) w.webContents.send('update', full());
}
const reason = (err) => {
  const text = `${err?.code || ''} ${err?.message || err}`;
  if (/ENOSPC/i.test(text)) return 'space';
  if (/ERR_INTERNET|ERR_NAME|ERR_NETWORK|ERR_CONNECTION|ERR_TIMED|ERR_ADDRESS|ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN/i.test(text)) return 'net';
  return 'other';
};

function plan(ms) { clearTimeout(timer); timer = setTimeout(async () => { if (prefs().check) plan((await check()) ? EVERY : RETRY); else plan(EVERY); }, ms); }

/** Asks for the latest version. Returns false when it could not be known. */
async function check() {
  if (!updater) { set({ state: 'none' }); return true; }
  if (['checking', 'download', 'downloaded', 'install'].includes(status.state)) return true;
  const before = status;
  set({ state: 'checking' });
  try {
    const r = await updater.checkForUpdates();
    const i = r?.updateInfo;
    if (!i || !VERSION.test(i.version) || compare(i.version, now()) <= 0) { set({ state: 'none' }); return true; }
    set({ state: 'ready', version: i.version, date: String(i.releaseDate || '').slice(0, 10), size: Number(i.files?.[0]?.size) || 0 });
    if (prefs().download && prefs().skip !== i.version) download();
    return true;
  } catch (err) {
    console.warn('[pixelcouch] updates', err?.message);
    // A version already found stays offered even if the next check fails.
    set(before.state === 'ready' ? before : { state: 'error', where: 'check', why: reason(err) });
    return false;
  }
}

async function download() {
  if (!updater || !status.version || !['ready', 'error'].includes(status.state)) return;
  const { version, size, date } = status;
  const about = { version, size, date };
  stopped = false;
  set({ state: 'download', ...about, percent: 0, done: 0, speed: 0 });
  try {
    const { CancellationToken } = ctx.electron.updater();
    cancel = new CancellationToken();
    await updater.downloadUpdate(cancel);
    set({ state: 'downloaded', ...about });
  } catch (err) {
    if (!stopped) console.warn('[pixelcouch] updates', err?.message);
    set(stopped ? { state: 'ready', ...about } : { state: 'error', where: 'download', why: reason(err), ...about });
  } finally { cancel = null; }
}
function stop() { if (!cancel) return; stopped = true; cancel.cancel(); }

/** Saves an open game, closes, installs in silence and opens again. */
async function install() {
  if (!updater || status.state !== 'downloaded') return;
  const about = { version: status.version, size: status.size, date: status.date };
  set({ state: 'install', ...about });
  const { ipcMain } = ctx.electron;
  await new Promise((done) => {
    const w = ctx.win();
    const end = () => { clearTimeout(limit); ipcMain.removeListener('window:saved', end); done(); };
    const limit = setTimeout(end, 4000);
    ipcMain.once('window:saved', end);
    if (w && !w.isDestroyed()) w.webContents.send('window:closing'); else end();
  });
  setPrefs({ tried: about.version });
  await new Promise((r) => setTimeout(r, 900)); // time to read what is going on
  updater.quitAndInstall(true, true);
}

// ---------- What changed ----------
async function notes(lang) {
  if (!VERSION.test(status.version || '')) return [];
  try {
    const r = await ctx.electron.net.fetch(`${NOTES}/v${status.version}/${notesFile(lang)}`, { signal: AbortSignal.timeout(10000) });
    return r.ok ? parseNotes(await r.text(), now(), status.version) : [];
  } catch { return []; }
}
const ownNotes = (lang, from) => { try { return parseNotes(fs.readFileSync(path.join(__dirname, notesFile(lang)), 'utf8'), from, now()); } catch { return []; } };
/** Notes of the version in use, and of the ones jumped over. */
function news(lang) {
  const { seen } = prefs();
  const mine = ownNotes(lang, '0.0.0');
  const list = seen && compare(seen, now()) < 0 ? mine.filter((v) => compare(v.version, seen) > 0) : mine.filter((v) => v.version === now());
  return { version: now(), fresh: seen !== now(), list };
}

function register(tools) {
  ctx = { ...tools, electron: tools.electron || { ...require('electron'), updater: () => require('electron-updater') } };
  const { app, ipcMain, shell } = ctx.electron;
  const on = (name, run) => ipcMain.handle(name, (_e, ...a) => run(...a));
  const first = prefs();
  // Someone who starts with this version has nothing new to read.
  if (!first.seen && !ctx.config().romFolder) setPrefs({ seen: now() });
  // The installer ran but this is still the old version.
  if (first.tried) {
    if (compare(first.tried, now()) > 0) status = { state: 'error', where: 'install', why: 'other', version: first.tried };
    setPrefs({ tried: '' });
  }
  on('update:state', full);
  on('update:check', async () => { await check(); return full(); });
  on('update:go', () => { download(); });
  on('update:stop', stop);
  on('update:install', install);
  on('update:later', () => { if (status.version) setPrefs({ asked: status.version, until: Date.now() + LATER }); });
  on('update:skip', () => { if (status.version) setPrefs({ skip: status.version }); set(status); });
  on('update:prefs', (p) => {
    const next = {};
    for (const k of ['check', 'download']) if (typeof p?.[k] === 'boolean') next[k] = p[k];
    setPrefs(next);
    if (next.download && status.state === 'ready') download();
    return full();
  });
  on('update:notes', (lang) => notes(lang));
  on('update:news', (lang) => news(lang));
  on('update:seen', () => setPrefs({ seen: now(), skip: '', asked: '', until: 0 }));
  on('update:page', () => shell.openExternal(PAGE));

  const debug = !!process.env.PIXELCOUCH_DEBUG;
  if (debug ? !process.env.PIXELCOUCH_UPDATES : !app.isPackaged) return;
  try { updater = ctx.electron.updater().autoUpdater; } catch (err) { console.warn('[pixelcouch] updates', err.message); return; }
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = true; // what is already downloaded goes in when PixelCouch closes
  updater.logger = null;
  updater.on('download-progress', (p) => {
    if (status.state !== 'download' || stopped) return;
    set({ ...status, percent: Math.min(100, Math.floor(p.percent)), done: p.transferred, total: p.total, speed: p.bytesPerSecond });
  });
  updater.on('error', (err) => { if (status.state === 'install') { setPrefs({ tried: '' }); set({ ...status, state: 'error', where: 'install', why: reason(err) }); } });
  // Never start installing while Windows is turning off: it would be cut in half.
  app.on('browser-window-created', (_e, w) => w.on('session-end', () => { updater.autoInstallOnAppQuit = false; }));
  plan(FIRST_CHECK);
}

module.exports = { register, compare, parseNotes, cleanPrefs, shouldAsk, reason };

// Same saves on the PC and the TV. The PC asks the TV (while PixelCouch is open there) what it has;
// for each file the newest one wins, and a replaced slot goes to the trash of that device.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { keepReplaced, SAFE } = require('./backup');

const KINDS = ['saves', 'states', 'shots', 'cheats'];
const hashes = new Map(); // file -> { stamp, hash }
function hashOf(file, st) {
  const stamp = `${st.size}:${st.mtimeMs}`;
  const known = hashes.get(file);
  if (known?.stamp === stamp) return known.hash;
  const hash = crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
  hashes.set(file, { stamp, hash });
  return hash;
}
/** name -> { time, hash } */
function local(root) {
  const out = {};
  for (const kind of KINDS) {
    let names = [];
    try { names = fs.readdirSync(path.join(root, kind)); } catch {}
    for (const n of names) {
      const name = `${kind}/${n}`;
      if (!SAFE.test(name)) continue;
      const file = path.join(root, kind, n);
      const st = fs.statSync(file);
      if (st.size) out[name] = { time: Math.floor(st.mtimeMs), hash: hashOf(file, st) };
    }
  }
  return out;
}
/** What to bring and what to send. skip = id of a game being played. */
function plan(mine, theirs, skip = '') {
  const get = [];
  const put = [];
  for (const name of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    if (!SAFE.test(name) || (skip && name.includes(skip))) continue;
    const a = mine[name];
    const b = theirs[name];
    if (a && b && a.hash === b.hash) continue;
    if (!a || (b && b.time > a.time)) get.push(name); else put.push(name);
  }
  return { get, put };
}
function write(root, name, data, time) {
  const [kind, file] = name.split('/');
  const to = path.join(root, kind, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (kind === 'states') keepReplaced(root, file.slice(0, -6));
  // A replaced in-game save has no slot of its own, so the last one is kept beside it.
  if (kind === 'saves' && fs.existsSync(to)) { const old = path.join(root, 'trash', file); fs.mkdirSync(path.dirname(old), { recursive: true }); fs.copyFileSync(to, old); }
  fs.writeFileSync(`${to}.tmp`, data);
  fs.utimesSync(`${to}.tmp`, time / 1000, time / 1000);
  fs.renameSync(`${to}.tmp`, to);
}

const ADDRESS = /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))(\.\d{1,3}){2,3}(:\d{2,5})?$/;
/** Only addresses of a home network. */
function cleanAddress(text) {
  const a = String(text || '').trim().replace(/^http:\/\//, '').replace(/\/.*$/, '');
  if (!ADDRESS.test(a) || a.split(':')[0].split('.').length !== 4) return '';
  return a.includes(':') ? a : `${a}:8080`;
}
async function ask(fetch, address, headers, body, ms = 20000) {
  const res = await fetch(`http://${address}/`, { method: 'POST', headers, body: body || ' ', signal: AbortSignal.timeout(ms) });
  if (res.status === 403) throw Object.assign(new Error('code'), { code: 'code' });
  if (!res.ok) throw Object.assign(new Error(`tv ${res.status}`), { code: res.status === 409 ? 'busy' : 'tv' });
  return res;
}
/** Asks the TV for a lasting key, with the code shown on its screen. */
async function pair(fetch, address, code) {
  const key = (await (await ask(fetch, address, { 'X-Code': code, 'X-Do': 'pair' }, null, 6000)).text()).trim();
  if (!/^[a-f0-9]{32}$/.test(key)) throw Object.assign(new Error('old'), { code: 'old' });
  return key;
}
async function sync(fetch, root, { address, key }, skip) {
  const theirs = await (await ask(fetch, address, { 'X-Key': key, 'X-Do': 'list' }, null, 15000)).json();
  const todo = plan(local(root), theirs, skip);
  let got = 0;
  let sent = 0;
  for (const name of todo.get) {
    const data = Buffer.from(await (await ask(fetch, address, { 'X-Key': key, 'X-Do': 'get', 'X-Name': name })).arrayBuffer());
    if (!data.length || data.length > 8 * 1048576) continue;
    if (crypto.createHash('sha1').update(data).digest('hex') !== theirs[name].hash) continue; // cut on the way
    write(root, name, data, theirs[name].time);
    got++;
  }
  for (const name of todo.put) {
    const file = path.join(root, name);
    const time = Math.floor(fs.statSync(file).mtimeMs);
    await ask(fetch, address, { 'X-Key': key, 'X-Do': 'put', 'X-Name': name, 'X-Time': String(time) }, fs.readFileSync(file));
    sent++;
  }
  return { got, sent };
}

module.exports = { local, plan, write, cleanAddress, pair, sync };

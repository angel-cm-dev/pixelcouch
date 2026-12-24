// Saves: trash for overwritten slots, and one zip with everything (same layout as the Android app).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SAFE = /^(saves\/[a-f0-9]{16}\.srm|states\/[a-f0-9]{16}-(auto|[1-8])\.state|shots\/[a-f0-9]{16}-(auto|[1-8])\.png|cheats\/[a-f0-9]{16}\.json)$/;
// Only of the PC: the TV leaves them out.
const EXTRA = /^(notes\/[a-f0-9]{16}(\.json|-\d{13}\.jpg)|runs\/[a-f0-9]{16}(\.json|-\d{13}\.(state|png)))$/;
const mine = (name) => SAFE.test(name) || EXTRA.test(name);
const KINDS = ['saves', 'states', 'shots', 'cheats', 'notes', 'runs'];
const KEEP = 8;

// ---- Trash ----
const TRASH_NAME = /^([a-f0-9]{16})-([1-8])-(\d{10,16})$/;
function trashList(root, id) {
  let names = [];
  try { names = fs.readdirSync(path.join(root, 'trash')); } catch {}
  return names
    .filter((n) => n.endsWith('.state'))
    .map((n) => n.slice(0, -6))
    .map((name) => ({ name, m: name.match(TRASH_NAME) }))
    .filter((x) => x.m && x.m[1] === id)
    .map((x) => ({ name: x.name, slot: x.m[2], time: Number(x.m[3]) }))
    .sort((a, b) => b.time - a.time);
}
/** Keeps what a save is about to replace. key = "id-slot". */
function keepReplaced(root, key) {
  const state = path.join(root, 'states', `${key}.state`);
  if (!/^[a-f0-9]{16}-[1-8]$/.test(key) || !fs.existsSync(state)) return;
  const dir = path.join(root, 'trash');
  fs.mkdirSync(dir, { recursive: true });
  const name = `${key}-${Math.round(fs.statSync(state).mtimeMs)}`;
  fs.copyFileSync(state, path.join(dir, `${name}.state`));
  const shot = path.join(root, 'shots', `${key}.png`);
  if (fs.existsSync(shot)) fs.copyFileSync(shot, path.join(dir, `${name}.png`));
  for (const old of trashList(root, key.slice(0, 16)).slice(KEEP)) {
    for (const ext of ['.state', '.png']) fs.rmSync(path.join(dir, old.name + ext), { force: true });
  }
}
function trashRead(root, name, ext) {
  if (!TRASH_NAME.test(name) || !['state', 'png'].includes(ext)) return null;
  const file = path.join(root, 'trash', `${name}.${ext}`);
  return fs.existsSync(file) ? new Uint8Array(fs.readFileSync(file)) : null;
}

// ---- Zip (no libraries: plain local headers, deflate, central directory) ----
function makeZip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of files) {
    const n = Buffer.from(name, 'utf8');
    const packed = zlib.deflateRawSync(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(0x800, 6);
    head.writeUInt16LE(8, 8);
    head.writeUInt16LE(0x21, 12); // 1980-01-01
    head.writeUInt32LE(zlib.crc32(data), 14);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(n.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    head.copy(dir, 6, 4, 30);
    dir.writeUInt32LE(offset, 42);
    central.push(dir, n);
    parts.push(head, n, packed);
    offset += 30 + n.length + packed.length;
  }
  const size = central.reduce((a, b) => a + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}
/** accept(name) chooses the files; without it, only saves with known names, never a path out of the folder. */
function readZip(buf, accept = mine, maxFile = 4 << 20) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  const count = Math.min(buf.readUInt16LE(end + 10), 5000);
  let at = buf.readUInt32LE(end + 16);
  const out = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error('damaged zip');
    const method = buf.readUInt16LE(at + 10);
    const crc = buf.readUInt32LE(at + 16);
    const packed = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
    const local = buf.readUInt32LE(at + 42);
    at += 46 + nameLen + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    if (!accept(name)) continue;
    const from = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(from, from + packed);
    const data = method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: maxFile }) : Buffer.from(raw);
    total += data.length;
    if (total > 400 * 1048576) throw new Error('backup too large');
    if (zlib.crc32(data) !== crc) throw new Error('damaged zip');
    out.push({ name, data });
  }
  return out;
}
function backup(root) {
  const files = [];
  for (const kind of KINDS) {
    let names = [];
    try { names = fs.readdirSync(path.join(root, kind)); } catch {}
    for (const n of names) {
      const name = `${kind}/${n}`;
      if (mine(name)) files.push({ name, data: fs.readFileSync(path.join(root, kind, n)) });
    }
  }
  return { zip: makeZip(files), count: files.length };
}
/** Everything is checked before the first file is written. Replaced slots go to the trash. */
function restore(root, buf) {
  const files = readZip(buf);
  for (const { name, data } of files) {
    const [kind, file] = name.split('/');
    if (kind === 'states') keepReplaced(root, file.slice(0, -6));
    const to = path.join(root, kind, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(`${to}.tmp`, data);
    fs.renameSync(`${to}.tmp`, to);
  }
  return files.length;
}

module.exports = { SAFE, KINDS, trashList, keepReplaced, trashRead, backup, restore, makeZip, readZip };

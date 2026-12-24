// Applies translation and hack patches (.ips, .ups, .bps) to a copy of a game. The original is never changed.
const zlib = require('zlib');

const MAX = 16 * 1048576;
const has = (buf, text) => buf.subarray(0, text.length).toString('latin1') === text;
const fail = (code) => { throw Object.assign(new Error(code), { code }); };

function reader(p, at) {
  return {
    get at() { return at; },
    byte() { if (at >= p.length) fail('damaged'); return p[at++]; },
    /** Variable length number of UPS and BPS. */
    number() {
      let out = 0;
      let shift = 1;
      for (;;) {
        const x = this.byte();
        out += (x & 0x7f) * shift;
        if (x & 0x80) return out;
        shift *= 128;
        out += shift;
        if (out > MAX * 8) fail('damaged');
      }
    },
  };
}

function ips(rom, p) {
  let out = Buffer.alloc(MAX);
  rom.copy(out);
  let size = rom.length;
  let at = 5;
  for (;;) {
    if (at + 3 > p.length) fail('damaged');
    if (p.toString('latin1', at, at + 3) === 'EOF') { at += 3; break; }
    if (at + 5 > p.length) fail('damaged');
    const to = p.readUIntBE(at, 3);
    let n = p.readUInt16BE(at + 3);
    at += 5;
    if (n) {
      if (at + n > p.length || to + n > MAX) fail('damaged');
      p.copy(out, to, at, at + n);
      at += n;
    } else { // the same byte many times
      if (at + 3 > p.length) fail('damaged');
      n = p.readUInt16BE(at);
      if (to + n > MAX) fail('damaged');
      out.fill(p[at + 2], to, to + n);
      at += 3;
    }
    size = Math.max(size, to + n);
  }
  if (p.length - at === 3) size = Math.min(size, p.readUIntBE(at, 3)); // some patches also shorten the game
  out = out.subarray(0, size);
  return Buffer.from(out);
}

function checked(p) { if (p.length < 16 || zlib.crc32(p.subarray(0, p.length - 4)) !== p.readUInt32LE(p.length - 4)) fail('damaged'); }

function ups(rom, p) {
  checked(p);
  const r = reader(p, 4);
  const a = r.number();
  const b = r.number();
  const crcA = p.readUInt32LE(p.length - 12);
  const crcB = p.readUInt32LE(p.length - 8);
  const mine = zlib.crc32(rom);
  const back = mine === crcB && rom.length === b; // the same patch also undoes itself
  if (!back && (mine !== crcA || rom.length !== a)) fail('other-game');
  const size = back ? a : b;
  if (size > MAX) fail('damaged');
  const out = Buffer.alloc(size);
  rom.copy(out, 0, 0, Math.min(rom.length, size));
  let to = 0;
  while (r.at < p.length - 12) {
    to += r.number();
    for (;;) {
      const x = r.byte();
      if (to < size) out[to] ^= x;
      to++;
      if (!x) break;
    }
  }
  if (zlib.crc32(out) !== (back ? crcA : crcB)) fail('other-game');
  return out;
}

function bps(rom, p) {
  checked(p);
  const r = reader(p, 4);
  const a = r.number();
  const size = r.number();
  const meta = r.number();
  if (rom.length !== a || zlib.crc32(rom) !== p.readUInt32LE(p.length - 12)) fail('other-game');
  if (size > MAX) fail('damaged');
  for (let i = 0; i < meta; i++) r.byte();
  const out = Buffer.alloc(size);
  const signed = () => { const n = r.number(); return (n % 2 ? -1 : 1) * Math.floor(n / 2); };
  let to = 0;
  let from = 0;
  let copy = 0;
  while (r.at < p.length - 12) {
    const n = r.number();
    const kind = n % 4;
    let len = Math.floor(n / 4) + 1;
    if (to + len > size) fail('damaged');
    if (kind === 0) for (; len--; to++) out[to] = rom[to];
    else if (kind === 1) for (; len--;) out[to++] = r.byte();
    else if (kind === 2) { from += signed(); if (from < 0 || from + len > rom.length) fail('damaged'); for (; len--;) out[to++] = rom[from++]; }
    else { copy += signed(); if (copy < 0 || copy >= to) fail('damaged'); for (; len--;) out[to++] = out[copy++]; }
  }
  if (zlib.crc32(out) !== p.readUInt32LE(p.length - 8)) fail('other-game');
  return out;
}

const KINDS = { PATCH: ips, UPS1: ups, BPS1: bps };
/** Throws an error with code "not-a-patch", "damaged" or "other-game". */
function apply(rom, patch) {
  const kind = Object.keys(KINDS).find((k) => has(patch, k));
  if (!kind) fail('not-a-patch');
  const head = rom.length % 1024 === 512 ? 512 : 0; // some copies carry an extra header of 512 bytes
  if (kind === 'PATCH') return ips(rom, patch);
  try { return KINDS[kind](rom, patch); } catch (err) {
    if (err.code !== 'other-game') throw err;
    return head ? KINDS[kind](rom.subarray(512), patch) : KINDS[kind](Buffer.concat([Buffer.alloc(512), rom]), patch);
  }
}

module.exports = { apply };

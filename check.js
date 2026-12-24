// Looks inside a game file: is it whole, and is it the same as another one? No Electron here, so it can be tested.
const crypto = require('crypto');

/** The game without the extra 512 bytes some old copies carry. */
const body = (rom) => (rom.length % 1024 === 512 ? rom.subarray(512) : rom);
const hash = (rom) => crypto.createHash('sha1').update(body(rom)).digest('hex');

/** Where the game describes itself: { at, size } or null. */
function header(rom) {
  let best = null;
  for (const at of [0x7fc0, 0xffc0, 0x40ffc0]) {
    if (at + 64 > rom.length) continue;
    const sum = rom.readUInt16LE(at + 0x1e);
    const other = rom.readUInt16LE(at + 0x1c);
    const start = rom.readUInt16LE(at + 0x3c);
    const text = rom.subarray(at, at + 21).every((c) => c >= 0x20);
    const power = rom[at + 0x17];
    const score = ((sum ^ other) === 0xffff ? 3 : 0) + (start >= 0x8000 ? 1 : 0) + (text ? 1 : 0) + (power >= 7 && power <= 13 ? 1 : 0);
    if (score >= 3 && (!best || score > best.score)) best = { at, score, size: power >= 7 && power <= 13 ? 1024 << power : 0 };
  }
  return best;
}
/**
 * '' when it looks fine, or why it may be damaged. The checksum alone is not used:
 * translations and hacks change it and work well.
 */
function problem(file) {
  let rom = body(file);
  // A file cut short can still carry the 512 extra bytes, but its size no longer tells.
  if (rom === file && file.length % 1024 && !header(rom) && header(file.subarray(512))) rom = file.subarray(512);
  if (rom.length < 32768) return 'short';
  if (rom.every((b) => b === rom[0])) return 'empty';
  const h = header(rom);
  if (!h) return 'header';
  // The size written inside is rounded up, never to double or more.
  if (h.size && rom.length <= h.size / 2) return 'short';
  return '';
}

/** Made for the TVs of Europe, at 50 pictures a second. The emulator decides it with the same byte. */
function pal(file) {
  const rom = body(file);
  const h = header(rom);
  const country = h ? rom[h.at + 0x19] : 0;
  return country >= 2 && country <= 12;
}

module.exports = { hash, header, problem, pal };

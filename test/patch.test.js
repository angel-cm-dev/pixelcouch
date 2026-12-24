const test = require('node:test');
const assert = require('node:assert');
const zlib = require('zlib');
const { apply } = require('../patch.js');

const rom = Buffer.from(Array.from({ length: 2048 }, (_, i) => (i * 31) & 255));
const crc = (b) => { const x = Buffer.alloc(4); x.writeUInt32LE(zlib.crc32(b)); return x; };
const num = (n) => { const out = []; for (;;) { const x = n & 127; n >>= 7; if (!n) { out.push(x | 128); return Buffer.from(out); } out.push(x); n--; } };
const sealed = (parts) => { const b = Buffer.concat(parts); return Buffer.concat([b, crc(b)]); };

test('ips: changes, repeats, grows and shortens', () => {
  const p = Buffer.concat([Buffer.from('PATCH'), Buffer.from([0, 0, 4, 0, 2, 9, 8]), Buffer.from([0, 8, 0, 0, 0, 0, 3, 7]), Buffer.from('EOF')]);
  const out = apply(rom, p);
  assert.equal(out.length, 2051);
  assert.deepEqual([...out.subarray(4, 6)], [9, 8]);
  assert.deepEqual([...out.subarray(2048)], [7, 7, 7]);
  assert.equal(apply(rom, Buffer.concat([p, Buffer.from([0, 4, 0])])).length, 1024);
  assert.equal(rom[4], 124); // the original stays the same
});
const want = Buffer.from(rom); want[100] = 1; want[101] = 2;
const bps = sealed([Buffer.from('BPS1'), num(2048), num(2048), num(0), num((100 - 1) * 4), num((2 - 1) * 4 + 1), Buffer.from([1, 2]), num((1946 - 1) * 4 + 2), num(102 * 2), crc(rom), crc(want)]);
const ups = sealed([Buffer.from('UPS1'), num(2048), num(2048), num(100), Buffer.from([rom[100] ^ 1, rom[101] ^ 2, 0]), crc(rom), crc(want)]);
test('bps and ups', () => { for (const p of [bps, ups]) assert.ok(apply(rom, p).equals(want)); });
test('a copy with the extra header also works', () => { assert.ok(apply(Buffer.concat([Buffer.alloc(512), rom]), bps).equals(want)); });
test('refuses another game, damaged and unknown files', () => {
  const other = Buffer.from(rom); other[0] ^= 1;
  assert.throws(() => apply(other, bps), { code: 'other-game' });
  const cut = Buffer.from(bps); cut[20] ^= 1;
  assert.throws(() => apply(rom, cut), { code: 'damaged' });
  assert.throws(() => apply(rom, Buffer.from('hello world 1234')), { code: 'not-a-patch' });
});

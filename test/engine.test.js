const test = require('node:test');
const assert = require('node:assert');
const e = require('../renderer/engine.js');

test('the fingerprint is the usual FNV-1a one', () => {
  assert.equal(e.print(new Uint8Array(16), 0), [...Array(16)].reduce((v) => Math.imul(v, 0x01000193), 0x811c9dc5) >>> 0);
});

test('the strong help is only for a crowd inside a level', () => {
  const ram = new Uint8Array(0x2000);
  const now = () => e.crowded((a) => ram[a]);
  ram[0x100] = 20;
  ram.fill(8, 0x14c8, 0x14c8 + 8);
  assert.equal(now(), false); // eight enemies
  ram[0x14c8 + 11] = 1;
  assert.equal(now(), true);
  ram[0x1dfb] = 3; // a song is about to change
  assert.equal(now(), false);
  ram[0x1dfb] = 0;
  ram[0x100] = 14; // the map
  assert.equal(now(), false);
});

test('other games, empty files and missing files are not Mario World', () => {
  assert.equal(e.isMarioWorld(null), false);
  assert.equal(e.isMarioWorld(new Uint8Array(100)), false);
  assert.equal(e.isMarioWorld(new Uint8Array(0x80000)), false);
  assert.equal(e.isMarioWorld(new Uint8Array(0x80200).fill(7)), false);
});

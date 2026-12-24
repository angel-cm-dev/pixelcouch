const test = require('node:test');
const assert = require('node:assert');
const c = require('../covers.js');

const names = ['Axelay (USA)', 'Axelay (Japan)', 'BioMetal (USA)', 'Breath of Fire II (USA)', 'Breath of Fire (USA)', 'Super Bomberman (USA)', 'Super Bomberman 2 (USA)', 'Asterix _ Obelix (Europe)', 'Super Mario World (USA)'];
const match = c.buildMatcher(names);

test('finds the right cover', () => {
  assert.equal(match('Axelay'), 'Axelay (USA)');
  assert.equal(match('Bio Metal'), 'BioMetal (USA)');
  assert.equal(match('Breath of Fire 2'), 'Breath of Fire II (USA)');
  assert.equal(match('Super Mario World - Brutal Mario'), 'Super Mario World (USA)');
  assert.equal(match('Super Bomberman 1'), 'Super Bomberman (USA)');
});
test('reads the name inside a game, with or without the 512 byte header', () => {
  const rom = Buffer.alloc(65536);
  rom.write('AXELAY               ', 0x7fc0, 'latin1');
  rom.writeUInt16LE(0x1234, 0x7fdc);
  rom.writeUInt16LE(0xedcb, 0x7fde);
  assert.equal(c.insideTitle(rom), 'AXELAY');
  assert.equal(c.insideTitle(Buffer.concat([Buffer.alloc(512), rom])), 'AXELAY');
  assert.equal(c.insideTitle(Buffer.alloc(65536)), '');
});
test('never takes another number of the series', () => {
  assert.equal(match('Breath of Fire 3'), null);
  assert.equal(match('Super Bomberman 5'), null);
});
test('follows a file that only names another one', async () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2]);
  const body = (b) => ({ ok: true, arrayBuffer: async () => b });
  const get = async (u) => (u.includes('Real') ? body(png) : body(Buffer.from('Real (USA).png')));
  assert.deepEqual(await c.download(get, 'Link'), png);
  assert.equal(await c.download(async () => body(Buffer.from('../../x.png')), 'Link'), null);
  assert.equal(await c.download(async () => ({ ok: false }), 'Link'), null);
});

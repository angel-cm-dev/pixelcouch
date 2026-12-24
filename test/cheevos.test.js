const test = require('node:test');
const assert = require('node:assert');
const { Trigger, findRam } = require('../renderer/cheevos.js');

function game(rule, ram) {
  const t = new Trigger(rule);
  return { t, step(change = {}) { Object.assign(ram, change); return t.frame((a) => ram[a] ?? 0); } };
}
test('wins once, only after having been false', () => {
  const g = game('0xH0001=5', [0, 5]);
  assert.equal(g.step(), false); // already true when the game started
  assert.equal(g.step({ 1: 4 }), false);
  assert.equal(g.step({ 1: 5 }), true);
  assert.equal(g.step(), false);
});
test('previous values, sums and addresses', () => {
  assert.equal(game('d0xH0000=1_0xH0000=2', [1]).step(), false);
  const d = game('d0xH0000=1_0xH0000=2', [0]);
  d.step(); d.step({ 0: 1 });
  assert.equal(d.step({ 0: 2 }), true);
  const a = game('A:0xH0000_0xH0001=9', [4, 4]);
  a.step();
  assert.equal(a.step({ 1: 5 }), true);
  const i = game('I:0xH0000_0xH0001=7', [2, 0, 0, 0]);
  i.step();
  assert.equal(i.step({ 3: 7 }), true);
});
test('hit counts, pause and reset', () => {
  const g = game('0xH0000=1.3._P:0xH0001=1_R:0xH0002=1', [1, 0, 0]);
  g.step(); g.step({ 1: 1 }); g.step(); // paused: does not count
  assert.equal(g.step({ 1: 0 }), false);
  g.step({ 2: 1 });
  g.step({ 2: 0 }); g.step();
  assert.equal(g.step(), true);
});
test('a rule it does not know is refused', () => {
  assert.throws(() => new Trigger('fF1234=f1.5'));
  assert.throws(() => new Trigger('X:0xH0000=1'));
});
test('finds the memory of the console inside the core', () => {
  const ram = new Uint8Array(131072).map((_, i) => (i * 7919) >> 5);
  const heap = new Uint8Array(400000);
  heap.set(ram, 200001);
  const tag = new TextEncoder().encode('RAM:131072:');
  const state = new Uint8Array(50 + tag.length + ram.length);
  state.set(tag, 50); state.set(ram, 50 + tag.length);
  assert.deepEqual(findRam(heap, state, 0, 0), [200001]);
  heap.set(ram, 20);
  assert.deepEqual(findRam(heap, state, 0, 0), [20, 200001]);
});

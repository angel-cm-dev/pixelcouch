const test = require('node:test');
const assert = require('node:assert');
const k = require('../renderer/keys.js');

test('damaged settings fall back to the usual controls', () => {
  assert.deepEqual(k.clean(null), k.defaults());
  assert.deepEqual(k.clean([{ key: 'x', pad: [1] }, null]), k.defaults());
});

test('a repeated key is swapped, never lost', () => {
  const n = k.setKey(null, 0, 0, { code: 90, name: 'Z' }); // A takes the key of B
  assert.equal(n[0].key[0].code, 90);
  assert.equal(n[0].key[1].code, 65);
});

test('no key or controller button does two things', () => {
  for (const p of k.defaults()) for (const list of [p.key.filter(Boolean).map((o) => o.code), p.pad.flat()]) assert.equal(new Set(list).size, list.length);
  const letters = Object.fromEntries(k.BUTTONS.map((b, i) => [b.name, String.fromCharCode(k.defaults()[0].key[i].code)]));
  assert.equal(letters.A, 'A');
  assert.equal(letters.X, 'X');
});

test('the usual keys of before are renewed, chosen ones stay', () => {
  const before = k.defaults();
  before[0].key = [90, 88, 65, 83, 81, 69, 86, 13, 38, 40, 37, 39].map((code) => ({ code, name: '' }));
  assert.deepEqual(k.renew(before), k.defaults());
  before[0].key[0] = { code: 74, name: 'j' };
  assert.equal(k.renew(before)[0].key[1].code, 88);
  assert.equal(k.renew(null), null);
});

test('keys used by PixelCouch are refused', () => {
  for (const code of [27, 32, 8, 116, 119, 122]) assert.equal(k.setKey(null, 0, 0, { code, name: '' }), null);
});

test('a repeated controller button is swapped', () => {
  const n = k.setPad(null, 0, 0, 'BUTTON_2');
  assert.deepEqual(n[0].pad[0], ['BUTTON_2']);
  assert.deepEqual(n[0].pad[1], ['BUTTON_1']);
  assert.deepEqual(n[1].pad, k.defaults()[1].pad);
});

test('reads buttons and sticks', () => {
  const gp = { buttons: [{ pressed: true }, { pressed: false }], axes: [0, -0.9] };
  assert.deepEqual(k.pressed(gp), ['BUTTON_1', 'LEFT_STICK_Y:-1']);
});

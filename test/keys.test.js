const test = require('node:test');
const assert = require('node:assert');
const k = require('../renderer/keys.js');

test('damaged settings fall back to the usual controls', () => {
  assert.deepEqual(k.clean(null), k.defaults());
  assert.deepEqual(k.clean([{ key: 'x', pad: [1] }, null]), k.defaults());
});

test('a repeated key is swapped, never lost', () => {
  const n = k.setKey(null, 0, 0, { code: 88, name: 'X' }); // A takes the key of B
  assert.equal(n[0].key[0].code, 88);
  assert.equal(n[0].key[1].code, 90);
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

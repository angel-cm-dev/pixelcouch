const test = require('node:test');
const assert = require('node:assert');
const { normalizeCode, parseFile, clean } = require('../renderer/cheats.js');

test('accepts Game Genie and Pro Action Replay codes', () => {
  assert.equal(normalizeCode('dd62-6d07'), 'DD62-6D07');
  assert.equal(normalizeCode('7e0019:05'), '7E001905');
  assert.equal(normalizeCode('7E0019=05 + 7E001A05'), '7E001905+7E001A05');
});

test('rejects wrong codes', () => {
  for (const bad of ['', 'hello', '7E00190', 'DD62-6D0', '7E001905+XX']) assert.equal(normalizeCode(bad), '');
});

test('imports RetroArch files, all switched off', () => {
  const list = parseFile('cheats = 2\r\ncheat0_desc = "Lives"\r\ncheat0_code = "7E001905"\r\ncheat0_enable = true\r\ncheat1_desc = "Bad"\r\ncheat1_code = "nope"');
  assert.deepEqual(list, [{ name: 'Lives', code: '7E001905', on: false }]);
});

test('imports plain text and skips repeated codes', () => {
  assert.deepEqual(parseFile('Lives = 7E0019:05\nAgain = 7E001905\nnotes'), [{ name: 'Lives', code: '7E001905', on: false }]);
});

test('survives damaged data', () => {
  assert.deepEqual(clean(null), []);
  assert.deepEqual(clean([null, 3, {}]), []);
});

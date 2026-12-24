const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const check = require('../check');
const macros = require('../renderer/macros');
const { summary, monday } = require('../renderer/stats');
const { run } = require('../backup-worker');

function rom(size = 1 << 19) {
  const b = Buffer.alloc(size);
  for (let i = 0; i < size; i++) b[i] = (i * 7) & 255;
  b.write('PIXEL TEST GAME      ', 0x7fc0, 'ascii');
  b[0x7fd7] = 9; // 512 KB
  b.writeUInt16LE(0x1234, 0x7fde);
  b.writeUInt16LE(0xffff ^ 0x1234, 0x7fdc);
  b.writeUInt16LE(0x8000, 0x7ffc);
  return b;
}
test('a whole game is fine, also with the old 512 extra bytes', () => {
  const r = rom();
  assert.equal(check.problem(r), '');
  assert.equal(check.problem(Buffer.concat([Buffer.alloc(512), r])), '');
  assert.equal(check.hash(r), check.hash(Buffer.concat([Buffer.alloc(512), r])));
});
test('cut, empty and foreign files are found', () => {
  assert.equal(check.problem(rom().subarray(0, 1 << 18)), 'short');
  assert.equal(check.problem(Buffer.concat([Buffer.alloc(512), rom()]).subarray(0, 200000)), 'short');
  assert.equal(check.problem(Buffer.alloc(1 << 19)), 'empty');
  assert.equal(check.problem(Buffer.from('hello')), 'short');
  assert.equal(check.problem(Buffer.alloc(1 << 19, 'just some text ')), 'header');
});
test('streaks and weeks', () => {
  const days = { '2026-12-14': { a: 60 }, '2026-12-20': { a: 100 }, '2026-12-21': { a: 60, b: 60 }, '2026-12-22': { b: 30 } };
  const s = summary(days, { a: { time: 220 }, b: { time: 900 }, c: { time: 0 } }, '2026-12-23');
  assert.equal(monday('2026-12-23'), '2026-12-21');
  assert.equal(monday('2026-12-20'), '2026-12-14');
  assert.equal(s.streak, 3); // today is not over yet
  assert.equal(s.best, 3);
  assert.deepEqual(s.weeks.slice(-2).map((w) => w.seconds), [160, 150]);
  assert.deepEqual(s.top.map((g) => g.id), ['b', 'a']);
  assert.equal(summary(days, {}, '2026-12-25').streak, 0);
  assert.equal(summary({}, {}, '2026-12-25').best, 0);
});
test('combined buttons: cleaned, mirrored and timed', () => {
  const [m] = macros.clean([{ name: 'x', key: { code: 71, name: 'g' }, pad: 'BUTTON_1', steps: [[5], [5, 7], [7, 99], []], frames: 4 }]);
  assert.deepEqual(m.steps, [[5], [5, 7], [7]]);
  assert.deepEqual(macros.mirror(m.steps), [[5], [5, 6], [6]]);
  assert.deepEqual([0, 3, 4, 11, 12].map((f) => macros.during(m, f)), [[5], [5], [5, 7], [7], null]);
  assert.equal(macros.clean([{ key: { code: 27 } }], new Set([27]))[0].key, null);
  assert.deepEqual(macros.clean('no'), []);
});
test('automatic copy: one a day, only when something changed, and only its own old ones go', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-'));
  const dir = path.join(root, 'out');
  fs.mkdirSync(path.join(root, 'saves'));
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(root, 'saves', '0123456789abcdef.srm'), 'save');
  fs.writeFileSync(path.join(dir, 'PixelCouch photo.zip'), 'mine');
  fs.writeFileSync(path.join(dir, 'PixelCouch Ana p12345678 2026-01-01.zip'), 'other person');
  const job = { id: '', root, dir, prefix: 'PixelCouch ', sign: '', keep: 2 };
  const first = run({ ...job, day: '2026-12-20' });
  assert.equal(first.count, 1);
  assert.equal(run({ ...job, day: '2026-12-21', sign: first.sign }).count, undefined);
  run({ ...job, day: '2026-12-22' });
  run({ ...job, day: '2026-12-23' });
  assert.deepEqual(fs.readdirSync(dir).sort(), ['PixelCouch 2026-12-22.zip', 'PixelCouch 2026-12-23.zip', 'PixelCouch Ana p12345678 2026-01-01.zip', 'PixelCouch photo.zip']);
  fs.rmSync(root, { recursive: true });
});

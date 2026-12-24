const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { suggest, chance } = require('../renderer/today');
const runs = require('../renderer/runs');
const check = require('../check');
const saves = require('../backup');

const now = new Date('2026-12-23T18:00:00').getTime();
const day = 86400000;
const games = 'abcdefghij'.split('').map((id) => ({ id, title: id }));
test('today: one to go on, the ones left halfway, the list, and new ones', () => {
  const o = { games, now, seed: 'x', stats: { a: { time: 900, last: now - day }, b: { time: 5000, last: now - 30 * day }, c: { time: 900, last: now - 2 * day }, d: { time: 9000, last: now - day } }, marks: { d: { status: 'done' }, e: { status: 'todo' } } };
  const list = suggest(o);
  assert.deepEqual(list.slice(0, 3), [{ id: 'a', why: 'resume' }, { id: 'b', why: 'half' }, { id: 'e', why: 'todo' }]);
  assert.equal(list.length, 6);
  assert.ok(list.slice(3).every((g) => g.why === 'fresh' && 'fghij'.includes(g.id)));
  assert.equal(new Set(list.map((g) => g.id)).size, 6);
  assert.deepEqual(suggest(o), list); // the same all day
  assert.notDeepEqual([1, 2, 3, 4].map((n) => suggest({ ...o, seed: `y${n}` }).map((g) => g.id).join('')), Array(4).fill(list.map((g) => g.id).join('')));
});
test('today: short games for a little while and long ones for the afternoon', () => {
  const facts = { a: { genre: 'Role-playing (RPG)' }, b: { genre: 'Puzzle' }, c: { genre: 'Strategy' }, d: { genre: 'Racing' } };
  const four = games.slice(0, 4);
  const first = (minutes) => suggest({ games: four, facts, minutes, seed: 's', now }).slice(0, 2).map((g) => g.id).sort().join('');
  assert.equal(first(20), 'bd');
  assert.equal(first(180), 'ac');
});
test('today: nothing breaks with an empty library, repeated games or everything finished', () => {
  assert.deepEqual(suggest({ games: [], now }), []);
  assert.equal(suggest({ games: [games[0], games[0]], now }).length, 1);
  assert.deepEqual(suggest({ games: [games[0]], stats: { a: { time: 500, last: now } }, marks: { a: { status: 'done' } }, now }), [{ id: 'a', why: 'again' }]);
  for (const s of ['', 'a', 'ñ', 'x'.repeat(99)]) assert.ok(chance(s) >= 0 && chance(s) < 1);
});
test('clock of the challenges, at 60 and at 50 pictures a second', () => {
  assert.equal(runs.clock(0), '0:00.00');
  assert.equal(runs.clock(60.0988 * 83.5), '1:23.49'); // whole frames only: 5018
  assert.equal(runs.clock(50.007 * 10, true), '0:09.99');
  assert.equal(runs.clock(60.0988 * 3725 + 1), '1:02:05.01');
  assert.equal(runs.clock(-5), '0:00.00');
});
test('best time, difference and last times', () => {
  const [r] = runs.cleanRuns([{ id: '1766500000000', name: '  Nivel\n1 ', best: 'x', last: [1, 'a', -3] }, { id: '1766500000000' }, { id: '../x' }, null]);
  assert.deepEqual(r, { id: '1766500000000', name: 'Nivel 1', noRewind: true, noSlow: true, best: 0, tries: 0, last: [1] });
  const a = runs.finish(r, 600);
  assert.deepEqual([a.record, a.gap, a.run.best], [true, null, 600]);
  const b = runs.finish(a.run, 700);
  assert.deepEqual([b.record, b.gap, b.run.best, b.run.last], [false, 100, 600, [700, 600, 1]]);
  assert.deepEqual([runs.finish(b.run, 540).record, runs.finish(b.run, 540).gap], [true, -60]);
  assert.equal(runs.finish(b.run, 600).record, false); // the same time is not a new record
});
test('notes are cleaned and named by their first line', () => {
  const [n] = runs.cleanNotes([{ id: '1766500000000', text: '\n  Clave:  JR7B \nmás', pic: 1 }, { id: 'x' }]);
  assert.equal(runs.title(n), 'Clave: JR7B');
  assert.equal(n.pic, true);
  assert.deepEqual(runs.cleanNotes({}), []);
});
test('games for the TVs of Europe', () => {
  const rom = (country) => { const b = Buffer.alloc(1 << 19); b.write('PIXEL TEST GAME      ', 0x7fc0, 'ascii'); b[0x7fd7] = 9; b[0x7fd9] = country; b.writeUInt16LE(0x1234, 0x7fde); b.writeUInt16LE(0xffff ^ 0x1234, 0x7fdc); b.writeUInt16LE(0x8000, 0x7ffc); return b; };
  assert.deepEqual([0, 1, 2, 9, 12, 13].map((c) => check.pal(rom(c))), [false, false, true, true, true, false]);
  assert.equal(check.pal(Buffer.concat([Buffer.alloc(512), rom(2)])), true);
  assert.equal(check.pal(Buffer.alloc(100)), false);
});
test('the copy of the saves carries notes and challenges, and nothing else', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-'));
  const id = '0123456789abcdef';
  const good = [`notes/${id}.json`, `notes/${id}-1766500000000.jpg`, `runs/${id}.json`, `runs/${id}-1766500000000.state`, `runs/${id}-1766500000000.png`, `saves/${id}.srm`];
  for (const f of [...good, 'notes/other.txt', `runs/${id}.json.tmp`]) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), f); }
  const { zip, count } = saves.backup(root);
  assert.equal(count, good.length);
  const to = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-'));
  assert.equal(saves.restore(to, zip), good.length);
  for (const f of good) assert.equal(fs.readFileSync(path.join(to, f), 'utf8'), f);
  assert.ok(!saves.SAFE.test(good[0])); // the TV does not get them
  for (const d of [root, to]) fs.rmSync(d, { recursive: true });
});

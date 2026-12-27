const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const u = require('../update');

test('versions are compared as numbers', () => {
  assert.ok(u.compare('1.10.0', '1.9.9') > 0);
  assert.ok(u.compare('1.8.0', '1.9.0') < 0);
  assert.equal(u.compare('1.9.0', '1.9.0'), 0);
});
const LOG = '# Log\n\n## [Unreleased]\n### Added\n- No\n\n## [1.10.0] — 2026-12-30\n### Added\n- **Two** `x` [link](http://a.b)\n  goes on\n\n## [1.9.0] — 2026-12-26\r\n### Fixed\r\n- One\r\n\n## [1.8.0] — 2026-12-24\n### Added\n- Old\n';
test('notes: only the versions in between, newest first', () => {
  const n = u.parseNotes(LOG, '1.8.0', '1.10.0');
  assert.deepEqual(n.map((v) => v.version), ['1.10.0', '1.9.0']);
  assert.deepEqual(n[0], { version: '1.10.0', date: '2026-12-30', groups: [{ title: 'Added', items: ['Two x link goes on'] }] });
  assert.deepEqual(n[1].groups, [{ title: 'Fixed', items: ['One'] }]);
  assert.deepEqual(u.parseNotes('', '1.0.0', '2.0.0'), []);
});
test('the version in package.json has notes in both languages', () => {
  const { version } = require('../package.json');
  for (const f of ['CHANGELOG.md', 'CHANGELOG.en.md']) assert.equal(u.parseNotes(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), '0.0.0', version)[0].version, version, f);
});
test('later waits, skipping lasts until the next version', () => {
  const p = u.cleanPrefs({ asked: '1.9.0', until: 100 });
  assert.equal(u.shouldAsk(p, '1.9.0', 50), false);
  assert.equal(u.shouldAsk(p, '1.9.0', 150), true);
  assert.equal(u.shouldAsk(p, '1.9.1', 50), true);
  assert.equal(u.shouldAsk(u.cleanPrefs({ skip: '1.9.0' }), '1.9.0', 1e15), false);
  assert.equal(u.shouldAsk(u.cleanPrefs({ skip: '1.9.0' }), '1.9.1', 0), true);
});
test('strange settings fall back to the usual ones', () => {
  for (const bad of [undefined, null, 'x', { seen: 5, skip: '../x', until: 'a' }]) assert.deepEqual(u.cleanPrefs(bad), { check: true, download: false, skip: '', asked: '', until: 0, seen: '', tried: '' });
});
test('the reason of a failure is told apart', () => {
  assert.equal(u.reason(new Error('net::ERR_INTERNET_DISCONNECTED')), 'net');
  assert.equal(u.reason(Object.assign(new Error('x'), { code: 'ENOSPC' })), 'space');
  assert.equal(u.reason(new Error('sha512 checksum mismatch')), 'other');
});

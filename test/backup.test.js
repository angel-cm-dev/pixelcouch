const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const b = require('../backup.js');

const ID = '0123456789abcdef';
const fresh = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pc-backup-'));
function put(root, name, text) {
  const f = path.join(root, name);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
}

test('a backup restores the same files', () => {
  const a = fresh();
  put(a, `saves/${ID}.srm`, 'sram');
  put(a, `states/${ID}-1.state`, 'state'.repeat(500));
  put(a, 'saves/notes.txt', 'not ours');
  const { zip, count } = b.backup(a);
  assert.equal(count, 2);
  const c = fresh();
  assert.equal(b.restore(c, zip), 2);
  assert.equal(fs.readFileSync(path.join(c, `states/${ID}-1.state`), 'utf8'), 'state'.repeat(500));
});

test('ignores files that point outside the folder', () => {
  const root = fresh();
  const zip = b.makeZip([{ name: '../evil.txt', data: Buffer.from('x') }, { name: `states/../../${ID}-1.state`, data: Buffer.from('x') }]);
  assert.equal(b.restore(root, zip), 0);
  assert.deepEqual(fs.readdirSync(root), []);
});

test('a damaged file changes nothing', () => {
  const root = fresh();
  put(root, `saves/${ID}.srm`, 'good');
  const zip = b.makeZip([{ name: `saves/${ID}.srm`, data: Buffer.from('other') }]);
  zip[57] ^= 0xff; // inside the packed data
  assert.throws(() => b.restore(root, zip));
  assert.throws(() => b.restore(root, Buffer.from('hello')));
  assert.equal(fs.readFileSync(path.join(root, `saves/${ID}.srm`), 'utf8'), 'good');
});

test('the trash keeps the last 8 replaced saves', () => {
  const root = fresh();
  for (let i = 0; i < 11; i++) {
    put(root, `states/${ID}-1.state`, `v${i}`);
    fs.utimesSync(path.join(root, `states/${ID}-1.state`), new Date(1700000000000 + i * 60000), new Date(1700000000000 + i * 60000));
    b.keepReplaced(root, `${ID}-1`);
  }
  const list = b.trashList(root, ID);
  assert.equal(list.length, 8);
  assert.equal(Buffer.from(b.trashRead(root, list[0].name, 'state')).toString(), 'v10');
  assert.equal(b.trashRead(root, '../config', 'state'), null);
});

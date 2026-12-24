const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const s = require('../sync.js');

const A = '0123456789abcdef';
const B = 'fedcba9876543210';
const fresh = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pc-sync-'));
const sha = (b) => crypto.createHash('sha1').update(b).digest('hex');
test('the newest wins, the same is left alone, and the game being played is skipped', () => {
  const p = s.plan(
    { [`saves/${A}.srm`]: { time: 5, hash: 'x' }, [`states/${A}-1.state`]: { time: 9, hash: 'x' }, [`cheats/${A}.json`]: { time: 1, hash: 'same' } },
    { [`saves/${A}.srm`]: { time: 7, hash: 'y' }, [`states/${A}-1.state`]: { time: 2, hash: 'y' }, [`cheats/${A}.json`]: { time: 9, hash: 'same' }, [`saves/${B}.srm`]: { time: 1, hash: 'z' }, '../evil': { time: 9, hash: 'q' } },
  );
  assert.deepEqual(p, { get: [`saves/${A}.srm`, `saves/${B}.srm`], put: [`states/${A}-1.state`] });
  assert.deepEqual(s.plan({ [`saves/${A}.srm`]: { time: 5, hash: 'x' } }, {}, A), { get: [], put: [] });
});
test('only addresses of the home network', () => {
  assert.equal(s.cleanAddress('http://192.168.1.20:8090/'), '192.168.1.20:8090');
  assert.equal(s.cleanAddress('192.168.1.20'), '192.168.1.20:8080');
  for (const bad of ['8.8.8.8', 'example.com', '192.168.1', '10.0.0.1.evil.com', '']) assert.equal(s.cleanAddress(bad), '');
});
test('both sides end up equal, and a second time does nothing', async () => {
  const root = fresh();
  s.write(root, `states/${A}-1.state`, Buffer.from('mine'), 2000000000000);
  const tv = { [`states/${A}-1.state`]: [Buffer.from('old'), 1000000000000], [`saves/${B}.srm`]: [Buffer.from('tv'), 1500000000000] };
  const fake = async (_url, { headers: h, body }) => {
    const r = (x) => ({ ok: true, status: 200, json: async () => x, arrayBuffer: async () => x, text: async () => x });
    if (h['X-Key'] !== 'k') return { ok: false, status: 403 };
    if (h['X-Do'] === 'list') return r(Object.fromEntries(Object.entries(tv).map(([n, [d, time]]) => [n, { time, hash: sha(d) }])));
    if (h['X-Do'] === 'get') return r(tv[h['X-Name']][0]);
    tv[h['X-Name']] = [body, Number(h['X-Time'])];
    return r('ok');
  };
  assert.deepEqual(await s.sync(fake, root, { address: 'x', key: 'k' }), { got: 1, sent: 1 });
  assert.equal(tv[`states/${A}-1.state`][0].toString(), 'mine');
  assert.equal(fs.readFileSync(path.join(root, `saves/${B}.srm`), 'utf8'), 'tv');
  assert.deepEqual(await s.sync(fake, root, { address: 'x', key: 'k' }), { got: 0, sent: 0 });
  await assert.rejects(s.sync(fake, root, { address: 'x', key: 'bad' }), { code: 'code' });
});

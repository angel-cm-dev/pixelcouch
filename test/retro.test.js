const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const retro = require('../retro');

const md5 = (d) => crypto.createHash('md5').update(d).digest('hex');
const me = { user: 'ana', token: 'tok' };

/** Stands for the site: answers by the kind of request and keeps what it was asked. */
function site(answers, status = 200) {
  const asked = [];
  const post = async (_url, body) => {
    const q = Object.fromEntries(new URLSearchParams(body));
    asked.push(q);
    return { status, json: async () => { if (!(q.r in answers)) throw new Error('not JSON'); return answers[q.r]; } };
  };
  return { post, asked };
}

test('the extra header of some copies does not change the game', () => {
  const rom = Buffer.alloc(32768, 7);
  assert.equal(retro.hash(rom), md5(rom));
  assert.equal(retro.hash(Buffer.concat([Buffer.alloc(512, 1), rom])), md5(rom));
});

test('signs in, and tells a wrong password from a site that fails', async () => {
  const ok = site({ login2: { Success: true, User: 'Ana', Token: 'tok', SoftcoreScore: '12' } });
  assert.deepEqual(await retro.login(ok.post, 'ana', 'x'), { user: 'Ana', token: 'tok', points: 12 });
  await assert.rejects(retro.login(site({ login2: { Success: false, Error: 'Invalid user/password combination.' } }, 401).post, 'ana', 'x'), { code: 'login' });
  await assert.rejects(retro.login(site({}, 502).post, 'ana', 'x'), { code: 'site' });
});

test('lists only the published achievements and marks the ones already won', async () => {
  const rom = Buffer.alloc(32768, 7);
  const a = (ID, Flags) => ({ ID, Flags, Title: `T${ID}`, Description: 'D', Points: 5, MemAddr: '0xH0010=1', BadgeName: '00136' });
  const s = site({ gameid: { Success: true, GameID: 228 }, patch: { Success: true, PatchData: { Title: 'Game', Achievements: [a(1, 3), a(2, 3), a(3, 5)] } }, startsession: { Success: true, Unlocks: [{ ID: 2 }] } });
  const g = await retro.game(s.post, me, rom);
  assert.deepEqual(g.list.map((x) => [x.id, x.won]), [[1, false], [2, true]]);
  assert.equal(s.asked[0].m, md5(rom));
  assert.equal(await retro.game(site({ gameid: { Success: true, GameID: 0 } }).post, me, rom), null);
});

test('sends a win, and one the site already has is not a failure', async () => {
  const s = site({ awardachievement: { Success: true } });
  await retro.award(s.post, me, 9, 'abc');
  assert.deepEqual([s.asked[0].a, s.asked[0].h, s.asked[0].v], ['9', '0', md5('9ana0')]);
  await retro.award(site({ awardachievement: { Success: false, Error: 'User already has this achievement' } }).post, me, 9, 'abc');
  await assert.rejects(retro.award(site({}, 500).post, me, 9, 'abc'));
});

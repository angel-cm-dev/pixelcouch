// Talks to RetroAchievements: sign in, the achievements of a game, and telling the site when one is won.
const crypto = require('crypto');

const HOST = 'https://retroachievements.org/dorequest.php';
const md5 = (data) => crypto.createHash('md5').update(data).digest('hex');
/** The site knows a game by this number. The extra header of some copies does not count. */
const hash = (rom) => md5(rom.length % 8192 === 512 ? rom.subarray(512) : rom);

async function call(post, params) {
  const res = await post(HOST, new URLSearchParams(params).toString());
  let json = null;
  try { json = await res.json(); } catch {}
  if (!json || json.Success === false) throw Object.assign(new Error(json?.Error || `site ${res.status}`), { code: res.status === 401 || res.status === 403 || /password|credentials|token/i.test(json?.Error || '') ? 'login' : 'site' });
  return json;
}
async function login(post, user, password) {
  const r = await call(post, { r: 'login2', u: user, p: password });
  return { user: r.User || user, token: r.Token, points: Number(r.SoftcoreScore ?? r.Score) || 0 };
}
async function game(post, { user, token }, rom) {
  const m = hash(rom);
  const id = Number((await call(post, { r: 'gameid', m })).GameID) || 0;
  if (!id) return null;
  const { PatchData: d } = await call(post, { r: 'patch', u: user, t: token, g: String(id) });
  const s = await call(post, { r: 'startsession', u: user, t: token, g: String(id), h: '0', m });
  const won = new Set([...(s.Unlocks || []), ...(s.HardcoreUnlocks || [])].map((u) => Number(u.ID)));
  const list = (d?.Achievements || []).filter((a) => Number(a.Flags) === 3).map((a) => ({
    id: Number(a.ID), title: String(a.Title), text: String(a.Description), points: Number(a.Points) || 0, rule: String(a.MemAddr),
    badge: /^[\w-]{1,20}$/.test(a.BadgeName) ? String(a.BadgeName) : '', won: won.has(Number(a.ID)),
  }));
  return { id, hash: m, title: String(d?.Title || ''), list };
}
function award(post, { user, token }, id, gameHash) {
  const v = md5(`${id}${user}0`);
  return call(post, { r: 'awardachievement', u: user, t: token, a: String(id), h: '0', m: gameHash, v }).catch((err) => {
    if (/already has/i.test(err.message)) return {};
    throw err;
  });
}
const ping = (post, { user, token }, id, gameHash) => call(post, { r: 'ping', u: user, t: token, g: String(id), h: '0', x: gameHash });

module.exports = { hash, login, game, award, ping };

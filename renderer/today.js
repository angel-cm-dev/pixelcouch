// What to play today. No UI here, so it can be tested with "npm test".
(function (root) {
  'use strict';
  const DAY = 86400000;
  const LONG = /role|strateg|advent|simul/i; // genres that ask for a long sitting
  /** Always the same number between 0 and 1 for the same text. */
  function chance(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /**
   * Up to six games with the reason of each one: half (left some time ago), resume, todo, fresh (never opened) or again.
   * The same seed gives the same list, so it does not change every time the page opens.
   */
  function suggest({ games, stats = {}, marks = {}, favorites = [], facts = {}, minutes = 60, seed = '', now = Date.now() }) {
    const fits = (g) => { const genre = facts?.[g.id]?.genre; if (!genre || (minutes > 20 && minutes < 120)) return 1; return LONG.test(genre) === (minutes >= 120) ? 2 : 0; };
    const seen = new Set();
    const all = games.filter((g) => !seen.has(g.id) && seen.add(g.id));
    const order = (list, first) => list.map((g) => ({ g, fit: fits(g), first: first ? first(g) : 0, luck: chance(`${seed}:${g.id}`) }))
      .sort((a, b) => b.fit - a.fit || b.first - a.first || b.luck - a.luck).map((o) => o.g);
    const status = (g) => marks[g.id]?.status || '';
    const played = (g) => (stats[g.id]?.time || 0) >= 120 || !!stats[g.id]?.last;
    const open = all.filter((g) => played(g) && status(g) !== 'done');
    const old = (g) => now - (stats[g.id].last || 0) > 7 * DAY;
    const out = [];
    const take = (list, n, why) => { for (const g of list) { if (n <= 0 || out.length >= 6) return; if (out.some((o) => o.id === g.id)) continue; out.push({ id: g.id, why }); n--; } };
    take([...open].filter((g) => !old(g)).sort((a, b) => stats[b.id].last - stats[a.id].last), 1, 'resume');
    take(order(open.filter(old), (g) => Math.min(stats[g.id].time || 0, 36000)), 2, 'half');
    const unopened = all.filter((g) => !played(g) && status(g) !== 'done');
    take(order(unopened.filter((g) => status(g) === 'todo')), 2, 'todo');
    take(order(unopened.filter((g) => status(g) !== 'todo')), 6, 'fresh');
    const liked = (g) => favorites.includes(g.id) || (marks[g.id]?.stars || 0) >= 4;
    take(order(all.filter((g) => played(g)), (g) => Number(liked(g))), 6, 'again');
    return out;
  }
  const out = { suggest, chance };
  if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.pixelToday = out;
})(typeof window !== 'undefined' ? window : globalThis);

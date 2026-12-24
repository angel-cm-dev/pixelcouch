// Year, genre, players and maker of each game (libretro-database), and a short text from Wikipedia.
const { normTitle, buildMatcher } = require('./covers');

const DAT = 'https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/';
const FILE = '/Nintendo%20-%20Super%20Nintendo%20Entertainment%20System.dat';
// folder -> [field in the file, short name]
const FIELDS = { releaseyear: ['releaseyear', 'year'], genre: ['genre', 'genre'], developer: ['developer', 'maker'], publisher: ['publisher', 'seller'], maxusers: ['users', 'players'] };

/** Adds what one file says to index: name -> { year, genre… }. */
function parse(text, field, short, index) {
  let name = '';
  const line = new RegExp(`^\\s*(?:(comment) "(.*)"|${field} "?([^"\\r\\n]*)"?)\\s*$`);
  for (const l of text.split('\n')) {
    const m = l.replace(/\r$/, '').match(line);
    if (!m) continue;
    if (m[1]) name = m[2];
    else if (name && m[3]) (index[name] ||= {})[short] = m[3];
  }
  return index;
}

async function load(get) {
  const index = {};
  for (const [folder, [field, short]] of Object.entries(FIELDS)) {
    const res = await get(DAT + folder + FILE);
    if (!res.ok) throw new Error(`game info: ${res.status}`);
    parse(await res.text(), field, short, index);
  }
  if (!Object.keys(index).length) throw new Error('game info: empty');
  return index;
}

/** Returns (title) => { name, year, genre, maker, seller, players } or null. */
function finder(index) {
  const names = Object.keys(index);
  const match = buildMatcher(names);
  const groups = new Map();
  for (const n of names) { const k = normTitle(n); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); }
  return (title) => {
    const name = match(title);
    if (!name) return null;
    const out = { name: name.replace(/\s*[([].*$/, '') };
    // The chosen release first, then its other releases for whatever is missing.
    for (const n of [name, ...groups.get(normTitle(name))]) for (const [k, v] of Object.entries(index[n])) out[k] ||= v;
    return out;
  };
}

/** A few sentences, only when the article is clearly about this game. */
async function describe(get, name, lang) {
  const key = normTitle(name);
  for (const l of lang === 'es' ? ['es', 'en'] : ['en']) {
    const q = new URLSearchParams({
      action: 'query', format: 'json', generator: 'search', gsrsearch: `${name} ${l === 'es' ? 'videojuego' : 'video game'} Super Nintendo`,
      gsrlimit: '6', prop: 'extracts|info', inprop: 'url', exintro: '1', explaintext: '1', exsentences: '3', exlimit: '6',
    });
    const res = await get(`https://${l}.wikipedia.org/w/api.php?${q}`);
    if (!res.ok) continue;
    const pages = Object.values((await res.json()).query?.pages || {}).sort((a, b) => a.index - b.index);
    const hit = pages.find((p) => normTitle(p.title) === key && p.extract && /videojuego|video game|juego|game/i.test(p.extract));
    if (hit) return { text: hit.extract.replace(/\s+/g, ' ').trim().slice(0, 700), url: hit.fullurl, lang: l };
  }
  return null;
}

module.exports = { parse, load, finder, describe };

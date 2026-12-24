// Box art from the libretro-thumbnails project on GitHub: list, matching and download.
const API = 'https://api.github.com/repos/libretro-thumbnails/Nintendo_-_Super_Nintendo_Entertainment_System/git/trees/';
const RAW = 'https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Super_Nintendo_Entertainment_System/master/Named_Boxarts/';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

const ROMAN = { ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8' };
function normTitle(s) {
  return s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[([][^)\]]*[)\]]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/'/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && w !== 'the')
    .map((w) => ROMAN[w] || w)
    .join(' ');
}
const REGION_RANK = ['(USA)', '(USA, Europe)', '(World)', '(Europe)', '(Spain)', '(Japan, USA)', '(Japan)'];
function regionScore(name) {
  const i = REGION_RANK.findIndex((r) => name.includes(r));
  return (i === -1 ? 10 : i)
    + (/\((Beta|Proto|Sample|Demo)/i.test(name) ? 20 : 0)
    + (/\((Virtual Console|Korea)/i.test(name) ? 8 : 0)
    + (/\(Rev /i.test(name) ? 1 : 0);
}

function buildMatcher(names) {
  const byKey = new Map();
  for (const name of names) {
    const key = normTitle(name);
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev || regionScore(name) < regionScore(prev)) byKey.set(key, name);
  }
  const entries = [...byKey.entries()].map(([key, name]) => ({ key, name, tokens: new Set(key.split(' ')) }));
  const glued = new Map(entries.map((e) => [e.key.replace(/ /g, ''), e.name])); // "Bio Metal" = "BioMetal"
  return (title) => {
    const tries = [title];
    if (title.includes(' - ')) tries.push(title.split(' - ')[0]); // hacks: "Super Mario World - Brutal Mario"
    if (/ 1$/.test(title)) tries.push(title.replace(/ 1$/, '')); // "Bomberman 1"
    for (const t of tries) {
      const key = normTitle(t);
      if (!key) continue;
      if (byKey.has(key)) return byKey.get(key);
      const joined = glued.get(key.replace(/ /g, ''));
      if (joined) return joined;
      // Word overlap, but a different number means a different game.
      const tokens = new Set(key.split(' '));
      const digits = [...tokens].filter((w) => /^\d+$/.test(w)).join();
      let best = null;
      let bestScore = 0;
      for (const e of entries) {
        if ([...e.tokens].filter((w) => /^\d+$/.test(w)).join() !== digits) continue;
        let common = 0;
        for (const tk of tokens) if (e.tokens.has(tk)) common++;
        const score = common / (tokens.size + e.tokens.size - common);
        if (score > bestScore || (score === bestScore && best && e.key.length < best.key.length)) { best = e; bestScore = score; }
      }
      if (best && bestScore >= 0.74) return best.name;
    }
    return null;
  };
}

/** The name written inside the game, for files called "DKC1" or "UMK3". Empty when there is none. */
function insideTitle(rom) {
  const skip = rom.length % 1024 === 512 ? 512 : 0;
  for (const at of [0x7fc0, 0xffc0, 0x40ffc0]) {
    const h = rom.subarray(skip + at, skip + at + 32);
    if (h.length < 32) continue;
    if (h.readUInt16LE(0x1c) + h.readUInt16LE(0x1e) !== 0xffff) continue; // the checksum and its opposite
    const name = h.subarray(0, 21).toString('latin1').replace(/[^ -~]/g, ' ').replace(/\s+/g, ' ').trim();
    if (/[a-z]{3}/i.test(name)) return name;
  }
  return '';
}

/** get(url) returns a fetch Response. */
async function loadNames(get) {
  const json = async (url) => {
    const res = await get(url);
    if (!res.ok) throw new Error(`box art list: ${res.status}`);
    return res.json();
  };
  const top = await json(`${API}master`);
  const dir = top.tree.find((t) => t.path === 'Named_Boxarts' && t.type === 'tree');
  if (!dir) throw new Error('box art list: not found');
  const list = await json(API + dir.sha);
  const names = list.tree.filter((t) => t.type === 'blob' && t.path.endsWith('.png')).map((t) => t.path.slice(0, -4));
  if (!names.length) throw new Error('box art list: empty');
  return names;
}
/** The picture, or null. Some files only contain the name of another one. */
async function download(get, name, hops = 2) {
  const res = await get(`${RAW}${encodeURIComponent(name)}.png`);
  if (!res.ok) return null;
  const data = Buffer.from(await res.arrayBuffer());
  if (data.subarray(0, 4).equals(PNG)) return data.length <= 12 * 1048576 ? data : null;
  const link = data.length < 300 ? data.toString('utf8').trim() : '';
  if (hops > 0 && /^[^/\\]+\.png$/.test(link)) return download(get, link.slice(0, -4), hops - 1);
  return null;
}

module.exports = { normTitle, buildMatcher, insideTitle, loadNames, download };

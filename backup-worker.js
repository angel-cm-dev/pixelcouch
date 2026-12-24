// Writes the automatic copies apart from the window, so nothing stops while it works.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { parentPort, workerData } = require('worker_threads');
const saves = require('./backup');

/** jobs: [{ id, root, dir, prefix, day, sign, keep }] */
function run({ id, root, dir, prefix, day, sign, keep }) {
  const print = crypto.createHash('sha1');
  for (const kind of ['saves', 'states', 'shots', 'cheats']) {
    let names = [];
    try { names = fs.readdirSync(path.join(root, kind)).sort(); } catch {}
    for (const n of names) { const st = fs.statSync(path.join(root, kind, n)); print.update(`${kind}/${n}:${st.size}:${Math.floor(st.mtimeMs)};`); }
  }
  const now = print.digest('hex');
  const file = path.join(dir, `${prefix}${day}.zip`);
  if (now === sign && fs.existsSync(dir) && fs.readdirSync(dir).some((n) => n.startsWith(prefix))) return { id, sign };
  const { zip, count } = saves.backup(root);
  if (!count) return { id, sign };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${file}.tmp`, zip);
  fs.renameSync(`${file}.tmp`, file);
  // Only copies made here, with this exact name, are ever removed.
  const mine = fs.readdirSync(dir).filter((n) => n.startsWith(prefix) && /^\d{4}-\d\d-\d\d\.zip$/.test(n.slice(prefix.length))).sort().reverse();
  for (const old of mine.slice(keep)) fs.rmSync(path.join(dir, old), { force: true });
  return { id, sign: now, count, file };
}

if (parentPort) parentPort.postMessage(workerData.jobs.map((j) => { try { return run(j); } catch (err) { return { id: j.id, sign: j.sign, error: String(err.message) }; } }));
module.exports = { run };

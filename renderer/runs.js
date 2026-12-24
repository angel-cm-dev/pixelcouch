// Notes and challenges of a game as they are stored. No UI here, so it can be tested with "npm test".
(function (root) {
  'use strict';
  const MAX_RUNS = 12;
  const MAX_NOTES = 40;
  const ID = /^\d{13}$/;
  const count = (n) => Math.max(0, Math.floor(Number(n) || 0));
  const line = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

  // Times are counted in frames of the game: neither a pause nor fast-forward changes them.
  const FPS = { ntsc: 60.0988, pal: 50.007 };
  function clock(frames, pal) {
    const c = Math.floor((count(frames) / (pal ? FPS.pal : FPS.ntsc)) * 100 + 1e-6);
    const two = (n) => String(n).padStart(2, '0');
    const h = Math.floor(c / 360000);
    const m = Math.floor(c / 6000) % 60;
    return `${h ? `${h}:${two(m)}` : m}:${two(Math.floor(c / 100) % 60)}.${two(c % 100)}`;
  }
  /** Only complete challenges, each one once. */
  function cleanRuns(list) {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).filter((r) => ID.test(r?.id) && !seen.has(r.id) && seen.add(r.id)).slice(0, MAX_RUNS).map((r) => ({
      id: r.id, name: line(r.name, 40) || '—', noRewind: r.noRewind !== false, noSlow: r.noSlow !== false,
      best: count(r.best), tries: count(r.tries), last: (Array.isArray(r.last) ? r.last : []).map(count).filter(Boolean).slice(0, 5),
    }));
  }
  /** The challenge with one more finished try. gap: frames from the best time before this one (negative is faster), null the first time. */
  function finish(run, frames) {
    const f = Math.max(1, count(frames));
    const record = !run.best || f < run.best;
    return { run: { ...run, best: record ? f : run.best, last: [f, ...run.last].slice(0, 5) }, record, gap: run.best ? f - run.best : null };
  }
  function cleanNotes(list) {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).filter((n) => ID.test(n?.id) && !seen.has(n.id) && seen.add(n.id)).slice(0, MAX_NOTES)
      .map((n) => ({ id: n.id, text: String(n.text ?? '').slice(0, 2000), pic: !!n.pic }));
  }
  const title = (note) => line(note.text.split('\n').find((l) => l.trim()) || '', 60);
  const out = { MAX_RUNS, MAX_NOTES, clock, cleanRuns, finish, cleanNotes, title };
  if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.pixelRuns = out;
})(typeof window !== 'undefined' ? window : globalThis);

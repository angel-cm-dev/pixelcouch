// Sums for the statistics page. No UI here, so it can be tested with "npm test".
(function (root) {
  'use strict';
  const DAY = 86400000;
  // Noon avoids the days of 23 and 25 hours.
  const at = (day) => new Date(`${day}T12:00:00`).getTime();
  const name = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const back = (day, n) => name(at(day) - n * DAY);
  const sum = (games) => Object.values(games || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  /** Monday of that week. */
  const monday = (day) => back(day, (new Date(at(day)).getDay() + 6) % 7);

  /** days: day -> game -> seconds. stats: game -> { time }. */
  function summary(days, stats, today, count = 8) {
    const played = (day) => sum(days[day]) > 0;
    let streak = 0;
    for (let d = played(today) ? today : back(today, 1); played(d); d = back(d, 1)) streak++;
    let best = 0;
    let run = 0;
    let prev = '';
    for (const d of Object.keys(days).filter(played).sort()) { run = prev && back(d, 1) === prev ? run + 1 : 1; best = Math.max(best, run); prev = d; }
    const weeks = [];
    for (let i = count - 1; i >= 0; i--) {
      const start = back(monday(today), i * 7);
      let seconds = 0;
      for (let k = 0; k < 7; k++) seconds += sum(days[back(start, -k)]);
      weeks.push({ start, seconds });
    }
    const top = Object.entries(stats).filter(([, s]) => s?.time > 0).sort((a, b) => b[1].time - a[1].time).map(([id, s]) => ({ id, time: s.time }));
    return { streak, best, weeks, top, total: top.reduce((a, g) => a + g.time, 0), today: sum(days[today]) };
  }
  const out = { summary, monday };
  if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.pixelStats = out;
})(typeof window !== 'undefined' ? window : globalThis);

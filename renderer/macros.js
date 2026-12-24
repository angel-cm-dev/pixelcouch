// Combined buttons: one key that makes a whole move. No UI here, so it can be tested with "npm test".
(function (root) {
  'use strict';
  const MAX = 12;
  const NAMES = { 8: 'A', 0: 'B', 9: 'X', 1: 'Y', 10: 'L', 11: 'R', 2: 'Select', 3: 'Start', 4: '↑', 5: '↓', 6: '←', 7: '→' };
  const button = (b) => Number.isInteger(b) && b >= 0 && b <= 11;
  /** Only complete and safe moves. key = { code, name } of the keyboard, pad = name of a controller button. */
  function clean(list, reserved = new Set()) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, MAX).map((m) => ({
      name: String(m?.name || '').slice(0, 30),
      key: Number.isInteger(m?.key?.code) && m.key.code > 0 && m.key.code < 256 && !reserved.has(m.key.code) ? { code: m.key.code, name: String(m.key.name || '').slice(0, 24) } : null,
      pad: typeof m?.pad === 'string' && /^[A-Z0-9_]{1,30}(:[+-]1)?$/.test(m.pad) ? m.pad : '',
      steps: (Array.isArray(m?.steps) ? m.steps : []).slice(0, 20).map((s) => [...new Set((Array.isArray(s) ? s : []).filter(button))]).filter((s) => s.length),
      frames: Math.min(12, Math.max(2, Number(m?.frames) || 4)),
    }));
  }
  const text = (steps) => steps.map((s) => s.map((b) => NAMES[b]).join('+')).join('  ');
  /** The same move looking to the other side. */
  const mirror = (steps) => steps.map((s) => s.map((b) => (b === 6 ? 7 : b === 7 ? 6 : b)));
  /** Buttons held at that number of frames from the start, or null when it is over. */
  const during = (m, frame) => m.steps[Math.floor(frame / m.frames)] || null;
  const out = { NAMES, clean, text, mirror, during };
  if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.pixelMacros = out;
})(typeof window !== 'undefined' ? window : globalThis);

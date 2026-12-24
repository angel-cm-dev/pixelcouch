// Keyboard and controller buttons of each player, for every game. No UI here, so it can be tested with "npm test".
(function (root) {
  'use strict';
  // The twelve SNES buttons, with the number the core uses for each one.
  const BUTTONS = [['A', 8], ['B', 0], ['X', 9], ['Y', 1], ['L', 10], ['R', 11], ['Select', 2], ['Start', 3], ['Up', 4], ['Down', 5], ['Left', 6], ['Right', 7]]
    .map(([name, id]) => ({ name, id }));
  // Used by PixelCouch itself: Escape, F2, F3, F5 to F11, Space and Backspace.
  const RESERVED = new Set([27, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 32, 8]);
  // A key with the letter of a button is that button: A is A and X is X. Z jumps (B) and S is Y.
  const KEY_DEFAULT = [65, 90, 88, 83, 81, 69, 86, 13, 38, 40, 37, 39];
  const KEY_BEFORE = [90, 88, 65, 83, 81, 69, 86, 13, 38, 40, 37, 39]; // up to 1.8.0: the letters were crossed
  // The stick works together with the arrows of the controller.
  const PAD_DEFAULT = [['BUTTON_1'], ['BUTTON_2'], ['BUTTON_3'], ['BUTTON_4'], ['LEFT_TOP_SHOULDER'], ['RIGHT_TOP_SHOULDER'], ['SELECT'], ['START'],
    ['DPAD_UP', 'LEFT_STICK_Y:-1'], ['DPAD_DOWN', 'LEFT_STICK_Y:+1'], ['DPAD_LEFT', 'LEFT_STICK_X:-1'], ['DPAD_RIGHT', 'LEFT_STICK_X:+1']];
  const PAD_BUTTON = ['BUTTON_1', 'BUTTON_2', 'BUTTON_3', 'BUTTON_4', 'LEFT_TOP_SHOULDER', 'RIGHT_TOP_SHOULDER', 'LEFT_BOTTOM_SHOULDER', 'RIGHT_BOTTOM_SHOULDER',
    'SELECT', 'START', 'LEFT_STICK', 'RIGHT_STICK', 'DPAD_UP', 'DPAD_DOWN', 'DPAD_LEFT', 'DPAD_RIGHT'];
  const PAD_AXIS = ['LEFT_STICK_X', 'LEFT_STICK_Y', 'RIGHT_STICK_X', 'RIGHT_STICK_Y'];

  const defaults = () => [
    { key: KEY_DEFAULT.map((code) => ({ code, name: '' })), pad: PAD_DEFAULT.map((l) => [...l]) },
    { key: KEY_DEFAULT.map(() => null), pad: PAD_DEFAULT.map((l) => [...l]) },
  ];
  /** The saved controls, or the usual ones for anything missing or damaged. */
  function clean(saved) {
    const out = defaults();
    if (!Array.isArray(saved)) return out;
    for (let p = 0; p < 2; p++) {
      const s = saved[p];
      if (Array.isArray(s?.key) && s.key.length === 12) {
        out[p].key = s.key.map((k) => (Number.isInteger(k?.code) && k.code > 0 && k.code < 256 && !RESERVED.has(k.code) ? { code: k.code, name: String(k.name || '').slice(0, 24) } : null));
      }
      if (Array.isArray(s?.pad) && s.pad.length === 12) {
        out[p].pad = s.pad.map((l) => (Array.isArray(l) ? l.filter((x) => typeof x === 'string' && /^[A-Z0-9_]{1,30}(:[+-]1)?$/.test(x)).slice(0, 3) : []));
      }
    }
    return out;
  }
  /** Who still had the usual keys of before gets the new ones. Keys chosen by hand stay. */
  function renew(saved) {
    if (!Array.isArray(saved)) return null;
    const out = clean(saved);
    if (out[0].key.every((k, i) => k?.code === KEY_BEFORE[i])) out[0].key = defaults()[0].key;
    return out;
  }
  /** Sets a key. If another button had it, that one takes the old key, so nothing is left without one. */
  function setKey(list, player, at, key) {
    const next = clean(list);
    if (key && RESERVED.has(key.code)) return null;
    const old = next[player].key[at];
    for (let p = 0; p < 2; p++) {
      const i = key ? next[p].key.findIndex((k) => k && k.code === key.code) : -1;
      if (i >= 0 && !(p === player && i === at)) next[p].key[i] = old;
    }
    next[player].key[at] = key;
    return next;
  }
  /** Same for a controller button. Each player has their own controller. */
  function setPad(list, player, at, label) {
    const next = clean(list);
    const pad = next[player].pad;
    const i = label ? pad.findIndex((l) => l.includes(label)) : -1;
    if (i >= 0 && i !== at) {
      const rest = pad[i].filter((l) => l !== label);
      pad[i] = rest.length ? rest : pad[at];
    }
    pad[at] = label ? [label] : [];
    return next;
  }
  /** What is pressed on a controller, with the same names the player uses. */
  function pressed(gp) {
    const out = [];
    gp.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.5) out.push(PAD_BUTTON[i] || `GAMEPAD_${i}`); });
    gp.axes.forEach((v, i) => { if (Math.abs(v) > 0.5 && Math.abs(v) <= 1) out.push(`${PAD_AXIS[i] || `EXTRA_STICK_${i}`}:${v > 0 ? '+1' : '-1'}`); });
    return out;
  }

  const api = { BUTTONS, RESERVED, defaults, clean, renew, setKey, setPad, pressed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.pixelKeys = api;
})(typeof window !== 'undefined' ? window : globalThis);

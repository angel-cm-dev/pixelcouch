// Recognises games built on Super Mario World. Their names and headers change, but their code hardly does.
(function (root) {
  'use strict';
  // Place in the game and fingerprint of the 16 bytes that are there.
  const MARKS = [[0x01c0, 0xcc76a0c2], [0x12e0, 0x098b20bf], [0x2440, 0x5d0f7bd5], [0x30f0, 0xb115fbab], [0x44c0, 0xf9990995], [0x4f10, 0x8ad63c13], [0x6390, 0xf252d5bf], [0x71c0, 0xcf4ab14f]];

  function print(bytes, from) {
    let v = 0x811c9dc5;
    for (let i = from; i < from + 16; i++) v = Math.imul(v ^ bytes[i], 0x01000193);
    return v >>> 0;
  }
  /** Changed games may have touched some of the places, so half of them are enough. */
  function isMarioWorld(rom) {
    const start = (rom?.length || 0) % 1024; // some files carry a header of 512 bytes
    if (!rom || rom.length < start + 0x8000) return false;
    return MARKS.filter(([at, want]) => print(rom, start + at) === want).length >= MARKS.length / 2;
  }

  /** Inside a level, with a crowd and no song being changed: the only moment when the strong help is safe. */
  function crowded(peek) {
    if (peek(0x100) !== 20 || peek(0x1dfb)) return false;
    let n = 0;
    for (let i = 0; i < 12; i++) if (peek(0x14c8 + i)) n++;
    return n >= 9;
  }

  const api = { MARKS, print, isMarioWorld, crowded };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.pixelEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);

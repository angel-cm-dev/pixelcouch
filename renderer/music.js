// Background music: plays the songs one after another, quietly.
window.music = (() => {
  'use strict';
  const SONGS = ['music/retro-flashback-1.mp3', 'music/retro-flashback-2.mp3'];
  const DEFAULTS = { on: true, paused: false, muted: false, volume: 75, inGame: false, song: 0 };
  const audio = new Audio();
  audio.preload = 'auto';
  let opt = { ...DEFAULTS };
  let here = false; // whether the screen shown now has music
  let save = () => {};
  let failures = 0;
  let loaded = -1;
  let fadeTimer = null;

  const index = () => ((opt.song % SONGS.length) + SONGS.length) % SONGS.length;
  const target = () => (opt.muted ? 0 : (opt.volume / 100) ** 2); // the ear hears volume this way

  function fade() {
    clearInterval(fadeTimer);
    fadeTimer = setInterval(() => {
      const d = target() - audio.volume;
      audio.volume = Math.min(1, Math.max(0, audio.volume + Math.max(-0.04, Math.min(0.04, d))));
      if (Math.abs(d) < 0.005) { audio.volume = target(); clearInterval(fadeTimer); }
    }, 40);
  }
  function update() {
    if (!here || !opt.on || opt.paused) { audio.pause(); return; }
    if (loaded !== index()) { loaded = index(); audio.src = SONGS[loaded]; audio.volume = 0; }
    if (audio.paused) audio.play().then(() => { failures = 0; fade(); }).catch(() => {});
    else fade();
  }
  function set(patch) { opt = { ...opt, ...patch }; save({ ...opt }); update(); }
  function skip(by) { set({ song: index() + by, paused: false }); }

  audio.addEventListener('ended', () => { loaded = -1; skip(1); });
  audio.addEventListener('error', () => { if (++failures < SONGS.length) { loaded = -1; skip(1); } });

  return {
    init(saved, onChange) { opt = { ...DEFAULTS, ...(saved || {}) }; save = onChange; },
    here(yes) { here = yes; update(); },
    set,
    skip,
    get state() { return { ...opt }; },
    get title() { return `Retro Flashback ${index() + 1} / ${SONGS.length}`; },
    get playing() { return !audio.paused; },
    get now() { return { t: audio.currentTime, v: audio.volume, d: audio.duration }; },
    rate(r) { audio.playbackRate = r; }, // for tests
  };
})();

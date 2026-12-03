// UI sounds: soft bells and plucks with a short echo, synthesised with Web Audio (no audio files).
window.sfx = (() => {
  let ctx = null;
  let out = null;
  let enabled = true;
  let last = 0;

  function audio() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain();
      out.gain.value = 0.75;
      const echo = ctx.createDelay(0.3);
      const wet = ctx.createGain();
      echo.delayTime.value = 0.085;
      wet.gain.value = 0.18;
      out.connect(ctx.destination);
      out.connect(echo).connect(wet).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // A bell: one wave bends another, and the shine fades before the note does.
  function bell(freq, { at = 0, dur = 0.3, vol = 0.16, ratio = 2, pitch = 1 } = {}) {
    const a = audio();
    const t = a.currentTime + at;
    const f = freq * pitch;
    const wave = a.createOscillator();
    const shine = a.createOscillator();
    const bend = a.createGain();
    const gain = a.createGain();
    wave.frequency.value = f;
    shine.frequency.value = f * ratio;
    bend.gain.setValueAtTime(f * ratio * 0.9, t);
    bend.gain.exponentialRampToValueAtTime(1, t + dur * 0.4);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    shine.connect(bend).connect(wave.frequency);
    wave.connect(gain).connect(out);
    for (const o of [wave, shine]) { o.start(t); o.stop(t + dur + 0.03); }
  }
  const run = (notes, opt) => notes.forEach(([f, at, dur]) => bell(f, { at, dur, ...opt }));

  const sounds = {
    start: () => run([[523.25, 0, 0.9], [659.25, 0.11, 0.9], [783.99, 0.22, 0.9], [1046.5, 0.33, 1.2]], { vol: 0.17 }),
    move: () => bell(880, { dur: 0.06, vol: 0.09, ratio: 3, pitch: 0.96 + Math.random() * 0.08 }),
    select: () => run([[659.25, 0, 0.2], [987.77, 0.06, 0.36]]),
    back: () => run([[587.33, 0, 0.18], [392, 0.06, 0.3]]),
    open: () => run([[392, 0, 0.2], [523.25, 0.045, 0.22], [659.25, 0.09, 0.3]], { vol: 0.12 }),
    close: () => run([[659.25, 0, 0.18], [440, 0.06, 0.26]], { vol: 0.12 }),
    fav: () => run([[1046.5, 0, 0.25], [1318.5, 0.07, 0.3], [1568, 0.14, 0.5]], { vol: 0.12, ratio: 3 }),
    unfav: () => bell(440, { dur: 0.25, vol: 0.1 }),
    launch: () => run([[392, 0, 0.4], [523.25, 0.07, 0.4], [659.25, 0.14, 0.4], [783.99, 0.21, 0.8]], { vol: 0.13 }),
    save: () => run([[783.99, 0, 0.2], [1174.7, 0.07, 0.4]]),
    error: () => run([[233, 0, 0.22], [185, 0.1, 0.3]], { vol: 0.16, ratio: 1.5 }),
  };

  return {
    play(name) {
      if (!enabled || !sounds[name]) return;
      const now = performance.now();
      if (name === 'move' && now - last < 45) return; // avoid bursts while a key is held
      last = now;
      try { sounds[name](); } catch {}
    },
    setEnabled(v) { enabled = !!v; },
  };
})();

// Sonidos suaves de la interfaz, sintetizados con Web Audio (sin archivos).
window.sfx = (() => {
  let ctx = null;
  let enabled = true;
  let last = 0;

  function audio() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // Una nota corta con envolvente suave.
  function tone(freq, { at = 0, dur = 0.08, type = 'sine', vol = 0.05, slide = 0 } = {}) {
    const a = audio();
    const t = a.currentTime + at;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(a.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  const sounds = {
    move: () => tone(880, { dur: 0.035, type: 'triangle', vol: 0.025 }),
    select: () => { tone(660, { dur: 0.07, type: 'triangle' }); tone(990, { at: 0.06, dur: 0.1, type: 'triangle' }); },
    back: () => { tone(660, { dur: 0.06, type: 'triangle', vol: 0.04 }); tone(440, { at: 0.05, dur: 0.09, type: 'triangle', vol: 0.04 }); },
    open: () => tone(520, { dur: 0.09, type: 'sine', vol: 0.04, slide: 1.5 }),
    close: () => tone(700, { dur: 0.09, type: 'sine', vol: 0.04, slide: 0.65 }),
    fav: () => [784, 988, 1319].forEach((f, i) => tone(f, { at: i * 0.05, dur: 0.12, type: 'sine', vol: 0.035 })),
    unfav: () => tone(520, { dur: 0.1, type: 'sine', vol: 0.035, slide: 0.7 }),
    launch: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.06, dur: 0.16, type: 'square', vol: 0.018 })),
    save: () => { tone(880, { dur: 0.06, type: 'square', vol: 0.02 }); tone(1320, { at: 0.07, dur: 0.12, type: 'square', vol: 0.02 }); },
    error: () => { tone(220, { dur: 0.12, type: 'sawtooth', vol: 0.025 }); tone(180, { at: 0.1, dur: 0.16, type: 'sawtooth', vol: 0.025 }); },
  };

  return {
    play(name) {
      if (!enabled || !sounds[name]) return;
      const now = performance.now();
      if (name === 'move' && now - last < 40) return; // evita ráfagas al mantener una tecla
      last = now;
      try { sounds[name](); } catch {}
    },
    setEnabled(v) { enabled = !!v; },
  };
})();

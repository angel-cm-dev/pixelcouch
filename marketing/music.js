// Original 12-second chiptune for the PixelCouch promos (no samples, no copyright issues).
// Usage: node marketing/music.js  →  marketing/out/pixelcouch-chiptune.wav
const fs = require('fs');
const path = require('path');

const SR = 44100;
const LEN = 12;
const N = SR * LEN;
const L = new Float32Array(N);
const R = new Float32Array(N);

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
let noiseSeed = 1;
const noise = () => ((noiseSeed = (noiseSeed * 16807) % 2147483647) / 2147483647) * 2 - 1;

// Add a tone. wave: square | pulse25 | triangle | sine. pan: -1..1
function tone(t0, dur, freq, { wave = 'square', vol = 0.1, pan = 0, attack = 0.004, release = 0.06, slideTo = null, vibrato = 0 } = {}) {
  const s0 = Math.floor(t0 * SR);
  const n = Math.floor((dur + release) * SR);
  let phase = 0;
  for (let i = 0; i < n && s0 + i < N; i++) {
    const t = i / SR;
    const f = (slideTo ? freq * Math.pow(slideTo / freq, Math.min(1, t / dur)) : freq) * (1 + vibrato * Math.sin(2 * Math.PI * 5.5 * t));
    phase += f / SR;
    const p = phase % 1;
    let v;
    if (wave === 'square') v = p < 0.5 ? 1 : -1;
    else if (wave === 'pulse25') v = p < 0.25 ? 1 : -1;
    else if (wave === 'triangle') v = 4 * Math.abs(p - 0.5) - 1;
    else v = Math.sin(2 * Math.PI * p);
    const env = t < attack ? t / attack : t < dur ? 1 : Math.max(0, 1 - (t - dur) / release);
    const x = v * env * vol;
    L[s0 + i] += x * (1 - Math.max(0, pan));
    R[s0 + i] += x * (1 + Math.min(0, pan));
  }
}

function hit(t0, dur, { vol = 0.2, hp = false, pan = 0 } = {}) {
  const s0 = Math.floor(t0 * SR);
  const n = Math.floor(dur * SR);
  let prev = 0;
  for (let i = 0; i < n && s0 + i < N; i++) {
    let x = noise();
    if (hp) { const y = x - prev; prev = x; x = y; }
    const env = Math.pow(1 - i / n, 3);
    L[s0 + i] += x * env * vol * (1 - Math.max(0, pan));
    R[s0 + i] += x * env * vol * (1 + Math.min(0, pan));
  }
}

const kick = (t, vol = 0.55) => tone(t, 0.12, 150, { wave: 'sine', vol, slideTo: 38, attack: 0.001, release: 0.05 });
const snare = (t, vol = 0.22) => { hit(t, 0.16, { vol }); tone(t, 0.05, 190, { wave: 'triangle', vol: vol * 0.6, release: 0.04 }); };
const hat = (t, vol = 0.06, pan = 0.3) => hit(t, 0.04, { vol, hp: true, pan });

// ---------- 0.0–2.1 s: tense intro (minor, ticking) ----------
const introBeat = 60 / 140 / 2;
for (let t = 0; t < 2.0; t += introBeat) {
  hat(t, 0.045, -0.2);
  tone(t, 0.08, midi(36), { wave: 'triangle', vol: 0.22, release: 0.02 }); // C2 pulse
}
[0, 0.43, 0.86, 1.29].forEach((t, i) => tone(t, 0.3, midi([63, 62, 60, 59][i]), { wave: 'pulse25', vol: 0.05, vibrato: 0.01, pan: 0.2 }));
// riser into the reveal
for (let i = 0; i < 24; i++) tone(1.35 + i * 0.03, 0.03, midi(60 + i), { wave: 'square', vol: 0.025 + i * 0.0015, release: 0.01 });
hit(1.45, 0.65, { vol: 0.08, hp: true });

// ---------- 2.1–12 s: bright groove at 120 BPM ----------
const T0 = 2.1;
const BEAT = 0.5;
const CHORDS = [ // root + arp tones (C, G, Am, F, C)
  [48, [60, 64, 67, 72]], [43, [59, 62, 67, 71]], [45, [60, 64, 69, 72]], [41, [60, 65, 69, 72]], [48, [64, 67, 72, 76]],
];
const MELODY = [ // [beat offset, midi, length in beats]
  [0, 76, 1], [1, 79, 0.5], [1.5, 76, 0.5], [2, 74, 1], [3, 72, 1],
  [4, 74, 1], [5, 71, 0.5], [5.5, 74, 0.5], [6, 79, 1.5], [7.5, 77, 0.5],
  [8, 76, 1], [9, 72, 0.5], [9.5, 76, 0.5], [10, 81, 1], [11, 79, 1],
  [12, 77, 1], [13, 76, 0.5], [13.5, 74, 0.5], [14, 72, 1.5], [15.5, 74, 0.5],
  [16, 79, 0.5], [16.5, 84, 2.5],
];

// impact at the logo reveal
kick(T0, 0.7); hit(T0, 1.4, { vol: 0.16, hp: true }); tone(T0, 0.6, midi(84), { wave: 'square', vol: 0.05, slideTo: midi(96) });

CHORDS.forEach(([root, arp], bar) => {
  const b0 = T0 + bar * 4 * BEAT;
  if (b0 >= LEN) return;
  for (let s = 0; s < 16; s++) { // 16th-note arpeggio
    const t = b0 + s * BEAT / 4;
    if (t >= LEN - 0.3) break;
    tone(t, BEAT / 4 * 0.8, midi(arp[s % 4]), { wave: 'pulse25', vol: 0.035, pan: s % 2 ? 0.35 : -0.35, release: 0.02 });
  }
  for (let e = 0; e < 8; e++) { // bass on 8ths, octave jumps
    const t = b0 + e * BEAT / 2;
    if (t >= LEN - 0.3) break;
    tone(t, BEAT / 2 * 0.7, midi(root + (e % 2 ? 12 : 0)), { wave: 'triangle', vol: 0.2, release: 0.03 });
  }
  for (let b = 0; b < 4; b++) {
    const t = b0 + b * BEAT;
    if (t >= LEN - 0.3) break;
    kick(t);
    if (b % 2) snare(t);
    hat(t + BEAT / 2, 0.05);
    hat(t + BEAT / 4, 0.025, -0.3);
  }
});
MELODY.forEach(([beat, note, len]) => {
  const t = T0 + 0.25 + beat * BEAT;
  if (t < LEN - 0.4) tone(t, len * BEAT * 0.9, midi(note), { wave: 'square', vol: 0.06, vibrato: 0.006, release: 0.08 });
});

// second impact for the call to action (9.6 s)
kick(9.6, 0.7); hit(9.6, 1.2, { vol: 0.14, hp: true });
[72, 76, 79, 84].forEach((n, i) => tone(9.6 + i * 0.06, 0.25, midi(n), { wave: 'square', vol: 0.045, release: 0.1 }));

// ---------- master: fade out, soft clip, write 16-bit WAV ----------
const fadeStart = 11.0;
const out = Buffer.alloc(44 + N * 4);
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const g = (t > fadeStart ? Math.max(0, 1 - (t - fadeStart) / (LEN - fadeStart)) : 1) * 0.9;
  const l = Math.tanh(L[i] * 1.4) * g;
  const r = Math.tanh(R[i] * 1.4) * g;
  out.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  out.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
}
out.write('RIFF', 0); out.writeUInt32LE(36 + N * 4, 4); out.write('WAVE', 8);
out.write('fmt ', 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(2, 22);
out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 4, 28); out.writeUInt16LE(4, 32); out.writeUInt16LE(16, 34);
out.write('data', 36); out.writeUInt32LE(N * 4, 40);
const file = path.join(__dirname, 'out', 'pixelcouch-chiptune.wav');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, out);
console.log('✓', file);

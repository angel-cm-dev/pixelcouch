// Controller vibration. SNES games have no signal for it, so it follows the sound: hits and explosions
// stand out from what was playing a moment before. The steady beat of the music is learned and left out.
(function (root) {
  'use strict';
  class HitDetector {
    constructor() { this.reset(); }
    reset() { this.bassAvg = 0; this.allAvg = 0; this.usual = 0.04; this.last = -1e9; this.started = 0; }
    /** bass and all are loudness 0..1, t in ms. Returns the strength of a hit, 0 for none. */
    feed(bass, all, t) {
      if (!this.started) this.started = t;
      const jump = Math.max(0, bass - this.bassAvg * 1.35) + 0.6 * Math.max(0, all - this.allAvg * 1.4);
      this.bassAvg += (bass - this.bassAvg) * 0.06;
      this.allAvg += (all - this.allAvg) * 0.06;
      this.usual *= 0.9993; // slowly forgets
      if (t - this.started < 1500 || t - this.last < 140 || jump < 0.05) return 0;
      const limit = this.usual * 1.25;
      const hit = jump > limit;
      this.usual += (jump - this.usual) * (jump > this.usual ? 0.3 : 0.05); // repeated jumps become the usual
      if (!hit) return 0;
      this.last = t;
      return Math.min(1, 0.35 + jump * 1.6);
    }
  }
  const LEVEL = { off: 0, soft: 0.4, normal: 0.7, strong: 1 };
  /** Uses the motors of a controller, when it has them. */
  function shake(gp, strength, level) {
    const k = strength * (LEVEL[level] ?? LEVEL.normal);
    const motor = gp && gp.vibrationActuator;
    if (!motor || !motor.playEffect || k <= 0) return false;
    motor.playEffect('dual-rumble', { startDelay: 0, duration: Math.round(90 + 170 * strength), strongMagnitude: Math.min(1, k), weakMagnitude: Math.min(1, k * 0.6) }).catch(() => {});
    return true;
  }
  const api = { HitDetector, shake, LEVEL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.rumble = api;
})(typeof window !== 'undefined' ? window : globalThis);

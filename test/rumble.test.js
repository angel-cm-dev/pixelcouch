const test = require('node:test');
const assert = require('node:assert');
const { HitDetector, shake } = require('../renderer/rumble.js');

function run(level, ms) {
  const d = new HitDetector();
  const hits = [];
  for (let t = 1; t < ms; t += 16) { const [b, a] = level(t); const s = d.feed(b, a, t); if (s) hits.push(t); }
  return hits;
}
test('silence and steady sound never vibrate', () => {
  assert.deepEqual(run(() => [0, 0], 8000), []);
  assert.deepEqual(run(() => [0.25, 0.3], 8000), []);
});
test('an explosion vibrates', () => {
  const hits = run((t) => (t > 4000 && t < 4250 ? [0.7, 0.7] : [0.08, 0.1]), 6000);
  assert.ok(hits.length >= 1 && hits[0] >= 4000 && hits[0] < 4100, String(hits));
});
test('a steady drum beat is learned', () => {
  const beat = (t) => (t % 500 < 60 ? [0.3, 0.3] : [0.08, 0.1]);
  const hits = run(beat, 20000).filter((t) => t > 8000);
  assert.ok(hits.length <= 4, `${hits.length} of 24 beats`);
});
test('works without motors', () => {
  assert.equal(shake(null, 1, 'normal'), false);
  assert.equal(shake({ vibrationActuator: null }, 1, 'normal'), false);
  let used = null;
  const gp = { vibrationActuator: { playEffect: async (k, o) => { used = o; } } };
  assert.equal(shake(gp, 1, 'off'), false);
  assert.equal(shake(gp, 1, 'soft'), true);
  assert.equal(used.strongMagnitude, 0.4);
});

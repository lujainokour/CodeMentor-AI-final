const test = require('node:test'); const assert = require('node:assert');
const f = require('../src/CodeMentorAI.Mvc/wwwroot/js/face-hints.js');
const series = (fy, fp, n = 20) => Array.from({ length: n }, (_, i) => ({ t: i * 83, yaw: fy(i), pitch: fp(i) }));
const wave = (amp, period) => i => amp * Math.sin(2 * Math.PI * i / period);
test('a head shake (left-right twice) is a shake', () => assert.equal(f.detectGesture(series(wave(14, 8), () => 1)), 'shake'));
test('a nod (down-up) is a nod', () => assert.equal(f.detectGesture(series(() => 0.5, wave(9, 10))), 'nod'));
test('holding still, turning once or small jitter is nothing', () => {
  assert.equal(f.detectGesture(series(() => 0, () => 0)), null);
  assert.equal(f.detectGesture(series(i => i * 1.5, () => 0)), null);
  assert.equal(f.detectGesture(series(wave(3, 8), wave(2, 8))), null);
});
test('head angles come from the transformation matrix', () => {
  const a = 20 * Math.PI / 180, d = [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1];
  assert.ok(Math.abs(f.headAngles(d).yaw - 20) < 0.01); assert.ok(Math.abs(f.headAngles(d).pitch) < 0.01);
});
test('a frown with raised inner brows scores upset; a furrowed brow scores confused', () => {
  const shapes = o => Object.entries(o).map(([categoryName, score]) => ({ categoryName, score }));
  const neutral = f.moodScores(shapes({}));
  const sad = f.moodScores(shapes({ mouthFrownLeft: .6, mouthFrownRight: .6, browInnerUp: .7 }));
  const puzzled = f.moodScores(shapes({ browDownLeft: .6, browDownRight: .6, eyeSquintLeft: .4, eyeSquintRight: .4 }));
  assert.ok(sad.upset - neutral.upset > 0.12); assert.ok(puzzled.confused - neutral.confused > 0.12);
});
test('a shake with some up-down wobble is still a shake, never a nod', () => { assert.equal(f.detectGesture(series(wave(15, 8), wave(6, 9))), 'shake'); assert.notEqual(f.detectGesture(series(wave(9, 8), wave(10, 10))), 'nod'); });

// Personal training: a learner with small, gentle movements that the default thresholds miss.
const rec = (fy, fp, mood = {}, n = 36) => Array.from({ length: n }, (_, i) => ({ t: i * 83, yaw: fy(i), pitch: fp(i), confused: (mood.confused || 0.1) + 0.01 * Math.sin(i), upset: (mood.upset || 0.05) + 0.01 * Math.cos(i) }));
const jitter = i => 0.8 * Math.sin(i * 1.7);
const gentle = { neutral: rec(jitter, jitter), nod: rec(jitter, wave(3.5, 10)), shake: rec(wave(5, 8), jitter), confused: rec(jitter, jitter, { confused: 0.19 }), upset: rec(jitter, jitter, { upset: 0.12 }) };
test('defaults miss a gentle learner; training on their own moves finds every move with no false alarm when still', () => {
  const before = f.evaluate(gentle, f.DEFAULTS);
  assert.equal(before.nod, false); assert.equal(before.shake, false); assert.equal(before.confused, false);
  const { profile } = f.fit(gentle), after = f.evaluate(gentle, profile);
  assert.deepEqual([after.nod, after.shake, after.nodNotShake, after.confused, after.upset], [true, true, true, true, true]);
  assert.equal(after.stillFalseMoves, 0); assert.equal(after.stillFalseConfused, 0); assert.equal(after.stillFalseUpset, 0);
});
test('a look that does not differ from the still face keeps the default instead of guessing', () => {
  const { profile, notes } = f.fit({ ...gentle, confused: rec(jitter, jitter) });
  assert.equal(profile.confused, f.DEFAULTS.confused); assert.ok(notes.some(n => n.startsWith('confused')));
});

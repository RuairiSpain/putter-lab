import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../sim.js';
import { analyse, split } from '../metrics.js';

const close = (a, b, tol, name) => assert.ok(Math.abs(a - b) <= tol, `${name}: got ${a.toFixed(3)}, want ${b}`);
for (const p of [{ face: -2, path: 1, ballDir: -1.5 }, { face: 1.5, path: -2, ballDir: 1 }]) {
  test(`synthetic stroke face ${p.face}`, () => {
    const m = analyse(simulate(p), { ballPx: 40, hand: 'R' });
    close(m.face, p.face, 0.3, 'face');
    close(m.path, p.path, 0.5, 'path');
    close(m.ballDir, p.ballDir, 0.1, 'ball direction');
    close(m.ballSpeed, 1.6, 0.03, 'ball speed');
    close(m.back, 0.75, 0.06, 'backswing time');
    close(m.down, 0.375, 0.03, 'downswing time');
    close(m.backMM, 200, 3, 'backswing length');
    close(m.putterSpeed, 200 * Math.PI / 0.75 / 1000, 0.05, 'putter speed');
  });
}
test('a ball that never moves is rejected', () => {
  const f = simulate().map(r => ({ ...r, ball: { x: 480, y: 270 } }));
  assert.throws(() => analyse(f, { ballPx: 40, hand: 'R' }), /did not move/);
});

test('one recording with three putts is split into three', () => {
  const faces = [-2, 0, 2], all = [];
  let t0 = 0;
  for (const face of faces) {
    const putt = simulate({ face }), start = putt[0];
    if (all.length) {
      const last = all.at(-1);
      const mix = (p, q, k) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
      for (let i = 1; i <= 240; i++) all.push({ t: t0 + i / 240, ball: null, a: mix(last.a, start.a, i / 240), b: mix(last.b, start.b, i / 240) });
      t0 += 1;
    }
    putt.forEach(r => all.push({ ...r, t: r.t + t0 }));
    t0 = all.at(-1).t + 1 / 240;
  }
  const { putts, skipped } = split(all, { ballPx: 40, hand: 'R' });
  assert.equal(putts.length, 3);
  assert.equal(skipped, 0);
  putts.forEach((m, i) => { close(m.face, faces[i], 0.3, 'face'); close(m.back, 0.75, 0.06, 'back'); });
});

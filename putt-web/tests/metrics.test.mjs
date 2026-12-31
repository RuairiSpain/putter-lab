import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../sim.js';
import { analyse } from '../metrics.js';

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

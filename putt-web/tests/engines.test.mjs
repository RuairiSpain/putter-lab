import test from 'node:test';
import assert from 'node:assert/strict';
import { run, scene, canvas, show, TRUTH, HOME, PPM } from './scene.mjs';
import { grey } from '../facetrack.js';
import { background } from '../detect.js';
import { current, loadOpenCv } from '../engine.js';

const opencv = await loadOpenCv();
const close = (a, b, tol, name) => assert.ok(Math.abs(a - b) <= tol, `${name}: got ${a.toFixed(3)}, want ${b}`);
const picture = (make, t) => { const ctx = canvas(); show(ctx, make(t), false); return ctx; };

for (const engine of [current, opencv]) {
  const make = scene({ face: 0, path: 0, noise: 3 });
  const empty = picture(make, 0.5), addressed = picture(make, 5);

  test(`${engine.name}: a tap near the ball finds it`, () => {
    const ball = engine.fitBall(grey(empty), { x: HOME.x + 8, y: HOME.y - 6 });
    close(ball.x, HOME.x, 2, 'x'); close(ball.y, HOME.y, 2, 'y'); close(ball.r, 20, 2.5, 'radius');
  });

  test(`${engine.name}: a tap on bare mat finds nothing`, () => {
    assert.equal(engine.fitBall(grey(empty), { x: 120, y: 420 }), null);
  });

  test(`${engine.name}: finds the face of the putter behind the ball`, () => {
    const img = grey(empty), bg = background(img.rgba, img.w, img.h, engine.fitBall(img, HOME));
    const face = engine.findPutter(bg, grey(addressed).rgba);
    assert.equal(face.side, 1);
    close((face.a.x + face.b.x) / 2, HOME.x + 24, 3, 'face position');
    close((face.a.y + face.b.y) / 2, HOME.y, 6, 'face centre');
    close(Math.atan2(face.b.x - face.a.x, face.b.y - face.a.y) * 180 / Math.PI, 0, 2, 'face angle');
    close((face.b.y - face.a.y) / PPM, 104, 12, 'face length in mm');
  });

  for (const [name, o] of Object.entries({ plain: {}, mirrored: { side: -1 }, open: { face: 3, path: -2, ballDir: 2 } })) {
    test(`${engine.name}: measures a simulated putt (${name})`, () => {
      const want = { ...TRUTH, ...o }, { putt, states } = run(engine, o);
      assert.ok(putt, states.slice(-3).join(' > '));
      close(putt.face, want.face, 0.8, 'face');
      close(putt.path, want.path, 0.8, 'path');
      close(putt.ballDir, want.ballDir, 0.3, 'ball direction');
      close(putt.ballSpeed, want.ballSpeed, 0.08, 'ball speed');
    });
  }
}

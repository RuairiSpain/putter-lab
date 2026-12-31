// Synthetic strokes, used by the demo button and the tests.
export function simulate({ face = -0.5, path = 1.5, ballDir = -0.3, back = 0.75, down = 0.375,
  backMM = 200, ballMS = 1.6, fps = 240, ballPx = 40 } = {}) {
  const px = ballPx / 42.67, home = { x: 480, y: 270 }, frames = [];
  const still = 0.3, ti = still + back + down;
  const peak = backMM * Math.PI / (2 * down) / 1000;          // m/s at impact
  const rad = d => d * Math.PI / 180;
  for (let i = 0; i < (ti + 0.6) * fps; i++) {
    const t = i / fps;
    let s;                                                     // mm along target
    if (t < still) s = 0;
    else if (t < still + back) s = -backMM * (1 - Math.cos(Math.PI * (t - still) / back)) / 2;
    else if (t < ti) s = -backMM * Math.cos((t - still - back) / down * Math.PI / 2);
    else s = backMM * 1.3 * Math.sin(Math.min(Math.PI / 2, (t - ti) * peak * 1000 / (backMM * 1.3)));
    const l = s * Math.tan(rad(path)) - 0.00012 * s * s;       // slight arc
    const th = rad(face + (s / backMM) * (s < 0 ? 5 : 3));
    const c = { x: home.x + (s - 32) * px, y: home.y + l * px };
    const half = 40 * px, tx = -Math.sin(th), ty = Math.cos(th);
    const d = t <= ti ? 0 : ballMS * 1000 * (t - ti);
    frames.push({ t,
      ball: { x: home.x + d * Math.cos(rad(ballDir)) * px, y: home.y + d * Math.sin(rad(ballDir)) * px },
      a: { x: c.x + tx * half, y: c.y + ty * half }, b: { x: c.x - tx * half, y: c.y - ty * half } });
  }
  return frames;
}

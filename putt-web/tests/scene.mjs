// Simulated putting camera for Node: renders RGBA frames with a known stroke and runs them through Live.
import { Live } from '../live.js';
import { turn } from '../detect.js';

globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };

export const W = 960, H = 540, FPS = 60, PPM = 40 / 42.67, HOME = { x: 480, y: 270 }, BACK_MM = 200;
export const TRUTH = { face: -2, path: 1.5, ballDir: -1.5, back: 0.75, down: 0.375, ballSpeed: 1.6 };

const random = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Fill a convex polygon with soft edges. */
function poly(d, pts, [r, g, b]) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  let area = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
  const edges = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]), s = Math.sign(area) / len;
    return [-(q[1] - p[1]) * s, (q[0] - p[0]) * s, p[0], p[1]];       // inward normal and a point
  });
  for (let y = Math.max(0, Math.floor(Math.min(...ys) - 1)); y <= Math.min(H - 1, Math.ceil(Math.max(...ys) + 1)); y++)
    for (let x = Math.max(0, Math.floor(Math.min(...xs) - 1)); x <= Math.min(W - 1, Math.ceil(Math.max(...xs) + 1)); x++) {
      let cover = 1;
      for (const [nx, ny, px, py] of edges) cover = Math.min(cover, nx * (x - px) + ny * (y - py) + 0.5);
      if (cover <= 0) continue;
      const i = (y * W + x) * 4;
      d[i] += (r - d[i]) * cover; d[i + 1] += (g - d[i + 1]) * cover; d[i + 2] += (b - d[i + 2]) * cover;
    }
}
function disc(d, cx, cy, radius, colour) {
  for (let y = Math.max(0, Math.floor(cy - radius - 1)); y <= Math.min(H - 1, Math.ceil(cy + radius + 1)); y++)
    for (let x = Math.max(0, Math.floor(cx - radius - 1)); x <= Math.min(W - 1, Math.ceil(cx + radius + 1)); x++) {
      const cover = Math.min(1, radius + 0.5 - Math.hypot(x - cx, y - cy));
      if (cover <= 0) continue;
      const i = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) d[i + c] += (colour[c] - d[i + c]) * cover;
    }
}

function makeMat(rand) {
  const d = new Uint8ClampedArray(W * H * 4);
  const coarse = Array.from({ length: 482 * 272 }, () => (rand() - 0.5) * 34);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = coarse[(y >> 1) * 482 + (x >> 1)], i = (y * W + x) * 4;
    d[i] = 50 + n; d[i + 1] = 90 + n; d[i + 2] = 40 + n; d[i + 3] = 255;
  }
  for (const x of [250, 340, 620, 700]) disc(d, x, 270, 7, [235, 235, 235]);     // printed dots on the mat
  poly(d, [[0, 147], [W, 147], [W, 152], [0, 152]], [200, 210, 200]);
  return d;
}

/**
 * o: {face, path, ballDir, back, down, ballSpeed, side (1: putter right of the ball), noise, shaft, light, seed}
 * Returns frame(t) -> RGBA pixels. The putter slides in from 2 s to 3.5 s and the stroke starts at 6 s.
 */
export function scene(o = {}) {
  const p = { ...TRUTH, side: 1, noise: 3, shaft: true, light: 0, seed: 1, ...o };
  const rand = random(p.seed), mat = makeMat(rand);
  const noise = Int8Array.from({ length: 65536 }, () => Math.round((rand() - 0.5) * 2 * p.noise));
  const start = 6, strike = start + p.back + p.down;
  return t => {
    const d = mat.slice(), side = p.side;
    let s = 0, lateral = 0, th = p.face * Math.PI / 180;
    if (t >= start && t < start + p.back) s = -BACK_MM * (1 - Math.cos(Math.PI * (t - start) / p.back)) / 2;
    else if (t >= start + p.back && t < strike) s = -BACK_MM * Math.cos((t - start - p.back) / p.down * Math.PI / 2);
    else if (t >= strike) s = BACK_MM * 1.3 * Math.sin(Math.min(Math.PI / 2, (t - strike) * BACK_MM * Math.PI / (2 * p.down) / (BACK_MM * 1.3)));
    if (t >= start) { lateral = s * Math.tan(p.path * Math.PI / 180); th = (p.face + s / BACK_MM * (s < 0 ? 5 : 3)) * Math.PI / 180; }
    const slide = t < 3.5 ? 250 * Math.min(1, Math.max(0, (3.5 - t) / 1.5)) : 0;
    if (t >= 2) {
      const fx = HOME.x + side * (24 - s * PPM + slide), fy = HOME.y - side * lateral * PPM, n = [Math.cos(th), Math.sin(th)];
      const at = (u, v) => [fx + side * (n[0] * v - n[1] * u) * PPM, fy + side * (n[1] * v + n[0] * u) * PPM];
      poly(d, [at(-52, 0), at(52, 0), at(52, 28), at(-52, 28)], [175, 172, 168]);
      poly(d, [at(-30, 28), at(30, 28), at(18, 55), at(-18, 55)], [60, 60, 65]);
      poly(d, [at(-2, 4), at(2, 4), at(2, 50), at(-2, 50)], [235, 235, 235]);
      if (p.shaft) poly(d, [at(52, 2), at(230, 2), at(230, 12), at(52, 12)], [150, 150, 155]);
    }
    const gone = Math.max(0, t - strike) * p.ballSpeed * 1000 * PPM, a = p.ballDir * Math.PI / 180;
    disc(d, HOME.x - side * gone * Math.cos(a), HOME.y - side * gone * Math.sin(a), 20, [245, 245, 245]);
    const gain = 1 + p.light * Math.sin(t * 1.7), shift = Math.floor(rand() * 65536);
    if (p.noise || p.light) for (let i = 0, j = shift; i < d.length; i += 4, j = (j + 1) & 65535)
      for (let c = 0; c < 3; c++) d[i + c] = d[i + c] * gain + noise[(j + c * 7919) & 65535];
    return d;
  };
}

/** A stand-in for the page's processing canvas. */
export function canvas() {
  const ctx = {
    canvas: { width: W, height: H }, data: null,
    getImageData(x, y, w, h) {
      const full = this.canvas.width;
      if (!x && !y && w === full && h === this.canvas.height) return new ImageData(this.data.slice(), w, h);
      const out = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) out.set(this.data.subarray(((y + row) * full + x) * 4, ((y + row) * full + x + w) * 4), row * w * 4);
      return new ImageData(out, w, h);
    },
    putImageData(img) { this.data = img.data; }
  };
  return ctx;
}

/** Show a frame on the canvas, turned if Live asked for that. */
export function show(ctx, d, turned) {
  ctx.canvas.width = turned ? H : W; ctx.canvas.height = turned ? W : H;
  ctx.data = turned ? turn({ d, w: W, h: H, shift: 0, ball: { x: 0, y: 0, r: 1 } }, true).d : d;
}

/** Run one putt. o also takes {engine, drop (chance a frame is skipped), cross (stroke up and down)}. */
export function run(engine, o = {}) {
  const make = scene(o), rand = random((o.seed || 1) + 99), ctx = canvas();
  const out = { putt: null, states: [], ms: 0, frames: 0 };
  const live = new Live({ engine, hand: 'R', zeroAtAddress: false, onReady() {}, onPutt: m => { out.putt = m; }, onStatus: s => out.states.push(s) });
  for (let i = 0; i < 10.5 * FPS && !out.putt; i++) {
    const t = i / FPS;
    if (o.drop && t > 6 && rand() < o.drop) continue;
    let d = make(t);
    if (o.cross) d = turn({ d, w: W, h: H, shift: 0, ball: { x: 0, y: 0, r: 1 } }, false).d;
    if (o.cross) {                                   // the upright frame: 540 wide, 960 high
      ctx.canvas.width = live.turned ? W : H; ctx.canvas.height = live.turned ? H : W;
      ctx.data = live.turned ? turn({ d, w: H, h: W, shift: 0, ball: { x: 0, y: 0, r: 1 } }, true).d : d;
    } else show(ctx, d, live.turned);
    if (i === 30) live.tap(o.cross ? { x: HOME.y + 3, y: W - HOME.x - 2 } : { x: HOME.x + 3, y: HOME.y - 2 });
    const before = performance.now();
    live.frame(ctx, t);
    out.ms += performance.now() - before; out.frames++;
  }
  out.live = live;
  return out;
}

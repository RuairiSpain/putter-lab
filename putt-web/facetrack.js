// Markerless tracking: rigid (x, y, angle) alignment of the putter head patch.
// Inverse compositional Lucas-Kanade on greyscale, coarse to fine.

export function grey(ctx) {
  const { width: w, height: h } = ctx.canvas, d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  return { g, w, h, rgba: d };
}
function half({ g, w, h }) {
  const W = w >> 1, H = h >> 1, out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = 2 * y * w + 2 * x;
    out[y * W + x] = (g[i] + g[i + 1] + g[i + w] + g[i + w + 1]) / 4;
  }
  return { g: out, w: W, h: H };
}
function sample({ g, w, h }, x, y) {
  if (x < 0 || y < 0 || x >= w - 1.001 || y >= h - 1.001) return NaN;
  const i = x | 0, j = y | 0, fx = x - i, fy = y - j, k = j * w + i;
  return (g[k] * (1 - fx) + g[k + 1] * fx) * (1 - fy) + (g[k + w] * (1 - fx) + g[k + w + 1] * fx) * fy;
}

/** Move the two tapped points onto the strongest nearby edge: the front of the face. */
export function snap(img, a, b, ball, ballR) {
  const len = Math.hypot(b.x - a.x, b.y - a.y), t = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }, n = { x: -t.y, y: t.x };
  const pts = [];
  for (let s = 0.05 * len; s <= 0.95 * len; s += 2) {
    const px = a.x + t.x * s, py = a.y + t.y * s;
    if (Math.hypot(px - ball.x, py - ball.y) < ballR + 8) continue;
    const grad = o => Math.abs(sample(img, px + n.x * (o + 1), py + n.y * (o + 1)) - sample(img, px + n.x * (o - 1), py + n.y * (o - 1)));
    let best = 0, at = 0;
    for (let o = -6; o <= 6; o++) { const v = grad(o) || 0; if (v > best) { best = v; at = o; } }
    if (best < 20 || Math.abs(at) === 6) continue;
    const l = grad(at - 1), r = grad(at + 1), d = l - 2 * best + r;
    pts.push({ s, o: at + (d ? 0.5 * (l - r) / d : 0) });
  }
  if (pts.length < 8) return [a, b];
  let use = pts, m = 0, c = 0;
  for (let pass = 0; pass < 3; pass++) {
    const ms = use.reduce((q, p) => q + p.s, 0) / use.length, mo = use.reduce((q, p) => q + p.o, 0) / use.length;
    m = use.reduce((q, p) => q + (p.s - ms) * (p.o - mo), 0) / use.reduce((q, p) => q + (p.s - ms) ** 2, 0);
    c = mo - m * ms;
    use = pts.filter(p => Math.abs(p.o - m * p.s - c) < 1.5);
    if (use.length < 8) return [a, b];
  }
  const move = (p, s) => ({ x: p.x + n.x * (m * s + c), y: p.y + n.y * (m * s + c) });
  return [move(a, 0), move(b, len)];
}

/** a, b: ends of the face. ball: used to tell which side of the face is the back of the head. */
export function learnFace(first, a, b, ball, ballR) {
  [a, b] = snap(first, a, b, ball, ballR);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 40) throw new Error('Tap the two far ends of the face.');
  const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const t = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  let n = { x: -t.y, y: t.x };
  if ((ball.x - c.x) * n.x + (ball.y - c.y) * n.y > 0) n = { x: -n.x, y: -n.y };   // n points away from the ball
  // Reach well back over the head, where sight lines and shape pin down the angle. Coloured pixels there
  // are mat showing past a narrow head, which does not move with the putter, so they are left out.
  const depth = Math.max(16, len * 0.7);
  const mat = (x, y) => {
    const i = (Math.round(y) * first.w + Math.round(x)) * 4, d = first.rgba;
    const max = Math.max(d[i], d[i + 1], d[i + 2]);
    return max - Math.min(d[i], d[i + 1], d[i + 2]) >= Math.max(30, max * 0.28);
  };
  const levels = [first, half(first)].map((img, L) => {
    const k = 1 / (1 << L), pts = [];
    for (let v = -1.5 * k; v <= depth * k; v += 1)
      for (let u = -0.48 * len * k; u <= 0.48 * len * k; u += 1) {
        const x = (t.x * u + n.x * v), y = (t.y * u + n.y * v);       // offset from face centre
        if (v > 4 * k && mat(c.x + x / k, c.y + y / k)) continue;
        const X = c.x * k + x - (L ? 0.25 : 0), Y = c.y * k + y - (L ? 0.25 : 0);
        const val = sample(img, X, Y);
        const gx = (sample(img, X + 1, Y) - sample(img, X - 1, Y)) / 2, gy = (sample(img, X, Y + 1) - sample(img, X, Y - 1)) / 2;
        if (val === val && gx === gx && gy === gy) pts.push({ x, y, val, j: [gx, gy, gx * -y + gy * x] });
      }
    const mean = pts.reduce((s, p) => s + p.val, 0) / pts.length;
    const sd = Math.sqrt(pts.reduce((s, p) => s + (p.val - mean) ** 2, 0) / pts.length);
    const H = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const p of pts) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) H[i * 3 + j] += p.j[i] * p.j[j];
    return { pts, mean, sd, H };
  });
  if (levels[0].sd < 8) throw new Error('The putter head is too plain or too like the mat to track.');
  const state = { x: c.x, y: c.y, th: 0 };
  return { levels, state, start: { ...state }, prev: { ...state }, len, t };
}

function solve(H, g) {
  const det = m => m[0]*(m[4]*m[8]-m[5]*m[7]) - m[1]*(m[3]*m[8]-m[5]*m[6]) + m[2]*(m[3]*m[7]-m[4]*m[6]);
  const D = det(H);
  if (!D) return null;
  return [0, 1, 2].map(k => det(H.map((v, i) => i % 3 === k ? g[i / 3 | 0] : v)) / D);
}

function align(img, level, s, k, L) {
  let score = 0;
  const vals = new Float32Array(level.pts.length);
  for (let it = 0; it < 30; it++) {
    const cos = Math.cos(s.th), sin = Math.sin(s.th);
    let n = 0, sum = 0, sq = 0;
    level.pts.forEach((p, i) => {
      const v = sample(img, s.x * k + cos * p.x - sin * p.y - (L ? 0.25 : 0), s.y * k + sin * p.x + cos * p.y - (L ? 0.25 : 0));
      vals[i] = v;
      if (v === v) { n++; sum += v; sq += v * v; }
    });
    if (n < level.pts.length * 0.8) return 0;
    const mean = sum / n, sd = Math.sqrt(Math.max(1e-6, sq / n - mean * mean));
    const g = [0, 0, 0];
    let dot = 0;
    level.pts.forEach((p, i) => {
      if (vals[i] !== vals[i]) return;
      const norm = (vals[i] - mean) / sd;
      dot += norm * (p.val - level.mean) / level.sd;
      const e = norm * level.sd + level.mean - p.val;                   // brightness-independent error
      g[0] += p.j[0] * e; g[1] += p.j[1] * e; g[2] += p.j[2] * e;
    });
    score = dot / n;
    const d = solve(level.H, g);
    if (!d) return 0;
    // Compose with the inverse of the template update.
    const dth = -d[2], c = Math.cos(s.th + dth), si = Math.sin(s.th + dth);
    s.x -= (c * d[0] - si * d[1]) / k;
    s.y -= (si * d[0] + c * d[1]) / k;
    s.th += dth;
    if (Math.abs(d[0]) < 0.005 && Math.abs(d[1]) < 0.005 && Math.abs(d[2]) < 0.0001) break;
  }
  return score;
}

/** Returns the two face ends in this frame, or null if the head was lost. */
export function stepFace(img, model) {
  const { state, prev } = model;
  const small = half(img);
  const attempt = guess => {
    const s = { ...guess };
    align(small, model.levels[1], s, 0.5, 1);
    return { s, score: align(img, model.levels[0], s, 1, 0) };
  };
  let { s, score } = attempt({ x: 2 * state.x - prev.x, y: 2 * state.y - prev.y, th: 2 * state.th - prev.th });
  const poor = () => !(score > 0.6) || Math.hypot(s.x - state.x, s.y - state.y) > 90;
  // A live camera drops frames, so the head may be further on than predicted, or barely moved.
  for (const k of [0, 2]) {
    if (!poor()) break;
    ({ s, score } = attempt({ x: state.x + k * (state.x - prev.x), y: state.y + k * (state.y - prev.y), th: state.th + k * (state.th - prev.th) }));
  }
  if (poor()) {
    // Lost: see whether the putter is back at address.
    ({ s, score } = attempt(model.start));
    if (!(score > 0.75)) { model.prev = { ...state }; return null; }
    Object.assign(state, s);
  }
  model.prev = { ...state };
  Object.assign(state, s);
  const cos = Math.cos(s.th), sin = Math.sin(s.th);
  const dx = (cos * model.t.x - sin * model.t.y) * model.len / 2, dy = (sin * model.t.x + cos * model.t.y) * model.len / 2;
  return { a: { x: s.x - dx, y: s.y - dy }, b: { x: s.x + dx, y: s.y + dy } };
}

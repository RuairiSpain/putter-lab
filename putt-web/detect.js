// Live mode vision: fit the ball around one tap, then find the putter as whatever is new in the picture.

const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/**
 * The circle around a tap that was near the middle of the ball. Tries centres and radii and keeps the one
 * whose outline has the strongest edge most of the way round. img is {g, w, h} greyscale.
 */
export function fitBall({ g, w, h }, tap) {
  const at = (x, y) => g[Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))];
  const rays = Array.from({ length: 40 }, (_, i) => [Math.cos(i * Math.PI / 20), Math.sin(i * Math.PI / 20)]);
  // Lower quartile of the inside-to-outside step, so a quarter of the outline may be in shadow.
  const score = (x, y, r) => {
    const v = rays.map(([c, s]) => at(x + c * (r - 2), y + s * (r - 2)) - at(x + c * (r + 2), y + s * (r + 2))).sort((a, b) => a - b);
    return v[10];
  };
  let best = { s: 20 };
  const search = (cx, cy, reach, step, r0, r1) => {
    for (let y = cy - reach; y <= cy + reach; y += step)
      for (let x = cx - reach; x <= cx + reach; x += step)
        for (let r = r0; r <= r1; r++) {
          const s = score(x, y, r);
          // The tap is meant to be central, so prefer circles centred near it.
          const v = s * (1 - 0.3 * Math.min(1, Math.hypot(x - tap.x, y - tap.y) / (r || 1)));
          if (v > best.s) best = { s: v, x, y, r };
        }
  };
  search(tap.x, tap.y, 16, 2, 9, 55);
  if (!best.r) return null;
  search(best.x, best.y, 2, 0.5, best.r - 2, best.r + 2);
  return { x: best.x, y: best.y, r: best.r };
}

/** Remember the scene with the ball in it and no putter. rgba is a copy the caller will not change. */
export function background(rgba, w, h, ball) {
  return { d: rgba, w, h, ball, shift: 0 };
}

/** The same scene turned a quarter turn: clockwise, or back again. */
export function turn({ d, w, h, ball, shift }, clockwise) {
  const from = new Uint32Array(d.buffer, d.byteOffset, w * h), out = new Uint8ClampedArray(d.length), to = new Uint32Array(out.buffer);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) to[clockwise ? x * h + h - 1 - y : (w - 1 - x) * h + y] = from[y * w + x];
  const b = ball && (clockwise ? { x: h - ball.y, y: ball.x, r: ball.r } : { x: ball.y, y: w - ball.x, r: ball.r });
  return { d: out, w: h, h: w, ball: b, shift };
}

/** Overall brightness change since the background, so auto-exposure does not look like a new object. */
export function exposure(bg, d) {
  const v = [];
  for (let i = 0; i < d.length; i += 4 * 97) v.push(lum(d, i) - lum(bg.d, i));
  return bg.shift = v.sort((a, b) => a - b)[v.length >> 1];
}

/** Is the ball still on its spot? Compares the middle of the ball with the background. */
export function ballThere(bg, d) {
  const { x, y, r } = bg.ball, k = r * 0.65;
  let n = 0, same = 0;
  for (let j = Math.round(y - k); j <= y + k; j++)
    for (let i = Math.round(x - k); i <= x + k; i++) {
      if (i < 0 || j < 0 || i >= bg.w || j >= bg.h || Math.hypot(i - x, j - y) > k) continue;
      const p = (j * bg.w + i) * 4;
      n++;
      if (Math.abs(lum(d, p) - lum(bg.d, p) - bg.shift) < 40) same++;
    }
  return same > n * 0.7;
}

/**
 * The front edge of the putter head: the straight line on the ball side of a new object close to the ball.
 * Only the area round the ball is searched, so shadows and movement elsewhere in the picture are ignored.
 * Returns {a, b, side} with a above b, and side = 1 if the putter is right of the ball, or null.
 */
export function findPutter(bg, d) {
  const { w, h, ball } = bg, S = 2, W = w / S | 0, H = h / S | 0, reach = ball.r * 8;
  const on = new Uint8Array(W * H);
  for (let y = Math.max(0, (ball.y - reach) / S | 0); y < Math.min(H, (ball.y + reach) / S); y++)
    for (let x = Math.max(0, (ball.x - reach) / S | 0); x < Math.min(W, (ball.x + reach) / S); x++) {
      const p = (y * S * w + x * S) * 4;
      const r = d[p] - bg.d[p] - bg.shift, g = d[p + 1] - bg.d[p + 1] - bg.shift, b = d[p + 2] - bg.d[p + 2] - bg.shift;
      if (Math.max(Math.abs(r), Math.abs(g), Math.abs(b)) < 34) continue;
      // A shadow dims all three colours by about the same proportion, and not by much.
      const k = [0, 1, 2].map(c => (d[p + c] + 1) / (bg.d[p + c] + 1));
      if (Math.max(...k) < 0.92 && Math.min(...k) > 0.55 && Math.max(...k) - Math.min(...k) < 0.14) continue;
      if (Math.hypot(x * S - ball.x, y * S - ball.y) > ball.r + 3) on[y * W + x] = 1;
    }
  const blobs = [];
  for (let s = 0; s < W * H; s++) {
    if (!on[s]) continue;
    const blob = [s]; on[s] = 0;
    for (let n = 0; n < blob.length; n++) {
      const i = blob[n], x = i % W;
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W])
        if (j >= 0 && j < W * H && on[j]) { on[j] = 0; blob.push(j); }
    }
    if (blob.length * S * S >= ball.r * ball.r * 2) blobs.push(blob);
  }
  // Of the few biggest, take the face that sits nearest behind the ball.
  let nearest = null, miss = Infinity;
  for (const blob of blobs.sort((p, q) => q.length - p.length).slice(0, 4)) {
    const face = frontEdge(blob, ball, W, S);
    if (!face) continue;
    const along = Math.abs((face.a.y + face.b.y) / 2 - ball.y), gap = Math.abs((face.a.x + face.b.x) / 2 - ball.x);
    if (along + gap < miss) { miss = along + gap; nearest = face; }
  }
  return nearest;
}

function frontEdge(best, ball, W, S) {
  const xs = best.map(i => i % W * S).sort((a, b) => a - b);
  const side = Math.sign(xs[xs.length >> 1] - ball.x) || 1;
  // In each row, the new pixel nearest the ball's side.
  const lead = new Map(), at = new Map();
  for (const i of best) {
    const x = i % W * S, y = (i / W | 0) * S, u = (x - ball.x) * side;
    if (u > 0 && !(u >= lead.get(y))) { lead.set(y, u); at.set(y, i); }
  }
  // A head is deep behind its face; a shaft lying in line with the face is thin, so drop those rows.
  const part = new Set(best);
  for (const [y, i] of at) {
    let depth = 0, miss = 0;
    for (let n = 0; miss < 3 && depth < ball.r * 2; n++) {
      if (part.has(i + side * n)) { depth = (n + 1) * S; miss = 0; } else miss++;
    }
    if (depth < ball.r * 0.9) lead.delete(y);
  }
  const pts = [...lead].map(([y, u]) => ({ y, u })).sort((p, q) => p.y - q.y);
  // The longest straight run among those points, within 15 degrees of vertical.
  let found = null;
  const gap = Math.max(1, pts.length / 24 | 0);
  for (let i = 0; i < pts.length; i += gap)
    for (let j = i + 1; j < pts.length; j += gap) {
      const p = pts[i], q = pts[j];
      if (q.y - p.y < ball.r) continue;
      const m = (q.u - p.u) / (q.y - p.y);
      if (Math.abs(m) > 0.27) continue;
      const fits = pts.filter(o => Math.abs(o.u - p.u - m * (o.y - p.y)) < 3);
      // A gap wider than the ball ends the run. The ball itself hides part of a touching face.
      let from = 0, run = [];
      for (let k = 1; k <= fits.length; k++)
        if (k === fits.length || fits[k].y - fits[k - 1].y > ball.r * 2.6) {
          if (k - from > run.length) run = fits.slice(from, k);
          from = k;
        }
      if (!found || run.length > found.length) found = run;
    }
  if (!found || found.at(-1).y - found[0].y < ball.r * 3) return null;   // a face is wider than the ball
  const my = found.reduce((s, p) => s + p.y, 0) / found.length, mu = found.reduce((s, p) => s + p.u, 0) / found.length;
  const m = found.reduce((s, p) => s + (p.y - my) * (p.u - mu), 0) / found.reduce((s, p) => s + (p.y - my) ** 2, 0);
  const end = y => ({ x: ball.x + side * (mu + m * (y - my)), y });
  return { a: end(found[0].y), b: end(found.at(-1).y + S - 1), side };
}

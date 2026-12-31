// Find the ball, then the putter face (or two dots) next to it, without any taps.

/** All blobs where mask(r, g, b) is true, inside the central part of the frame. */
function blobs(ctx, mask) {
  const { width: W, height: H } = ctx.canvas;
  const x0 = W * 0.15 | 0, y0 = H * 0.1 | 0, w = W * 0.7 | 0, h = H * 0.8 | 0;
  const d = ctx.getImageData(x0, y0, w, h).data;
  const on = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) on[i] = mask(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) ? 1 : 0;
  const out = [];
  for (let s = 0; s < w * h; s++) {
    if (!on[s]) continue;
    const stack = [s]; on[s] = 0;
    let n = 0, sx = 0, sy = 0, a = w, b = 0, c = h, e = 0, edge = false;
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = i / w | 0;
      n++; sx += x; sy += y; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y);
      if (!x || !y || x === w - 1 || y === h - 1) edge = true;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y ? i - w : -1, y < h - 1 ? i + w : -1])
        if (j >= 0 && on[j]) { on[j] = 0; stack.push(j); }
    }
    out.push({ x: x0 + sx / n + 0.5, y: y0 + sy / n + 0.5, area: n, bw: b - a + 1, bh: e - c + 1, edge });
  }
  return out;
}

/**
 * The bright, round blob nearest the centre crosshair. Printed dots on a mat are smaller than a ball,
 * so anything under 24 px wide is ignored.
 */
export function findBall(ctx) {
  const { width: W, height: H } = ctx.canvas;
  const off = q => Math.hypot(q.x - W / 2, q.y - H / 2);
  let best = null;
  for (const thr of [215, 185, 155]) {
    for (const q of blobs(ctx, (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b > thr)) {
      const fill = q.area / (q.bw * q.bh);
      if (q.edge || q.bw < 24 || q.bw > 90 || Math.abs(q.bw / q.bh - 1) > 0.2 || fill < 0.68 || fill > 0.86 || off(q) > W * 0.18) continue;
      // The same object at a lower threshold is larger and closer to its true outline.
      const same = best && Math.hypot(q.x - best.x, q.y - best.y) < 8;
      if (!best || (same ? q.area > best.area : off(q) < off(best) - 8)) best = q;
    }
  }
  return best && { x: best.x, y: best.y, r: (best.bw + best.bh) / 4 };
}

/**
 * The nearest strong, straight, near-vertical edge beside the ball.
 * A putter is metal, black or white, so the edge must have colourless pixels behind it. That rejects
 * the straight borders between stripes on a putting mat.
 * img is a grey image {g, w, h}, rgba the same frame in colour. Returns the two ends, and side = -1 (face left of ball) or 1.
 */
export function findFace(img, rgba, ball) {
  const { g, w, h } = img;
  const pale = (x, y) => {
    const i = (Math.round(y) * w + Math.round(x)) * 4, r = rgba[i], gr = rgba[i + 1], b = rgba[i + 2];
    const max = Math.max(r, gr, b);
    return max - Math.min(r, gr, b) < Math.max(30, max * 0.28);
  };
  const grad = (x, y) => {
    const i = Math.round(x), j = Math.round(y);
    return i < 1 || j < 0 || i >= w - 1 || j >= h ? 0 : 2 * Math.max(Math.abs(g[j * w + i + 1] - g[j * w + i]), Math.abs(g[j * w + i] - g[j * w + i - 1]));
  };
  const reach = Math.round(ball.r * 1.3);
  let found = null;
  for (const side of [-1, 1]) {
    const scoreAt = (off, slope) => {
      const v = [];
      let metal = 0;
      for (let y = -reach; y <= reach; y += 2) {
        const x = ball.x + side * off + slope * y;
        v.push(grad(x, ball.y + y));
        if (pale(x + side * 5, ball.y + y)) metal++;
      }
      if (metal < v.length * 0.7) return 0;
      return v.sort((p, q) => p - q)[v.length * 0.3 | 0];      // 70% of the segment must be edge
    };
    let best = null;
    for (let off = Math.round(ball.r) - 1; off <= ball.r * 3; off++) {
      for (let a = -12; a <= 12; a += 1) {
        const slope = Math.tan(a * Math.PI / 180), s = scoreAt(off, slope);
        if (s > 40 && (!best || s > best.s)) best = { s, off, slope, side };
      }
      if (best && off > best.off + 3) break;                   // the first edge out from the ball
    }
    if (best && (!found || best.off < found.off)) found = best;
  }
  if (!found) return null;
  const { side, off, slope, s } = found;
  const at = y => ({ x: ball.x + side * off + slope * y, y: ball.y + y });
  const end = dir => {
    let y = 0, miss = 0, last = 0;
    while (miss < 4 && Math.abs(y) < ball.r * 5) {
      y += dir;
      const p = at(y);
      if (Math.max(grad(p.x - 1, p.y), grad(p.x, p.y), grad(p.x + 1, p.y)) > s * 0.4) { miss = 0; last = y; } else miss++;
    }
    return last;
  };
  const top = end(-1), bottom = end(1);
  if (bottom - top < ball.r * 2.6) return null;                // a face is longer than the ball is wide
  return { a: at(top), b: at(bottom), side };
}

/** Two saturated dots of the same side of the ball. */
export function findDots(ctx, ball) {
  const vivid = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) > 110 && Math.max(r, g, b) > 140;
  const near = blobs(ctx, vivid).filter(q => q.area > 20 && q.area < 900 &&
    Math.hypot(q.x - ball.x, q.y - ball.y) < ball.r * 7 && Math.hypot(q.x - ball.x, q.y - ball.y) > ball.r)
    .sort((p, q) => q.area - p.area).slice(0, 2);
  if (near.length < 2 || Math.abs(near[0].y - near[1].y) < ball.r) return null;
  const side = Math.sign((near[0].x + near[1].x) / 2 - ball.x);
  return { a: near[0], b: near[1], side };
}

// Live mode vision built on OpenCV.js. Ball: Hough circles, then template matching. Putter: difference from
// the background, morphology and a Hough line for the face, then pyramidal Lucas-Kanade on corner points.
// The scene bookkeeping (background, exposure, ball still on its spot, quarter turns) is shared with detect.js.
import { background, exposure, ballThere, turn } from './detect.js';

export function openCvEngine(cv) {
  /** Run fn with a `keep` helper, then free every OpenCV object it registered. */
  const using = fn => {
    const made = [];
    const keep = m => { made.push(m); return m; };
    try { return fn(keep); } finally { for (const m of made) m.delete(); }
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const box = (cx, cy, reach, w, h) => {
    const x = clamp(Math.floor(cx - reach), 0, w - 2), y = clamp(Math.floor(cy - reach), 0, h - 2);
    return { x, y, w: clamp(Math.ceil(cx + reach), x + 2, w) - x, h: clamp(Math.ceil(cy + reach), y + 2, h) - y };
  };
  /** Copy part of a w-wide RGBA array into an OpenCV image. */
  const crop = (keep, d, w, b) => {
    const m = keep(new cv.Mat(b.h, b.w, cv.CV_8UC4));
    for (let y = 0; y < b.h; y++) m.data.set(d.subarray(((b.y + y) * w + b.x) * 4, ((b.y + y) * w + b.x + b.w) * 4), y * b.w * 4);
    return m;
  };
  const greyOf = (keep, rgba) => { const g = keep(new cv.Mat()); cv.cvtColor(rgba, g, cv.COLOR_RGBA2GRAY); return g; };
  const frameData = ctx => ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);

  function fitBall({ rgba, w, h }, tap) {
    return using(keep => {
      const b = box(tap.x, tap.y, 90, w, h);
      const grey = greyOf(keep, crop(keep, rgba, w, b)), blur = keep(new cv.Mat());
      cv.GaussianBlur(grey, blur, new cv.Size(5, 5), 1.2, 1.2, cv.BORDER_DEFAULT);
      // Strict first; relax only if nothing is found near the tap.
      for (const votes of [22, 15, 10]) {
        const found = keep(new cv.Mat());
        cv.HoughCircles(blur, found, cv.HOUGH_GRADIENT, 1, 8, 90, votes, 9, 55);
        for (let i = 0; i < found.cols; i++) {                     // strongest first
          const x = found.data32F[i * 3] + b.x, y = found.data32F[i * 3 + 1] + b.y, r = found.data32F[i * 3 + 2];
          if (Math.hypot(x - tap.x, y - tap.y) < Math.max(12, r * 0.8)) return { x, y, r };
        }
      }
      return null;
    });
  }

  function findPutter(bg, d) {
    const { w, h, ball } = bg, r = ball.r;
    return using(keep => {
      const b = box(ball.x, ball.y, r * 8, w, h);
      const now = crop(keep, d, w, b), was = crop(keep, bg.d, w, b);
      // Take the overall brightness change out of the current frame before comparing.
      const level = keep(new cv.Mat());
      now.convertTo(level, -1, 1, -bg.shift);
      const diff = keep(new cv.Mat());
      cv.absdiff(level, was, diff);
      const mask = keep(new cv.Mat(b.h, b.w, cv.CV_8UC1));
      const a = diff.data, m = mask.data, n = level.data, o = was.data;
      for (let i = 0; i < m.length; i++) {
        const p = i * 4;
        let on = Math.max(a[p], a[p + 1], a[p + 2]) >= 34;
        if (on) {                                                   // a shadow dims all colours alike
          const k0 = (n[p] + 1) / (o[p] + 1), k1 = (n[p + 1] + 1) / (o[p + 1] + 1), k2 = (n[p + 2] + 1) / (o[p + 2] + 1);
          const hi = Math.max(k0, k1, k2), lo = Math.min(k0, k1, k2);
          if (hi < 0.92 && lo > 0.55 && hi - lo < 0.14) on = false;
        }
        m[i] = on ? 255 : 0;
      }
      const centre = new cv.Point(Math.round(ball.x - b.x), Math.round(ball.y - b.y));
      cv.circle(mask, centre, Math.round(r + 3), new cv.Scalar(0), -1);
      const small = keep(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3)));
      cv.morphologyEx(mask, mask, cv.MORPH_OPEN, small);
      cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, small);
      // Opening with a disc nearly as wide as the ball's radius removes a thin shaft but keeps the head.
      const k = Math.max(3, Math.round(r * 0.9) | 1);
      const thick = keep(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(k, k)));
      cv.morphologyEx(mask, mask, cv.MORPH_OPEN, thick);
      const contours = keep(new cv.MatVector()), tree = keep(new cv.Mat());
      cv.findContours(mask, contours, tree, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE);
      const blobs = [];
      for (let i = 0; i < contours.size(); i++) {
        const c = keep(contours.get(i)), area = cv.contourArea(c);
        if (area >= r * r * 2) blobs.push({ i, area, rect: cv.boundingRect(c) });
      }
      let nearest = null, miss = Infinity;
      for (const blob of blobs.sort((p, q) => q.area - p.area).slice(0, 4)) {
        const face = frontEdge(keep, contours, blob, b, ball);
        if (!face) continue;
        const along = Math.abs((face.a.y + face.b.y) / 2 - ball.y), gap = Math.abs((face.a.x + face.b.x) / 2 - ball.x);
        if (along + gap < miss) { miss = along + gap; nearest = face; }
      }
      return nearest;
    });
  }

  /** The straight front of one blob, on the ball side. */
  function frontEdge(keep, contours, blob, b, ball) {
    const r = ball.r, fill = keep(cv.Mat.zeros(b.h, b.w, cv.CV_8UC1));
    cv.drawContours(fill, contours, blob.i, new cv.Scalar(255), -1);
    const { x, y, width, height } = blob.rect, cx = ball.x - b.x;
    const side = Math.sign(x + width / 2 - cx) || 1;
    // The pixel nearest the ball's side in each row, drawn on its own so Hough only sees the front.
    const pts = [], line = keep(cv.Mat.zeros(b.h, b.w, cv.CV_8UC1));
    for (let row = y; row < y + height; row++) {
      let u = Infinity, col = -1;
      for (let c = x; c < x + width; c++) {
        const d = (c - cx) * side;
        if (d > 0 && d < u && fill.data[row * b.w + c]) { u = d; col = c; }
      }
      if (col < 0) continue;
      pts.push({ x: col, y: row });
      line.data[row * b.w + col] = 255;
    }
    if (pts.length < r * 2) return null;
    const found = keep(new cv.Mat());
    cv.HoughLinesP(line, found, 1, Math.PI / 360, Math.round(r), r * 1.5, r * 2.6);
    let best = null;
    for (let i = 0; i < found.rows; i++) {
      const [x1, y1, x2, y2] = found.data32S.subarray(i * 4, i * 4 + 4);
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (Math.abs(x2 - x1) > 0.27 * Math.abs(y2 - y1)) continue;    // within 15 degrees of vertical
      if (!best || len > best.len) best = { x1, y1, x2, y2, len };
    }
    if (!best) return null;
    const m = (best.x2 - best.x1) / (best.y2 - best.y1);
    const on = pts.filter(p => Math.abs(p.x - best.x1 - m * (p.y - best.y1)) < 3);
    if (on.length < 2) return null;
    const flat = keep(cv.matFromArray(on.length, 1, cv.CV_32SC2, on.flatMap(p => [p.x, p.y])));
    const fitted = keep(new cv.Mat());
    cv.fitLine(flat, fitted, cv.DIST_HUBER, 0, 0.01, 0.01);
    const [vx, vy, x0, y0] = fitted.data32F;
    const top = on[0].y, bottom = on.at(-1).y + 1;
    if (bottom - top < r * 3) return null;                           // a face is wider than the ball
    const end = row => ({ x: b.x + x0 + (row - y0) * vx / vy, y: b.y + row });
    return { a: end(top), b: end(bottom), side };
  }

  // ---- ball tracking ----
  function learnBall(ctx, { x, y, r }) {
    const half = Math.round(r) + 3, { width: w, height: h } = ctx.canvas;
    if (x - half < 0 || y - half < 0 || x + half >= w || y + half >= h) throw new Error('The ball is too near the edge.');
    const data = ctx.getImageData(x - half, y - half, half * 2 + 1, half * 2 + 1);
    const patch = using(keep => greyOf(keep, keep(cv.matFromImageData(data))).clone());
    const pos = { x, y };
    return { ball: { pos, last: pos, start: pos, patch, half, r }, ballPx: 2 * r };
  }

  /** Find the ball patch near (px, py). */
  function match(grey, m, px, py, reach) {
    const size = m.half * 2 + 1, b = box(px, py, reach + m.half, grey.cols, grey.rows);
    if (b.w < size || b.h < size) return null;
    return using(keep => {
      const area = keep(grey.roi(new cv.Rect(b.x, b.y, b.w, b.h))), out = keep(new cv.Mat());
      cv.matchTemplate(area, m.patch, out, cv.TM_CCOEFF_NORMED);
      const { maxVal, maxLoc } = cv.minMaxLoc(out);
      if (!(maxVal > 0.55)) return null;
      const at = (i, j) => out.data32F[j * out.cols + i];
      const sub = (l, c, rr) => { const d = l - 2 * c + rr; return d ? 0.5 * (l - rr) / d : 0; };
      const { x: i, y: j } = maxLoc;
      const dx = i > 0 && i < out.cols - 1 ? sub(at(i - 1, j), maxVal, at(i + 1, j)) : 0;
      const dy = j > 0 && j < out.rows - 1 ? sub(at(i, j - 1), maxVal, at(i, j + 1)) : 0;
      return { x: b.x + i + dx + m.half, y: b.y + j + dy + m.half, score: maxVal };
    });
  }

  function stepBall(grey, m) {
    const px = 2 * m.pos.x - m.last.x, py = 2 * m.pos.y - m.last.y, reach = m.r * 3;
    let f = match(grey, m, px, py, reach);
    const away = Math.hypot(m.pos.x - m.start.x, m.pos.y - m.start.y) > reach;
    if (!f || away) {                                        // a new ball on the starting spot
      const again = match(grey, m, m.start.x, m.start.y, m.r);
      if (again && (!f || again.score > 0.8)) { f = again; m.pos = again; }
    }
    m.last = m.pos;
    if (f) m.pos = f;
    return f && { x: f.x, y: f.y };
  }

  // ---- face tracking ----
  let face = null;                                           // the one template held at a time
  const dropFace = () => { if (face) { face.template.delete(); face.points.delete(); face = null; } };

  /** img: {rgba, w, h} from the frame at lock time. a, b: ends of the face. */
  function learnFace({ rgba, w, h }, a, b, ball) {
    return using(keep => {
      const frame = keep(new cv.Mat(h, w, cv.CV_8UC4));
      frame.data.set(rgba);
      const grey = greyOf(keep, frame);
      const len = Math.hypot(b.x - a.x, b.y - a.y), t = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
      let n = { x: -t.y, y: t.x };
      if ((ball.x - a.x) * n.x + (ball.y - a.y) * n.y > 0) n = { x: -n.x, y: -n.y };
      // The head: from just in front of the face to well behind it.
      const at = (u, v) => [Math.round(a.x + t.x * u + n.x * v), Math.round(a.y + t.y * u + n.y * v)];
      const shape = keep(cv.matFromArray(4, 1, cv.CV_32SC2, [at(0, -3), at(len, -3), at(len, len * 0.7), at(0, len * 0.7)].flat()));
      const shapes = keep(new cv.MatVector());
      shapes.push_back(shape);
      const mask = keep(cv.Mat.zeros(h, w, cv.CV_8UC1));
      cv.fillPoly(mask, shapes, new cv.Scalar(255));
      cv.circle(mask, new cv.Point(Math.round(ball.x), Math.round(ball.y)), Math.round(ball.r + 4), new cv.Scalar(0), -1);
      // Strongly coloured pixels in the box are mat showing past the head, which does not move with it.
      for (let i = 0; i < mask.data.length; i++) {
        if (!mask.data[i]) continue;
        const p = i * 4, hi = Math.max(rgba[p], rgba[p + 1], rgba[p + 2]), lo = Math.min(rgba[p], rgba[p + 1], rgba[p + 2]);
        const behind = ((i % w) - a.x) * n.x + ((i / w | 0) - a.y) * n.y;
        if (behind > 4 && hi - lo >= Math.max(30, hi * 0.28)) mask.data[i] = 0;
      }
      const corners = keep(new cv.Mat());
      cv.goodFeaturesToTrack(grey, corners, 120, 0.002, 3, mask, 3);
      if (corners.rows < 6) throw new Error('The putter head is too plain or too like the mat to track.');
      dropFace();
      face = { template: grey.clone(), points: corners.clone() };
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const still = { th: 0, tx: 0, ty: 0 };
      return { a, b, mid, pose: still, prev: still };
    });
  }

  /** Least-squares rotation and shift taking points p onto q. */
  function average(pairs) {
    const n = pairs.length;
    let px = 0, py = 0, qx = 0, qy = 0;
    for (const { p, q } of pairs) { px += p.x / n; py += p.y / n; qx += q.x / n; qy += q.y / n; }
    let s = 0, c = 0;
    for (const { p, q } of pairs) {
      const ax = p.x - px, ay = p.y - py, bx = q.x - qx, by = q.y - qy;
      c += ax * bx + ay * by; s += ax * by - ay * bx;
    }
    const th = Math.atan2(s, c), cos = Math.cos(th), sin = Math.sin(th);
    return { th, tx: qx - (cos * px - sin * py), ty: qy - (sin * px + cos * py) };
  }

  /** The motion most points agree on. Points left on the mat would drag a plain average, so every two points get a vote. */
  function rigid(pairs) {
    const inliers = (f, limit) => {
      const cos = Math.cos(f.th), sin = Math.sin(f.th);
      return pairs.filter(({ p, q }) => Math.hypot(cos * p.x - sin * p.y + f.tx - q.x, sin * p.x + cos * p.y + f.ty - q.y) < limit);
    };
    let best = [];
    for (let i = 0; i < pairs.length; i++)
      for (let j = i + 1; j < pairs.length; j++) {
        const a = pairs[i], b = pairs[j];
        if (Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y) < 12) continue;   // too close to give an angle
        const f = average([a, b]);
        if (Math.abs(f.th) > 0.6) continue;
        const got = inliers(f, 2);
        if (got.length > best.length) best = got;
      }
    if (best.length < Math.max(5, pairs.length * 0.35)) return null;
    const use = inliers(average(best), 1.5);
    return use.length >= 5 ? average(use) : null;
  }
  const apply = ({ th, tx, ty }, p) => ({ x: Math.cos(th) * p.x - Math.sin(th) * p.y + tx, y: Math.sin(th) * p.x + Math.cos(th) * p.y + ty });

  /** Where the template's corner points are now, starting the search from `guess`. */
  function follow(grey, guess) {
    return using(keep => {
      const n = face.points.rows, src = face.points.data32F;
      const start = keep(new cv.Mat(n, 1, cv.CV_32FC2));
      for (let i = 0; i < n; i++) {
        const p = apply(guess, { x: src[i * 2], y: src[i * 2 + 1] });
        start.data32F[i * 2] = p.x; start.data32F[i * 2 + 1] = p.y;
      }
      const found = keep(new cv.Mat()), error = keep(new cv.Mat());
      // Always against the address frame, so errors do not build up along the stroke.
      cv.calcOpticalFlowPyrLK(face.template, grey, face.points, start, found, error, new cv.Size(15, 15), 3,
        new cv.TermCriteria(cv.TermCriteria_EPS | cv.TermCriteria_COUNT, 30, 0.01), cv.OPTFLOW_USE_INITIAL_FLOW);
      const pairs = [];
      for (let i = 0; i < n; i++)
        if (found.data[i] && error.data32F[i] < 30)
          pairs.push({ p: { x: src[i * 2], y: src[i * 2 + 1] }, q: { x: start.data32F[i * 2], y: start.data32F[i * 2 + 1] } });
      const fit = rigid(pairs);
      return fit && Math.abs(fit.th) < 0.6 ? fit : null;
    });
  }

  function stepFace(grey, m) {
    const ahead = k => ({ th: m.pose.th + k * (m.pose.th - m.prev.th), tx: m.pose.tx + k * (m.pose.tx - m.prev.tx), ty: m.pose.ty + k * (m.pose.ty - m.prev.ty) });
    let pose = null;
    // Expected place, then stopped, then further on (dropped frames), then back at address.
    for (const guess of [ahead(1), ahead(0), ahead(2), { th: 0, tx: 0, ty: 0 }])
      if ((pose = follow(grey, guess))) break;
    m.prev = m.pose;
    if (!pose) return null;
    m.pose = pose;
    return { a: apply(pose, m.a), b: apply(pose, m.b) };
  }

  function step(ctx, models) {
    return using(keep => {
      const grey = greyOf(keep, keep(cv.matFromImageData(frameData(ctx))));
      const out = { ball: stepBall(grey, models.ball) };
      if (models.face) Object.assign(out, stepFace(grey, models.face) || { a: null, b: null });
      return out;
    });
  }

  /** learnFace takes the same {rgba, w, h} image as the other engine. */
  return { name: 'OpenCV', fitBall, background, exposure, ballThere, findPutter, turn, learnBall, learnFace: (img, a, b, ball) => learnFace(img, a, b, ball), step };
}

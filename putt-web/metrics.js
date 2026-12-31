// Pure maths. No DOM. Points are in pixels of the processing image (x right, y down).
export const BALL_MM = 42.67;
const deg = r => r * 180 / Math.PI;
export const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
export const sd = a => a.length < 2 ? 0 : Math.sqrt(mean(a.map(v => (v - mean(a)) ** 2)));

// Local quadratic fit around index i: smoothed value and first derivative.
function fit(t, y, i, half, lo = 0, hi = t.length - 1, min = 5) {
  let a = i, b = i;
  while (a > lo && t[i] - t[a - 1] <= half) a--;
  while (b < hi && t[b + 1] - t[i] <= half) b++;
  // At 30 or 60 fps, or with dropped frames, the time window alone holds too few points.
  while (b - a + 1 < min && (a > lo || b < hi)) { if (a > lo) a--; if (b < hi && b - a + 1 < min) b++; }
  let n = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, q0 = 0, q1 = 0, q2 = 0;
  for (let k = a; k <= b; k++) {
    const x = t[k] - t[i], x2 = x * x;
    n++; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2;
    q0 += y[k]; q1 += x * y[k]; q2 += x2 * y[k];
  }
  const det3 = m => m[0]*(m[4]*m[8]-m[5]*m[7]) - m[1]*(m[3]*m[8]-m[5]*m[6]) + m[2]*(m[3]*m[7]-m[4]*m[6]);
  const M = [n, s1, s2, s1, s2, s3, s2, s3, s4];
  const D = det3(M);
  if (n < 3 || Math.abs(D) < 1e-18) return { v: y[i], d: 0 };
  return {
    v: det3([q0, s1, s2, q1, s2, s3, q2, s3, s4]) / D,
    d: det3([n, q0, s2, s1, q1, s3, s2, q2, s4]) / D
  };
}

function line(t, y) {
  const mt = mean(t), my = mean(y);
  let a = 0, b = 0;
  t.forEach((x, i) => { a += (x - mt) * (y[i] - my); b += (x - mt) ** 2; });
  return { slope: a / b, at: x => my + (a / b) * (x - mt) };
}

/**
 * frames: [{t, ball:{x,y}|null, a:{x,y}|null, b:{x,y}|null}]
 * opts: {ballPx, hand:'R'|'L', target:{x,y}|null, zeroAtAddress}
 */
export function analyse(frames, opts) {
  const mm = BALL_MM / opts.ballPx;
  const f = frames.filter(r => r.a && r.b);
  if (f.length < 20) throw new Error('The putter was lost. Check light and contrast, then tap again.');
  const home = frames.find(r => r.ball)?.ball;
  if (!home) throw new Error('No ball found.');
  const dist = p => Math.hypot(p.x - home.x, p.y - home.y);
  const first = f.findIndex(r => r.ball && dist(r.ball) > opts.ballPx * 0.3);
  if (first < 0) throw new Error('The ball did not move.');
  let roll = f.slice(first).filter(r => r.ball && dist(r.ball) > opts.ballPx * 0.75 && dist(r.ball) < opts.ballPx * 6);
  roll = roll.filter(r => r.t - roll[0].t <= 0.15);
  if (roll.length < 4) throw new Error('Too few ball frames after impact.');

  let u = opts.target;
  if (!u) u = { x: Math.sign(roll.at(-1).ball.x - home.x) || 1, y: 0 };
  const n0 = Math.hypot(u.x, u.y); u = { x: u.x / n0, y: u.y / n0 };
  const r = { x: -u.y, y: u.x };                       // golfer-independent "right of target"
  const along = p => (p.x - home.x) * u.x + (p.y - home.y) * u.y;
  const across = p => (p.x - home.x) * r.x + (p.y - home.y) * r.y;
  const hs = opts.hand === 'L' ? -1 : 1;

  const t = f.map(q => q.t);
  const bt = roll.map(q => q.t);
  const lx = line(bt, roll.map(q => along(q.ball) * mm));
  const ly = line(bt, roll.map(q => across(q.ball) * mm));
  const ballSpeed = Math.hypot(lx.slope, ly.slope) / 1000;
  const ballDir = deg(Math.atan2(ly.slope, lx.slope));
  // Impact: where the fitted roll meets the resting spot, limited to the frames around first movement.
  const onset = lx.slope ? -lx.at(0) / lx.slope : t[first];
  const ti = Math.min(t[first], Math.max(t[first] - 0.05, onset));
  let iAfter = t.findIndex(x => x > ti); if (iAfter < 1) iAfter = first;
  const iBefore = iAfter - 1;

  const mid = f.map(q => ({ x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 }));
  const faceRaw = f.map(q => {
    let nx = -(q.b.y - q.a.y), ny = q.b.x - q.a.x;
    if (nx * u.x + ny * u.y < 0) { nx = -nx; ny = -ny; }
    return deg(Math.atan2(nx * r.x + ny * r.y, nx * u.x + ny * u.y));
  });
  const S = mid.map(p => along(p) * mm), L = mid.map(p => across(p) * mm);
  const sFit = t.map((_, i) => fit(t, S, i, 0.035));
  const lFit = t.map((_, i) => fit(t, L, i, 0.035));
  const speed = sFit.map((s, i) => Math.hypot(s.d, lFit[i].d) / 1000);
  const accel = speed.map((_, i) => fit(t, speed, i, 0.035).d);

  // Fit up to impact only, so the collision does not leak into the numbers.
  const atImpact = y => { const k = fit(t, y, iBefore, 0.06, 0, iBefore); return { v: k.v + k.d * (ti - t[iBefore]), d: k.d }; };
  const si = atImpact(S), li = atImpact(L), fi = atImpact(faceRaw);

  let top = 0;
  for (let i = 1; i < iBefore; i++) if (sFit[i].v < sFit[top].v) top = i;
  // Walk back from the fastest point of the backswing; speed is near zero at the top itself.
  let start = 0;
  for (let i = 1; i < top; i++) if (speed[i] > speed[start]) start = i;
  if (speed[start] < 0.05) start = top;
  while (start > 0 && start < top && speed[start - 1] > 0.02) start--;
  if (start === top) throw new Error('No backswing found. Start the clip with the putter still at address.');
  let end = iAfter;
  for (let i = iAfter; i < t.length; i++) {
    if (sFit[i].v > sFit[end].v) end = i;
    if (i > end + 5 && sFit[i].v < sFit[end].v - 3) break;
  }
  // Address: the last 0.2 s before the backswing, not whatever happened while setting up.
  let still = start;
  while (still > 0 && t[start] - t[still - 1] <= 0.2) still--;
  const address = mean(faceRaw.slice(still, Math.max(still + 1, start)));
  const zero = opts.zeroAtAddress ? address : 0;
  const face = fi.v - zero;
  const path = deg(Math.atan2(li.d, si.d));
  const putterSpeed = Math.hypot(si.d, li.d) / 1000;
  const addrFace = address - zero;

  // Ball centre relative to marker midpoint, along the face. Positive = toe.
  const n = (fi.v) * Math.PI / 180;
  const faceDir = { s: Math.cos(n), l: Math.sin(n) };
  const tang = { s: -faceDir.l, l: faceDir.s };
  const impactMM = hs * ((0 - si.v) * tang.s + (0 - li.v) * tang.l);

  // Arc: greatest sideways departure from the straight line between the two ends of the stroke.
  let arcMM = 0;
  const s0 = sFit[top].v, l0 = lFit[top].v, ds = sFit[end].v - s0, dl = lFit[end].v - l0, len = Math.hypot(ds, dl) || 1;
  for (let i = top; i <= end; i++) arcMM = Math.max(arcMM, Math.abs((sFit[i].v - s0) * dl - (lFit[i].v - l0) * ds) / len);

  const back = t[top] - t[start], down = ti - t[top];
  const trace = [];
  const step = Math.max(1, Math.floor((end - start) / 150));
  for (let i = start; i <= end; i += step)
    trace.push({ t: t[i] - ti, v: speed[i], a: accel[i], s: sFit[i].v - si.v, l: lFit[i].v - li.v,
      f: faceRaw[i] - zero, px: mid[i].x, py: mid[i].y });

  return {
    face, path, faceToPath: face - path, ballDir, ballSpeed, putterSpeed,
    smash: ballSpeed / putterSpeed, back, down, tempo: back / down,
    backMM: sFit[start].v - sFit[top].v, followMM: sFit[end].v - si.v,
    rotTop: faceRaw[top] - zero - addrFace, twist: fi.d, arcMM, impactMM,
    peakAccel: Math.max(...accel.slice(top, iBefore + 1)),
    tStart: t[start], tTop: t[top], tImpact: ti, tEnd: t[end], trace,
    home, u, ballTrack: roll.map(q => q.ball), ballPx: opts.ballPx
  };
}

/**
 * Cut a long recording into putts and analyse each. A putt needs the ball to rest near the
 * first ball spot, then leave it. The next one is armed when a ball rests there again.
 */
export function split(frames, opts) {
  const home = frames.find(r => r.ball)?.ball;
  if (!home) throw new Error('No ball found.');
  const near = (p, q, k) => Math.hypot(p.x - q.x, p.y - q.y) < opts.ballPx * k;
  const cuts = [];
  let armed = null, restFrom = 0, rest = null;        // armed: index where the ball was confirmed at rest
  frames.forEach((r, i) => {
    if (armed !== null) {
      if (!r.ball || near(r.ball, rest, 0.3)) return;
      cuts.push({ from: armed, moved: i });
      armed = null; rest = null;
    } else if (r.ball && near(r.ball, home, 1)) {
      if (!rest || !near(r.ball, rest, 0.15)) { rest = r.ball; restFrom = i; }
      else if (r.t - frames[restFrom].t >= 0.2) armed = restFrom;
    } else rest = null;
  });
  if (!cuts.length) throw new Error('The ball did not move.');
  const putts = [], errors = [];
  cuts.forEach((c, n) => {
    const t = frames[c.moved].t;
    let a = c.from, b = c.moved;
    while (a < c.moved && t - frames[a].t > 3) a++;
    const limit = cuts[n + 1]?.from ?? frames.length;
    while (b < limit && frames[b].t - t <= 1.2) b++;
    // The ball was at rest before this window began, so keep one resting frame's position first.
    try { putts.push(analyse(frames.slice(a, b), opts)); } catch (e) { errors.push(e.message); }
  });
  if (!putts.length) throw new Error(errors[0]);
  return { putts, skipped: errors.length };
}

export const openClosed = (v, hand) => Math.abs(v) < 0.05 ? 'square' : ((v > 0) === (hand !== 'L') ? 'open' : 'closed');
export const leftRight = v => Math.abs(v) < 0.05 ? 'straight' : v > 0 ? 'right' : 'left';
// Straight, flat green with the right pace: the start line must be inside the cup (radius 54 mm).
export const wouldDrop = (dirDeg, feet) => Math.abs(Math.tan(dirDeg * Math.PI / 180)) * feet * 304.8 <= 54;
export const score = values => Math.round(Math.max(0, 100 - 20 * Math.max(0, Math.abs(mean(values)) - 0.5)));
export const consistency = values => Math.round(Math.max(0, 100 - 25 * sd(values)));

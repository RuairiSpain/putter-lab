// Blob tracking and video decoding.
import { grey, learnFace, stepFace } from './facetrack.js';

const W = 960;   // processing width

function blob(ctx, cx, cy, radius, match) {
  const x0 = Math.max(0, Math.round(cx - radius)), y0 = Math.max(0, Math.round(cy - radius));
  const w = Math.min(ctx.canvas.width, Math.round(cx + radius)) - x0, h = Math.min(ctx.canvas.height, Math.round(cy + radius)) - y0;
  if (w < 3 || h < 3) return null;
  const d = ctx.getImageData(x0, y0, w, h).data;
  const on = new Uint8Array(w * h);
  let seed = -1, best = Infinity;
  for (let i = 0; i < w * h; i++) {
    if (!match(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])) continue;
    on[i] = 1;
    const q = (i % w + x0 - cx) ** 2 + ((i / w | 0) + y0 - cy) ** 2;
    if (q < best) { best = q; seed = i; }
  }
  if (seed < 0) return null;
  const stack = [seed]; on[seed] = 0;
  let n = 0, sx = 0, sy = 0, edge = false;
  while (stack.length) {
    const i = stack.pop(), x = i % w, y = i / w | 0;
    n++; sx += x; sy += y;
    if (!x || !y || x === w - 1 || y === h - 1) edge = true;
    for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y ? i - w : -1, y < h - 1 ? i + w : -1])
      if (j >= 0 && on[j]) { on[j] = 0; stack.push(j); }
  }
  return { x: x0 + sx / n + 0.5, y: y0 + sy / n + 0.5, area: n, edge };
}

const bright = thr => (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b > thr;
const like = c => (r, g, b) => (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2 < 80 ** 2;

/** Learn what the ball looks like from a point near its middle. */
export function learnBall(ctx, ball) {
  const lum = d => 0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2];
  const around = ctx.getImageData(Math.max(0, ball.x - 45), Math.max(0, ball.y - 45), 90, 90).data;
  let lo = 255, hi = 0;
  for (let i = 0; i < around.length; i += 16) { const v = lum(around.subarray(i, i + 3)); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  // Set the cut close to the ball's own brightness, so a silver putter next to it is not merged in.
  const centre = lum(ctx.getImageData(ball.x, ball.y, 1, 1).data);
  const thr = lo + 0.75 * (Math.max(centre, (lo + hi) / 2) - lo);
  const bb = blob(ctx, ball.x, ball.y, 45, bright(thr));
  if (!bb || bb.edge || bb.area < 60) throw new Error('Ball not found. Tap its centre on a darker surface.');
  const ballModel = { pos: bb, last: bb, start: bb, area: bb.area, match: bright(thr), r: Math.sqrt(bb.area / Math.PI) * 4 };
  return { ball: ballModel, ballPx: 2 * Math.sqrt(bb.area / Math.PI) };
}

/** Learn the ball and two markers from the tapped points [ball, markerA, markerB]. */
export function learn(ctx, [ball, a, b], mode = 'dots') {
  const { ball: ballModel, ballPx } = learnBall(ctx, ball);
  if (mode === 'face') return { ball: ballModel, face: learnFace(grey(ctx), a, b, ballModel.pos, ballPx / 2), ballPx };
  const marker = p => {
    const c = ctx.getImageData(p.x - 2, p.y - 2, 5, 5).data;
    const col = [0, 1, 2].map(k => { let s = 0; for (let i = k; i < c.length; i += 4) s += c[i]; return s / 25; });
    const m = blob(ctx, p.x, p.y, 25, like(col));
    if (!m || m.edge || m.area < 12) throw new Error('Marker not found. Tap its centre.');
    return { pos: m, last: m, start: m, area: m.area, match: like(col), r: Math.max(16, Math.sqrt(m.area) * 1.8) };
  };
  return {
    ball: ballModel, a: marker(a), b: marker(b), ballPx
  };
}

export function step(ctx, models) {
  const out = {};
  for (const k of models.face ? ['ball'] : ['ball', 'a', 'b']) {
    const m = models[k];
    const px = 2 * m.pos.x - m.last.x, py = 2 * m.pos.y - m.last.y;   // constant-velocity guess
    const fits = f => f && !f.edge && f.area > m.area * 0.5 && f.area < m.area * 1.7;
    let f = blob(ctx, px, py, m.r, m.match);
    // Look again at the starting spot: a new ball, or a putter brought back to address.
    const away = Math.hypot(m.pos.x - m.start.x, m.pos.y - m.start.y) > m.r;
    if (!fits(f) || (k === 'ball' && away)) {
      const again = blob(ctx, m.start.x, m.start.y, m.r, m.match);
      if (fits(again)) { f = again; m.pos = again; }
    }
    const ok = fits(f);
    if (ok) { m.last = m.pos; m.pos = f; out[k] = { x: f.x, y: f.y }; }
    else { m.last = m.pos; out[k] = null; }
  }
  if (models.face) Object.assign(out, stepFace(grey(ctx), models.face) || { a: null, b: null });
  return out;
}

export function canvasFor(vw, vh, rotation = 0) {
  const turned = rotation % 180 !== 0;
  const dw = turned ? vh : vw, dh = turned ? vw : vh;
  const c = document.createElement('canvas');
  c.width = Math.min(W, dw); c.height = Math.round(dh * c.width / dw);
  return c.getContext('2d', { willReadFrequently: true });
}

export function draw(ctx, source, vw, vh, rotation) {
  const { width: cw, height: ch } = ctx.canvas;
  const turned = rotation % 180 !== 0;
  ctx.save();
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate(rotation * Math.PI / 180);
  const w = turned ? ch : cw, h = turned ? cw : ch;
  ctx.drawImage(source, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/** Demux an MP4 or MOV with mp4box.js (global MP4Box). */
export async function demux(blobFile) {
  const buf = await blobFile.arrayBuffer();
  buf.fileStart = 0;
  return new Promise((resolve, reject) => {
    const file = MP4Box.createFile();
    let info, track;
    const samples = [];
    file.onError = () => reject(new Error('Could not read this video. Use MP4 or MOV.'));
    file.onReady = i => {
      info = i; track = info.videoTracks[0];
      if (!track) return reject(new Error('No video track found.'));
      file.setExtractionOptions(track.id, null, { nbSamples: 100000 });
      file.start();
    };
    file.onSamples = (id, user, s) => samples.push(...s);
    file.appendBuffer(buf);
    file.flush();
    if (!samples.length) return reject(new Error('No frames found in this video.'));
    const trak = file.getTrackById(track.id);
    const m = trak.tkhd.matrix;
    const rotation = (Math.round(Math.atan2(m[1], m[0]) * 180 / Math.PI) + 360) % 360;
    let description;
    for (const e of trak.mdia.minf.stbl.stsd.entries) {
      const box = e.avcC || e.hvcC || e.vpcC || e.av1C;
      if (box) {
        const ds = new DataStream(undefined, 0, DataStream.BIG_ENDIAN);
        box.write(ds);
        description = new Uint8Array(ds.buffer, 8);
      }
    }
    resolve({
      samples, rotation,
      config: { codec: track.codec, codedWidth: track.video.width, codedHeight: track.video.height, description }
    });
  });
}

/** Decode every frame in order and hand it to onFrame(frame, index). */
export async function decode({ samples, config }, onFrame) {
  if (!('VideoDecoder' in window)) throw new Error('This browser cannot decode video frames. On iPhone use iOS 17 or later.');
  if (!(await VideoDecoder.isConfigSupported(config)).supported) throw new Error(`Video format ${config.codec} is not supported here.`);
  let n = 0, failure;
  const decoder = new VideoDecoder({
    output: f => { try { if (!failure) onFrame(f, n++); } catch (e) { failure = e; } finally { f.close(); } },
    error: e => { failure = e; }
  });
  decoder.configure(config);
  for (const s of samples) {
    if (failure) break;
    while (decoder.decodeQueueSize > 8) await new Promise(r => setTimeout(r, 4));
    decoder.decode(new EncodedVideoChunk({
      type: s.is_sync ? 'key' : 'delta', timestamp: s.cts * 1e6 / s.timescale,
      duration: s.duration * 1e6 / s.timescale, data: s.data
    }));
  }
  if (!failure) await decoder.flush();
  decoder.close();
  if (failure) throw failure;
}

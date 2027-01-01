import { analyse, split, mean, openClosed } from './metrics.js';
import { learn, step, canvasFor, draw, demux, decode } from './track.js';
import { current as ownEngine, loadOpenCv } from './engine.js';
import { simulate } from './sim.js';
import { Live } from './live.js';
import { report, colour } from './charts.js';

const $ = id => document.getElementById(id);
const video = $('video'), overlay = $('overlay'), ov = overlay.getContext('2d');
let putts = [], current = -1, picked = 'all', taps = null, mode = 'dots';
try { mode = localStorage.getItem('mode') || 'dots'; } catch {}
let engineName = 'current';
try { engineName = localStorage.getItem('engine') || 'current'; } catch {}
const showEngine = () => document.querySelectorAll('[data-engine]').forEach(b => b.classList.toggle('primary', b.dataset.engine === engineName));
document.querySelectorAll('[data-engine]').forEach(b => b.onclick = () => {
  if (b.dataset.engine === engineName) return;
  engineName = b.dataset.engine;
  try { localStorage.setItem('engine', engineName); } catch {}
  showEngine();
  if (cam) { stopLive(); status('Engine changed. Tap Live to start again.'); }
});
showEngine();
const showMode = () => document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('primary', b.dataset.mode === mode));
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
  mode = b.dataset.mode;
  try { localStorage.setItem('mode', mode); } catch {}
  showMode();
});
showMode();

// Settings and history are conveniences: the app still works if storage is blocked.
const save = () => { try { localStorage.setItem('putts', JSON.stringify(putts.map(({ url, ...p }) => p))); } catch {} };
try { putts = JSON.parse(localStorage.getItem('putts')) || []; current = putts.length - 1; } catch {}
for (const id of ['hand', 'units', 'fps', 'zero']) {
  const el = $(id), key = el.type === 'checkbox' ? 'checked' : 'value';
  try { const v = localStorage.getItem(id); if (v !== null) el[key] = key === 'checked' ? v === 'true' : v; } catch {}
  el.onchange = () => { try { localStorage.setItem(id, el[key]); } catch {} render(); };
}

const imperial = () => $('units').value === 'i';
const fmtV = v => imperial() ? `${(v * 2.23694).toFixed(1)} mph` : `${v.toFixed(2)} m/s`;
const fmtL = (mm, d = 0) => imperial() ? `${(mm / 25.4).toFixed(d + 1)} in` : d ? `${mm.toFixed(0)} mm` : `${(mm / 10).toFixed(0)} cm`;
const sign = v => `${v >= 0 ? '+' : ''}${v.toFixed(1)}°`;
const COLS = [
  ['Face', 'face', sign], ['Path', 'path', sign], ['Ball dir', 'ballDir', sign], ['Face/path', 'faceToPath', sign],
  ['Tempo', 'tempo', v => `${v.toFixed(1)}:1`], ['Putter', 'putterSpeed', fmtV], ['Ball', 'ballSpeed', fmtV],
  ['Back', 'backMM', v => fmtL(v)], ['Follow', 'followMM', v => fmtL(v)], ['Impact', 'impactMM', v => fmtL(v, 1)],
  ['Rot. top', 'rotTop', sign], ['Twist', 'twist', v => `${v.toFixed(0)}°/s`], ['Arc', 'arcMM', v => `${v.toFixed(0)} mm`],
  ['Peak accel', 'peakAccel', v => `${v.toFixed(1)} m/s²`]
];
const status = s => $('status').textContent = s;

document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b));
  for (const id of ['practice', 'report', 'setup']) $(id).hidden = id !== b.dataset.tab;
  render();
});

function render() {
  const p = putts[current];
  $('metrics').innerHTML = !p ? '' : COLS.slice(0, 12).map(([n, k, f]) =>
    `<div><small>${n}</small><b>${f(p[k])}</b><em>${k === 'face' ? openClosed(p.face, $('hand').value) : 'avg ' + f(mean(putts.map(q => q[k])))}</em></div>`).join('');
  $('table').innerHTML = !putts.length ? '' :
    `<thead><tr><th>#</th>${COLS.map(c => `<th>${c[0]}</th>`).join('')}<th></th></tr></thead><tbody>` +
    putts.map((q, i) => `<tr data-i="${i}" class="${i === current ? 'on' : ''}"><td style="color:${colour(i)}">${i + 1}${q.demo ? ' demo' : q.engine === 'OpenCV' ? ' cv' : q.mode === 'face' ? ' face' : ' dots'}</td>${COLS.map(c => `<td>${c[2](q[c[1]])}</td>`).join('')}<td><button class="btn" data-del="${i}">✕</button></td></tr>`).reverse().join('') +
    `</tbody><tfoot><tr><td>avg</td>${COLS.map(c => `<td>${c[2](mean(putts.map(q => q[c[1]])))}</td>`).join('')}<td></td></tr></tfoot>`;

  const ids = putts.map((_, i) => i);
  if (picked !== 'all' && picked >= putts.length) picked = 'all';
  $('chips').innerHTML = ['all', ...ids].map(i => `<button data-p="${i}" class="${i === picked ? 'on' : ''}" style="color:${i === 'all' ? '' : colour(i)}">${i === 'all' ? 'All' : i + 1}</button>`).join('');
  const sel = picked === 'all' ? ids : [picked];
  $('cards').innerHTML = putts.length ? report(sel.map(i => putts[i]), sel, { hand: $('hand').value, fmtV, fmtL }) : '<p>No putts yet.</p>';

  const url = p?.url;
  $('stage').hidden = !url && !taps && !liveStream && !cam; $('controls').hidden = !url || !!cam;
  if (url && !cam && video.dataset.url !== url) { video.srcObject = null; video.src = video.dataset.url = url; }
  timeline();
  paint();
}

$('table').onclick = e => {
  const del = e.target.dataset.del;
  if (del !== undefined) { putts.splice(+del, 1); current = putts.length - 1; save(); return render(); }
  const tr = e.target.closest('tr[data-i]');
  if (tr) { current = +tr.dataset.i; render(); seek(); }
};
$('chips').onclick = e => { const v = e.target.dataset.p; if (v !== undefined) { picked = v === 'all' ? 'all' : +v; render(); } };
$('clear').onclick = () => { if (confirm('Delete all putts?')) { putts = []; current = -1; save(); render(); } };

// Jump the replay to the start of the chosen putt.
function seek() {
  const p = putts[current];
  if (p?.url && !cam) video.currentTime = Math.max(0, p.fileImpact - (p.tImpact - p.tStart) / p.timeScale);
}

function timeline() {
  const p = putts[current], c = $('timeline');
  c.hidden = !p || $('practice').hidden;
  if (c.hidden) return;
  c.width = c.clientWidth * devicePixelRatio; c.height = c.clientHeight * devicePixelRatio;
  const g = c.getContext('2d'), W = c.width, H = c.height;
  const t0 = p.trace[0].t, t1 = p.trace.at(-1).t, top = p.tTop - p.tImpact;
  const x = t => W * (t - t0) / (t1 - t0), vmax = Math.max(...p.trace.map(r => r.v));
  for (const [a, b, col, name] of [[t0, top, '#3b6fd1', 'Backswing'], [top, 0, '#d9822b', 'Downswing'], [0, t1, '#1f9d80', 'Follow-through']]) {
    g.fillStyle = col + '55'; g.fillRect(x(a), 0, x(b) - x(a), H);
    g.fillStyle = col; g.font = `${11 * devicePixelRatio}px system-ui`; g.fillText(name, x(a) + 4, 14 * devicePixelRatio);
  }
  g.strokeStyle = getComputedStyle(document.body).color; g.lineWidth = 2 * devicePixelRatio; g.beginPath();
  p.trace.forEach((r, i) => g[i ? 'lineTo' : 'moveTo'](x(r.t), H - 4 - (H - 30) * r.v / vmax));
  g.stroke();
  g.fillStyle = g.strokeStyle; g.fillText(`peak ${fmtV(vmax)}`, x(0) + 4, H - 8);
}

// Live view: the camera frame and the lines go on one canvas, so they cannot drift apart. A portrait
// picture is analysed turned a quarter turn, which makes the stroke run across it.
function paintLive() {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (overlay.width !== vw || overlay.height !== vh) { overlay.width = vw; overlay.height = vh; }
  ov.setTransform(1, 0, 0, 1, 0, 0);
  ov.drawImage(video, 0, 0, vw, vh);
  const k = (cam.turned ? vh : vw) / cam.ctx.canvas.width;
  if (cam.turned) ov.setTransform(0, -k, k, 0, 0, vh); else ov.setTransform(k, 0, 0, k, 0, 0);
  cam.live.draw(ov, cam.turned, cam.ctx.canvas.height / 2);
  ov.setTransform(1, 0, 0, 1, 0, 0);
  const t = cam.touch;
  if (t && performance.now() - t.at < 800) { ov.fillStyle = '#ffe600'; ov.beginPath(); ov.arc(t.x * vw, t.y * vh, vw / 120, 0, 7); ov.fill(); }
}

function paint() {
  if (cam) return paintLive();
  const w = video.videoWidth || liveStream && 1280, p = putts[current];
  if (!w) return;
  const h = video.videoHeight;
  if (overlay.width !== w) { overlay.width = w; overlay.height = h; }
  ov.clearRect(0, 0, w, h);
  if (liveStream) { ov.strokeStyle = '#fff'; ov.lineWidth = 2; ov.setLineDash([12, 8]); ov.beginPath(); ov.moveTo(0, h / 2); ov.lineTo(w, h / 2); ov.stroke(); ov.setLineDash([]); return; }
  if (taps) { ov.fillStyle = '#ff0'; taps.points.forEach(q => { ov.beginPath(); ov.arc(q.x * w / taps.ctx.canvas.width, q.y * w / taps.ctx.canvas.width, 6, 0, 7); ov.fill(); }); return; }
  if (!p?.url) return;
  const k = w / p.width, L = (a, b, col, width = 2, dash = []) => {
    ov.strokeStyle = col; ov.lineWidth = width * w / 700; ov.setLineDash(dash); ov.beginPath();
    ov.moveTo(a.x * k, a.y * k); ov.lineTo(b.x * k, b.y * k); ov.stroke();
  };
  const u = p.u, r = { x: -u.y, y: u.x }, ppm = p.ballPx / 42.67;
  const at = (s, l = 0) => ({ x: p.home.x + (u.x * s + r.x * l) * ppm, y: p.home.y + (u.y * s + r.y * l) * ppm });
  const ang = (d, len) => at(len * Math.cos(d * Math.PI / 180), len * Math.sin(d * Math.PI / 180));
  L(at(-500), at(500), '#fff', 1.5, [10, 6]);
  for (let s = -400; s <= 400; s += 50) L(at(s, -8), at(s, 8), '#fff', 1);
  const now = video.currentTime - p.fileImpact, scale = p.timeScale;
  const tr = p.trace;
  for (let i = 1; i < tr.length; i++) {
    const col = tr[i].t < p.tTop - p.tImpact ? '#4f8cff' : tr[i].t < 0 ? '#ff9a2e' : '#2fe0b0';
    L({ x: tr[i - 1].px, y: tr[i - 1].py }, { x: tr[i].px, y: tr[i].py }, col, 3);
  }
  const faceLine = (q, col, width, half = 60) => {
    const a = (q.f + 90) * Math.PI / 180, c = { x: q.px, y: q.py };
    const d = { x: (u.x * Math.cos(a) + r.x * Math.sin(a)) * half * ppm, y: (u.y * Math.cos(a) + r.y * Math.sin(a)) * half * ppm };
    L({ x: c.x - d.x, y: c.y - d.y }, { x: c.x + d.x, y: c.y + d.y }, col, width);
  };
  tr.forEach((q, i) => { if (i % 12 === 0) faceLine(q, '#ffffff55', 1); });
  const nearest = tr.reduce((a, b) => Math.abs(b.t - now * scale) < Math.abs(a.t - now * scale) ? b : a);
  faceLine(nearest, '#fff', 2);
  L(at(0), ang(p.face, 250), '#ffe600', 2.5);
  L(at(0), ang(p.ballDir, 400), '#ff3b30', 2.5);
}

// Live mode: recognise the ball and face while the camera runs.
let cam = null, starting = false;
function beep() {
  const o = cam.audio.createOscillator(), g = cam.audio.createGain();
  o.frequency.value = 1200; g.gain.value = 0.3;
  o.connect(g).connect(cam.audio.destination); o.start(); o.stop(cam.audio.currentTime + 0.18);
}
function stopLive() {
  if (!cam) return;
  cam.stopped = true;
  cam.stream.getTracks().forEach(t => t.stop());
  cam.audio.close(); cam = null; $('fpsnow').textContent = ''; $('stage').classList.remove('live');
  overlay.onclick = null; video.srcObject = null;
  $('live').textContent = 'Live'; status('Live mode stopped.');
  render();
}
$('live').onclick = async () => {
  if (cam) return stopLive();
  if (recorder) return;
  const audio = new AudioContext();                        // must be created by a touch on iPhone
  audio.resume();
  if (starting) return;
  starting = true;
  let engine = ownEngine;
  if (engineName === 'opencv') {
    status('Loading OpenCV…');
    try { engine = await loadOpenCv(); } catch { starting = false; audio.close(); return status('OpenCV did not load. Check the connection, or use Current.'); }
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 120 } } });
  } catch { starting = false; audio.close(); return status('Camera not available. Allow camera access, over HTTPS.'); }
  video.removeAttribute('src'); delete video.dataset.url; video.srcObject = stream;
  await video.play();
  const me = cam = { stream, audio, ctx: null, turned: false, size: '', stopped: false, frames: 0, since: performance.now(), fps: 0 };
  starting = false;
  me.engine = engine.name;
  me.live = new Live({
    engine,
    hand: $('hand').value, zeroAtAddress: $('zero').checked, onReady: beep, onStatus: status,
    onPutt: m => {
      putts = putts.filter(p => !p.demo);
      putts.push({ ...m, mode: 'face', live: true, engine: engine.name }); current = putts.length - 1; save(); render();
    }
  });
  // The analysis canvas has the same scale either way round, so the picture can be turned exactly.
  const fit = () => {
    const vw = video.videoWidth, vh = video.videoHeight, size = `${vw}x${vh}`;
    if (size !== me.size) {                                  // start, or the phone was turned
      if (me.size) me.live.reset();
      me.size = size; me.live.turned = vh > vw;              // first guess: the stroke runs along the long side
      const k = Math.min(1, 960 / Math.max(vw, vh)), w = Math.round(vw * k), h = Math.round(vh * k);
      me.ctx ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      me.ctx.canvas.width = me.live.turned ? h : w; me.ctx.canvas.height = me.live.turned ? w : h;
    }
    me.turned = me.live.turned;
  };
  fit();
  overlay.onclick = e => {
    const box = overlay.getBoundingClientRect(), c = me.ctx.canvas;
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    me.live.tap(me.turned ? { x: (1 - y) * c.width, y: x * c.height } : { x: x * c.width, y: y * c.height });
    me.touch = { x, y, at: performance.now() };
  };
  $('stage').classList.add('live');
  $('live').textContent = 'Stop live';
  render();
  const next = cb => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(cb) : requestAnimationFrame(now => cb(now, { mediaTime: video.currentTime }));
  let last = -1;
  const loop = (now, meta) => {
    if (me.stopped) return;
    // Each video frame callback is a new frame. A camera's mediaTime may never change on iPhone, so only
    // the screen-refresh fallback compares it.
    if (video.requestVideoFrameCallback || meta.mediaTime !== last) {
      last = meta.mediaTime;
      fit();
      draw(me.ctx, video, video.videoWidth, video.videoHeight, me.turned ? 90 : 0);
      try { me.live.frame(me.ctx, now / 1000); } catch (err) { status(err.message); me.live.reset(); }
      me.turned = me.live.turned;                              // it may have turned on this frame
      paint();
      if (++me.frames === 30) { me.fps = 30000 / (performance.now() - me.since); me.frames = 0; me.since = performance.now(); $('fpsnow').textContent = `${me.engine}: analysing ${me.fps.toFixed(0)} frames a second`; }
    }
    next(loop);
  };
  next(loop);
};

video.onloadeddata = paint;
video.onseeked = paint;
video.ontimeupdate = () => { paint(); if (video.duration) $('scrub').value = 1000 * video.currentTime / video.duration; };
const tick = () => { if (!video.paused) { paint(); requestAnimationFrame(tick); } };
video.onplay = () => { $('play').textContent = 'Pause'; tick(); };
video.onpause = () => $('play').textContent = 'Play';
$('play').onclick = () => { video.playbackRate = +$('rate').value; video.paused ? video.play() : video.pause(); };
$('rate').onchange = () => video.playbackRate = +$('rate').value;
$('scrub').oninput = e => { video.pause(); video.currentTime = e.target.value / 1000 * video.duration; };
window.onresize = timeline;

// Ask for ball and both markers on the first frame.
function askTaps(info) {
  return new Promise((resolve, reject) => {
    const ask = info.mode === 'face'
      ? ['Tap the ball', 'Tap one end of the face, on its front edge', 'Tap the other end of the face']
      : ['Tap the ball', 'Tap the first putter dot', 'Tap the second dot'];
    status(info.note + ask[0]);
    overlay.onclick = e => {
      const box = overlay.getBoundingClientRect(), c = taps.ctx.canvas;
      taps.points.push({ x: Math.round((e.clientX - box.left) / box.width * c.width), y: Math.round((e.clientY - box.top) / box.height * c.height) });
      paint();
      if (taps.points.length < 3) return status(ask[taps.points.length]);
      overlay.onclick = null;
      try { resolve(learn(taps.ctx, taps.points, info.mode)); } catch (err) { reject(err); }
    };
  });
}

async function addClip(file) {
  status('Reading video…');
  const clip = await demux(file);
  const url = URL.createObjectURL(file);
  video.srcObject = null; video.src = video.dataset.url = url;
  await new Promise((ok, no) => { video.onloadeddata = ok; video.onerror = () => no(new Error('This browser cannot play the clip.')); });
  video.onloadeddata = paint;

  const { codedWidth: vw, codedHeight: vh } = clip.config;
  const ctx = canvasFor(vw, vh, clip.rotation);
  const times = clip.samples.map(s => s.cts / s.timescale).sort((a, b) => a - b);
  const fileFps = (times.length - 1) / (times.at(-1) - times[0]);
  const fps = +$('fps').value || fileFps;
  const note = `${times.length} frames, file says ${fileFps.toFixed(0)} fps, using ${fps.toFixed(0)}. `;

  // First frame for the taps.
  const first = canvasFor(vw, vh, clip.rotation);
  let cut = clip.samples.findIndex((s, i) => i > 0 && s.is_sync);
  if (cut < 0 || cut > 30) cut = Math.min(30, clip.samples.length);
  await decode({ ...clip, samples: clip.samples.slice(0, cut) }, (f, i) => { if (!i) draw(first, f, vw, vh, clip.rotation); });
  taps = { ctx: first, points: [] };
  $('stage').hidden = false; video.currentTime = 0; paint();
  const used = mode;
  const models = await askTaps({ note, mode: used });
  taps = null;

  const frames = [];
  let t0;
  await decode(clip, (f, i) => {
    t0 ??= f.timestamp;
    draw(ctx, f, vw, vh, clip.rotation);
    const fileT = (f.timestamp - t0) / 1e6;
    frames.push({ t: +$('fps').value ? i / fps : fileT, fileT, ...step(ctx, models) });
    if (i % 60 === 0) status(`Tracking frame ${i} of ${times.length}…`);
  });
  const { putts: found, skipped } = split(frames, { ballPx: models.ballPx, hand: $('hand').value, zeroAtAddress: $('zero').checked });
  const span = frames.at(-1);
  putts = putts.filter(p => !p.demo);
  const added = putts.length;
  for (const m of found) {
    const hit = frames.reduce((a, b) => Math.abs(b.t - m.tImpact) < Math.abs(a.t - m.tImpact) ? b : a);
    putts.push({ ...m, mode: used, url, width: ctx.canvas.width, fileImpact: hit.fileT, timeScale: span.t / span.fileT });
  }
  current = added;
  seek();
  status(`${note}Found ${found.length} putt${found.length > 1 ? 's' : ''}${skipped ? `, skipped ${skipped}` : ''}.`);
}

$('file').onchange = async e => {
  stopLive();
  for (const file of [...e.target.files]) {
    try { await addClip(file); save(); }
    catch (err) { taps = null; status(err.message); }
    render();
  }
  e.target.value = '';
};

$('demo').onclick = () => {
  const jitter = k => (Math.random() - 0.5) * k;
  const count = Math.min(50, Math.max(1, Math.round(+$('count').value) || 10));
  $('count').value = count;
  putts = putts.filter(p => !p.demo);                    // replace the last demo, keep real putts
  for (let i = 0; i < count; i++) {
    const face = -0.3 + jitter(2);
    const frames = simulate({ face, path: 1.5 + jitter(2.5), ballDir: face * 0.85 + jitter(0.5), back: 0.75 + jitter(0.08), down: 0.375 + jitter(0.03), backMM: 200 + jitter(30), ballMS: 1.6 + jitter(0.25) });
    putts.push({ ...analyse(frames, { ballPx: 40, hand: $('hand').value }), demo: true });
  }
  current = putts.length - 1; save();
  status(`Added ${count} simulated putts. These are not real data.`);
  render();
};

// Live record: browser frame rate only (often 30 or 60 fps).
let liveStream = null, recorder = null;
$('record').onclick = async () => {
  if (recorder) return recorder.stop();
  stopLive();
  try {
    liveStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 240 } } });
  } catch { return status('Camera not available. Allow camera access, over HTTPS.'); }
  const fps = liveStream.getVideoTracks()[0].getSettings().frameRate;
  video.removeAttribute('src'); delete video.dataset.url; video.srcObject = liveStream;
  $('stage').hidden = false; await video.play(); paint();
  const chunks = [];
  const type = MediaRecorder.isTypeSupported('video/mp4') ? 'video/mp4' : '';
  recorder = new MediaRecorder(liveStream, { mimeType: type, videoBitsPerSecond: 12e6 });
  recorder.ondataavailable = e => chunks.push(e.data);
  recorder.onstop = async () => {
    liveStream.getTracks().forEach(t => t.stop());
    liveStream = null; recorder = null; video.srcObject = null;
    $('record').textContent = 'Record';
    try { await addClip(new Blob(chunks, { type: chunks[0].type })); save(); }
    catch (err) { taps = null; status(err.message); }
    render();
  };
  recorder.start();
  $('record').textContent = 'Stop';
  status(`Recording at ${Math.round(fps || 0)} fps. Hold still at address before each putt. Stop when done.`);
};

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

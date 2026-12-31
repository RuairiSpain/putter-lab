// Frame-by-frame state machine for Live mode. It has no camera or page code.
import { findBall, findFace, findDots } from './detect.js';
import { learn, step } from './track.js';
import { grey } from './facetrack.js';
import { analyse, BALL_MM } from './metrics.js';

export const PHASE_COLOUR = { back: '#ffffff', forward: '#ffe600', impact: '#ff2d20', follow: '#20e0c0' };
const MESSAGE = {
  search: 'Looking for the ball…', ball: 'Ball found. Put the putter face behind it.',
  settle: 'Face found. Hold still…', ready: 'Ready. Make your stroke.', back: 'Backswing', forward: 'Forward swing', follow: 'Follow-through'
};

export class Live {
  /** opts: {mode:'dots'|'face', hand, zeroAtAddress, onReady(), onPutt(metrics), onStatus(text)} */
  constructor(opts) { this.o = opts; this.reset(); }

  reset() {
    this.state = 'search'; this.since = null; this.ball = null; this.models = null;
    this.frames = []; this.lines = []; this.impact = null; this.taps = null; this.seen = 0;
    this.say(MESSAGE.search);
  }

  say(text) { if (text !== this.text) { this.text = text; this.o.onStatus(text); } }
  go(state, t) { this.state = state; this.since = t; this.say(MESSAGE[state]); }

  /** Point touched on screen, in processing pixels. */
  tap(p, ctx) {
    if (!this.taps) return;
    this.taps.push(p);
    if (this.state === 'search') { this.ball = { x: p.x, y: p.y, r: 20 }; this.taps = null; this.seen = 0; this.forced = true; return this.go('ball', this.now); }
    if (this.taps.length < 2) return this.say('Now touch the other end.');
    const [a, b] = this.taps, side = Math.sign((a.x + b.x) / 2 - this.ball.x) || -1;
    this.taps = null;
    this.lock(ctx, { a, b, side }, this.now);
  }

  lock(ctx, found, t) {
    try {
      this.models = learn(ctx, [this.ball, found.a, found.b].map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })), this.o.mode);
    } catch (e) { this.seen = 0; this.since = t; return this.say(e.message); }
    this.target = { x: -found.side, y: 0 };                    // play away from the face side
    this.home = { x: this.models.ball.pos.x, y: this.models.ball.pos.y };
    this.address = null; this.frames = []; this.still = null; this.taps = null;
    this.go('settle', t);
  }

  angle(a, b) {
    let nx = -(b.y - a.y), ny = b.x - a.x;
    const u = this.target;
    if (nx * u.x + ny * u.y < 0) { nx = -nx; ny = -ny; }
    const deg = Math.atan2(nx * -u.y + ny * u.x, nx * u.x + ny * u.y) * 180 / Math.PI;
    return deg - (this.o.zeroAtAddress ? this.addressAngle : 0);
  }

  /** ctx holds the current frame at processing size. t is in seconds. */
  frame(ctx, t) {
    this.now = t;
    if (this.state === 'search') return this.search(ctx, t);
    if (this.state === 'ball') return this.face(ctx, t);
    const r = { t, ...step(ctx, this.models) };
    this.ballSeen = !!r.ball;
    this.frames.push(r);
    while (this.frames.length && t - this.frames[0].t > 6) this.frames.shift();
    const ppm = this.models.ballPx / BALL_MM;
    const head = r.a && r.b && { x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2, a: r.a, b: r.b, angle: 0 };
    if (head) { head.angle = this.angle(r.a, r.b); this.head = head; this.lostSince = null; }
    else if ((this.lostSince ??= t) && t - this.lostSince > 3) return this.reset();
    const moved = r.ball && Math.hypot(r.ball.x - this.home.x, r.ball.y - this.home.y) > this.models.ballPx * 0.3;

    if (this.state === 'settle') {
      if (!head || !r.ball || moved) { this.still = null; return; }
      if (!this.still || Math.hypot(head.x - this.still.x, head.y - this.still.y) > 3 * ppm) this.still = { ...head, t };
      else if (t - this.still.t > 0.5) {
        this.address = head; this.addressAngle = 0;
        this.addressAngle = this.angle(head.a, head.b);
        this.go('ready', t); this.o.onReady();
      }
      return;
    }
    const s = head ? ((head.x - this.address.x) * this.target.x + (head.y - this.address.y) * this.target.y) / ppm : null;
    const addLine = phase => {
      if (!head) return;
      const last = this.lines.at(-1);
      if (!last || last.phase !== phase || Math.hypot(head.x - last.x, head.y - last.y) > 14 * ppm) this.lines.push({ ...head, phase });
    };

    if (this.state === 'ready') {
      if (moved) return this.go('settle', t);                   // ball nudged before the stroke
      if (s !== null && s < -10) { this.lines = []; this.impact = null; this.result = null; this.min = s; this.turnedAt = t; this.go('back', t); addLine('back'); }
    } else if (this.state === 'back') {
      if (s !== null) {
        if (s < this.min) { this.min = s; this.top = head; this.turnedAt = t; }
        if (s > this.min + 6 && this.min < -20) { this.gone = 0; this.go('forward', t); addLine('forward'); } else addLine('back');
      }
      if (moved || t - this.since > 4) this.abandon(t);
    } else if (this.state === 'forward') {
      // A fast ball can jump out of the tracker, so vanishing as the head arrives also counts.
      this.gone = !r.ball && s !== null && s > -this.models.ballPx / ppm ? this.gone + 1 : 0;
      if (moved || this.gone > 2) {
        this.impact = { ...(this.previous || head || this.head), phase: 'impact' };
        this.max = s ?? 0; this.maxAt = t; this.go('follow', t);
      } else { addLine('forward'); if (t - this.since > 2) this.abandon(t); }
    } else if (this.state === 'follow') {
      if (s !== null && s > this.max + 1) { this.max = s; this.maxAt = t; addLine('follow'); }
      if (t - this.maxAt > 0.3 || t - this.since > 1.2) this.finish(t);
    }
    if (head) this.previous = head;
  }

  abandon(t) { this.lines = []; this.frames = []; this.still = null; this.go('settle', t); this.say('No ball struck. Back to address.'); }

  finish(t) {
    try {
      const m = analyse(this.frames.filter(f => f.t > this.turnedAt - 2.5), {
        ballPx: this.models.ballPx, hand: this.o.hand, zeroAtAddress: this.o.zeroAtAddress, target: this.target
      });
      // Replace the live estimate of the impact line with the refined one.
      const near = this.frames.filter(f => f.a && f.b).reduce((p, q) => Math.abs(q.t - m.tImpact) < Math.abs(p.t - m.tImpact) ? q : p);
      this.impact = { a: near.a, b: near.b, x: (near.a.x + near.b.x) / 2, y: (near.a.y + near.b.y) / 2, angle: m.face, phase: 'impact' };
      this.o.onPutt(m);
      this.say('Putt measured. Put a ball back on the spot.');
    } catch (e) { this.say(`Not measured: ${e.message}`); }
    // Keep the lines on screen until the next backswing.
    this.frames = []; this.still = null; this.previous = null; this.state = 'settle'; this.since = t;
  }

  search(ctx, t) {
    const b = findBall(ctx);
    if (b && this.ball && Math.hypot(b.x - this.ball.x, b.y - this.ball.y) < 4) this.seen++; else this.seen = 0;
    this.ball = b;
    if (this.seen >= 4) { this.seen = 0; this.taps = null; this.go('ball', t); }
    else if (t - (this.since ??= t) > 6 && !this.taps) { this.taps = []; this.say('Cannot find the ball. Touch it on the screen.'); }
  }

  face(ctx, t) {
    const b = findBall(ctx);
    if (b && Math.hypot(b.x - this.ball.x, b.y - this.ball.y) < b.r) this.ball = b;
    const found = this.o.mode === 'dots' ? findDots(ctx, this.ball) : findFace(grey(ctx), ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data, this.ball);
    const same = found && this.last && Math.hypot(found.a.x - this.last.a.x, found.a.y - this.last.a.y) < 6
      && Math.hypot(found.b.x - this.last.b.x, found.b.y - this.last.b.y) < 6;
    this.seen = same ? this.seen + 1 : 0;
    this.last = found;
    if (this.seen >= 5) { this.seen = 0; return this.lock(ctx, found, t); }
    if (t - this.since > 6 && !this.taps) {
      this.taps = [];
      this.say(this.o.mode === 'dots' ? 'Cannot find the dots. Touch one dot, then the other.' : 'Cannot find the face. Touch one end of its front edge.');
    }
  }

  /** Draw on a canvas that is k times the processing size. */
  draw(g, k) {
    const u = g.canvas.width / 960;
    // Crosshair for placing the ball, and the target line that angles are measured against.
    const cx = g.canvas.width / 2, cy = g.canvas.height / 2;
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = u; g.setLineDash([10 * u, 8 * u]);
    g.beginPath(); g.moveTo(0, cy); g.lineTo(g.canvas.width, cy); g.moveTo(cx, cy - 60 * u); g.lineTo(cx, cy + 60 * u); g.stroke();
    g.setLineDash([]);
    const line = (l, colour, width, extend = 0) => {
      const dx = (l.b.x - l.a.x) * extend, dy = (l.b.y - l.a.y) * extend;
      g.strokeStyle = colour; g.lineWidth = width * u; g.beginPath();
      g.moveTo((l.a.x - dx) * k, (l.a.y - dy) * k); g.lineTo((l.b.x + dx) * k, (l.b.y + dy) * k); g.stroke();
    };
    const label = (l, colour, text) => {
      g.font = `bold ${22 * u}px system-ui`; g.fillStyle = colour;
      g.fillText(text, l.x * k - 20 * u, Math.min(l.a.y, l.b.y) * k - 12 * u);
    };
    const signed = v => `${v >= 0 ? '+' : ''}${v.toFixed(1)}°`;
    const ball = this.state === 'search' ? null : this.state === 'ball' ? this.ball : this.models.ball.pos;
    if (ball && (this.state === 'ball' || this.ballSeen)) {
      const r = this.models && this.state !== 'ball' ? this.models.ballPx / 2 : ball.r;
      g.strokeStyle = this.state === 'ball' || this.state === 'settle' ? '#ff2d20' : '#22dd55';
      g.lineWidth = 4 * u; g.beginPath(); g.arc(ball.x * k, ball.y * k, (r + 5) * k, 0, 7); g.stroke();
    }
    for (const l of this.lines) line(l, PHASE_COLOUR[l.phase], 1.5);
    if (this.impact) { line(this.impact, PHASE_COLOUR.impact, 4, 0.25); label(this.impact, PHASE_COLOUR.impact, `impact ${signed(this.impact.angle)}`); }
    if (['settle', 'ready', 'back', 'forward'].includes(this.state) && this.head && !this.lostSince) {
      const c = this.state === 'forward' ? PHASE_COLOUR.forward : PHASE_COLOUR.back;
      line(this.head, c, 3, 0.15);
      if (!this.impact) label(this.head, c, signed(this.head.angle));
    }
    g.fillStyle = '#fff';
    for (const p of this.taps || []) { g.beginPath(); g.arc(p.x * k, p.y * k, 6 * u, 0, 7); g.fill(); }
  }
}

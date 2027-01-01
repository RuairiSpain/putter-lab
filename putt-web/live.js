// Frame-by-frame state machine for Live mode. It has no camera or page code.
import { current } from './engine.js';
import { grey } from './facetrack.js';
import { analyse, BALL_MM } from './metrics.js';

export const PHASE_COLOUR = { back: '#ffffff', forward: '#ffe600', impact: '#ff2d20', follow: '#20e0c0' };
const RED = '#ff2d20', GREEN = '#22dd55';
const MESSAGE = {
  search: 'Keep the putter out of view and tap the middle of the ball.',
  aim: 'Bring the putter face up behind the ball.',
  hold: 'Lined up. Hold still…', ready: 'Ready. Make your stroke.', back: 'Backswing', forward: 'Forward swing', follow: 'Follow-through'
};

export class Live {
  /** opts: {hand, zeroAtAddress, onReady(), onPutt(metrics), onStatus(text), engine} */
  constructor(opts) { this.o = opts; this.e = opts.engine || current; this.reset(); }

  reset() {
    this.state = 'search'; this.since = null; this.bg = null; this.models = null; this.head = null;
    this.frames = []; this.lines = []; this.impact = null; this.pending = null; this.face = null; this.seen = 0;
    this.say(MESSAGE.search);
  }

  say(text) { if (text !== this.text) { this.text = text; this.o.onStatus(text); } }
  /**
   * Work on the picture turned a quarter turn (or turned back). The stroke always runs across the analysed
   * picture; this is how a stroke running up and down the screen gets there.
   */
  turnRound(ctx) {
    const clockwise = !this.turned;
    this.bg = this.other; this.other = this.e.turn(this.bg, !clockwise);
    this.turned = clockwise;
    ctx.canvas.width = this.bg.w; ctx.canvas.height = this.bg.h;
    ctx.putImageData(new ImageData(this.bg.d.slice(), this.bg.w, this.bg.h), 0, 0);
    const c = this.bg.ball, learned = this.e.learnBall(ctx, { x: Math.round(c.x), y: Math.round(c.y), r: c.r });
    this.models = { ball: learned.ball, ballPx: 2 * c.r };
    this.home = { x: learned.ball.pos.x, y: learned.ball.pos.y };
    this.face = null; this.seen = 0; this.sideways = 0;
  }

  /** How far a face is from sitting behind the ball, in ball radii. */
  miss(found, ball) {
    if (!found) return Infinity;
    const f = this.fit(found.a, found.b, ball);
    return Math.abs(f.offset) + Math.max(0, f.gap) + f.tilt / 12;
  }

  go(state, t) { this.state = state; this.since = t; this.say(MESSAGE[state]); }

  /** Point touched on screen, in processing pixels. Handled on the next frame. */
  tap(p) { if (!['back', 'forward', 'follow'].includes(this.state)) this.pending = p; }

  place(ctx, tap, t) {
    const img = grey(ctx), ball = this.e.fitBall(img, tap);
    let learned;
    try { learned = ball && this.e.learnBall(ctx, { x: Math.round(ball.x), y: Math.round(ball.y), r: ball.r }); } catch {}
    if (!learned) { this.missed = tap; return this.say('No ball found there. Tap its middle again, in good light.'); }
    this.reset();
    this.missed = null;
    this.models = { ball: learned.ball, ballPx: 2 * ball.r };
    this.bg = this.e.background(img.rgba, img.w, img.h, ball);
    this.other = this.e.turn(this.bg, !this.turned);                 // the same picture the other way round
    this.sideways = 0;
    this.home = { x: learned.ball.pos.x, y: learned.ball.pos.y };
    this.go('aim', t);
  }

  /** Where a face sits against the ball, in ball radii: gap in front, and offset along the face. */
  fit(a, b, c = this.bg.ball) {
    const len = Math.hypot(b.x - a.x, b.y - a.y), t = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const gap = (Math.abs((c.x - mid.x) * t.y - (c.y - mid.y) * t.x) - c.r) / c.r;
    const offset = ((c.x - mid.x) * t.x + (c.y - mid.y) * t.y) / c.r * Math.sign(t.y || 1);
    const tilt = Math.abs(Math.atan2(t.x, Math.abs(t.y))) * 180 / Math.PI;
    return { gap, offset, tilt, ok: k => gap > -0.35 * k && gap < 0.7 * k && Math.abs(offset) < 0.45 * k && tilt < 12 * k };
  }

  /** Watch the putter come in until its face is close behind the ball and centred on it. */
  aim(ctx, d, t) {
    const clockwise = !this.turned;
    if (!this.e.ballThere(this.bg, d)) {
      this.face = null; this.seen = 0;
      // Leave the last message up for a moment, so "Putt measured" can be read.
      if (t - this.since > 2) this.say('Put the ball back on the circle, or tap it where it is now.');
      return;
    }
    const found = this.e.findPutter(this.bg, d);
    // Also look the other way round, for a stroke running the other way on screen.
    this.other.shift = this.bg.shift;
    const across = this.e.findPutter(this.other, this.e.turn({ d, w: this.bg.w, h: this.bg.h, shift: 0 }, clockwise).d);
    const miss = this.miss(across, this.other.ball);
    this.sideways = miss < 4 && miss < this.miss(found, this.bg.ball) - 1 ? (this.sideways || 0) + 1 : 0;
    if (this.sideways >= 4) return this.turnRound(ctx);
    this.face = found;
    if (!found) { this.seen = 0; return this.say(MESSAGE.aim); }
    const f = this.fit(found.a, found.b);
    if (!f.ok(1)) {
      this.seen = 0;
      // Screen directions: offset > 0 means the ball is below the middle of the face.
      // A portrait picture is analysed turned, so "down" here is "right" on the screen.
      const way = this.turned ? (f.offset > 0 ? 'right' : 'left') : (f.offset > 0 ? 'down' : 'up');
      if (Math.abs(f.offset) >= 0.45) return this.say(`Move the putter ${way} on the screen.`);
      if (f.gap >= 0.7) return this.say('Closer to the ball.');
      return this.say('Square the face to the dashed line.');
    }
    if (++this.seen < 3) return;
    this.seen = 0;
    try {
      this.models.face = this.e.learnFace(grey(ctx), found.a, found.b, this.bg.ball, this.bg.ball.r);
    } catch (e) { return this.say(e.message); }
    this.target = { x: -found.side, y: 0 };                    // play away from the face side
    this.head = null; this.frames = []; this.still = null; this.lostSince = null; this.previous = null;
    this.go('hold', t);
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
    if (this.pending) { const p = this.pending; this.pending = null; return this.place(ctx, p, t); }
    if (this.state === 'search') return;
    const d = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
    this.e.exposure(this.bg, d);
    if (this.state === 'aim') return this.aim(ctx, d, t);
    const r = { t, ...this.e.step(ctx, this.models) };
    const atSpot = this.e.ballThere(this.bg, d);
    const resting = this.state === 'hold' || this.state === 'ready';
    // A face this close can merge with the ball and confuse the ball tracker, so trust the picture of the spot.
    if (resting && atSpot) r.ball = { ...this.home };
    this.ballSeen = !!r.ball;
    this.frames.push(r);
    while (this.frames.length && t - this.frames[0].t > 6) this.frames.shift();
    const ppm = this.models.ballPx / BALL_MM;
    const head = r.a && r.b && { x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2, a: r.a, b: r.b, angle: 0 };
    if (head) { head.angle = this.angle(r.a, r.b); this.head = head; this.lostSince = null; }
    else if ((this.lostSince ??= t) && t - this.lostSince > 1) return this.abandon(t, 'Lost the putter. Bring it back behind the ball.');
    const away = r.ball && Math.hypot(r.ball.x - this.home.x, r.ball.y - this.home.y) > this.models.ballPx * 0.3;
    const moved = resting ? !atSpot : away;

    if (this.state === 'hold') {
      if (!head || moved || !this.fit(head.a, head.b).ok(1.4)) return this.abandon(t);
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
      // Ball nudged, or the putter moved off line without starting a backswing.
      if (moved || (head && s > -5 && !this.fit(head.a, head.b).ok(1.8))) return this.abandon(t);
      if (s !== null && s < -10) { this.lines = []; this.impact = null; this.result = null; this.min = s; this.turnedAt = t; this.go('back', t); addLine('back'); }
    } else if (this.state === 'back') {
      if (s !== null) {
        if (s < this.min) { this.min = s; this.top = head; this.turnedAt = t; }
        if (s > this.min + 6 && this.min < -20) { this.gone = 0; this.go('forward', t); addLine('forward'); } else addLine('back');
      }
      if (away || t - this.since > 4) this.abandon(t, 'No ball struck. Back to address.');
    } else if (this.state === 'forward') {
      // A fast ball can jump out of the tracker, so vanishing as the head arrives also counts.
      this.gone = !r.ball && s !== null && s > -this.models.ballPx / ppm ? this.gone + 1 : 0;
      if (away || this.gone > 2) {
        this.impact = { ...(this.previous || head || this.head), phase: 'impact' };
        this.max = s ?? 0; this.maxAt = t; this.go('follow', t);
      } else { addLine('forward'); if (t - this.since > 2) this.abandon(t, 'No ball struck. Back to address.'); }
    } else if (this.state === 'follow') {
      if (s !== null && s > this.max + 1) { this.max = s; this.maxAt = t; addLine('follow'); }
      if (t - this.maxAt > 0.3 || t - this.since > 1.2) this.finish(t);
    }
    if (head) this.previous = head;
  }

  abandon(t, why) { this.lines = []; this.frames = []; this.still = null; this.head = null; this.go('aim', t); if (why) this.say(why); }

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
    this.frames = []; this.still = null; this.previous = null; this.head = null; this.face = null; this.state = 'aim'; this.since = t;
  }

  /** Draw in processing pixels; the caller has set the canvas transform. turned: shown a quarter turn back. */
  draw(g, turned, middle) {
    const k = 1, u = 1;
    const line = (l, colour, width, extend = 0) => {
      const dx = (l.b.x - l.a.x) * extend, dy = (l.b.y - l.a.y) * extend;
      g.strokeStyle = colour; g.lineWidth = width * u; g.beginPath();
      g.moveTo((l.a.x - dx) * k, (l.a.y - dy) * k); g.lineTo((l.b.x + dx) * k, (l.b.y + dy) * k); g.stroke();
    };
    const label = (l, colour, text) => {
      g.font = `bold ${22 * u}px system-ui`; g.fillStyle = colour;
      g.save();
      // Just above the line as seen on screen, with the text upright.
      if (turned) { g.translate(Math.max(l.a.x, l.b.x), l.y); g.rotate(Math.PI / 2); } else g.translate(l.x, Math.min(l.a.y, l.b.y));
      g.fillText(text, -20, -12);
      g.restore();
    };
    const signed = v => `${v >= 0 ? '+' : ''}${v.toFixed(1)}°`;
    // Ball centre line: the line angles are measured against. Mid screen until the ball is tapped.
    const y = this.bg ? this.bg.ball.y : middle;
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = u; g.setLineDash([10 * u, 8 * u]);
    g.beginPath(); g.moveTo(-2000, y); g.lineTo(3000, y); g.stroke();
    g.setLineDash([]);
    if (this.missed) {                                         // a yellow ring marks a tap that found no ball
      g.strokeStyle = '#ffe600'; g.lineWidth = 3 * u; g.beginPath(); g.arc(this.missed.x * k, this.missed.y * k, 30 * u, 0, 7); g.stroke();
    }
    if (!this.bg) return;
    const ready = ['ready', 'back', 'forward', 'follow'].includes(this.state);
    const ball = this.state === 'follow' && this.ballSeen ? this.models.ball.pos : this.bg.ball;
    g.strokeStyle = ready ? GREEN : RED; g.lineWidth = 4 * u;
    g.beginPath(); g.arc(ball.x * k, ball.y * k, (this.bg.ball.r + 2) * k, 0, 7); g.stroke();
    for (const l of this.lines) line(l, PHASE_COLOUR[l.phase], 1.5);
    if (this.impact) { line(this.impact, PHASE_COLOUR.impact, 4, 0.25); label(this.impact, PHASE_COLOUR.impact, `impact ${signed(this.impact.angle)}`); }
    // The face now: from the picture difference while aiming, from the tracker once locked.
    const now = this.state === 'aim' ? this.face : this.lostSince ? null : this.head;
    if (now && this.state !== 'follow') {
      const c = this.state === 'forward' ? PHASE_COLOUR.forward : PHASE_COLOUR.back;
      line(now, c, 3, 0.15);
      // Centre mark, to line up with the dashed line.
      const x = (now.a.x + now.b.x) / 2 * k, my = (now.a.y + now.b.y) / 2 * k;
      g.fillStyle = c; g.beginPath(); g.arc(x, my, 5 * u, 0, 7); g.fill();
      if (now === this.head && !this.impact) label(now, c, signed(now.angle));
    }
  }
}

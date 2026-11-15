/**
 * The face-down slope routine. Feed it phone motion samples. It waits for the phone to lie still and flat, takes a
 * reading, signals, waits for the turn, takes a second reading, signals and solves. It never needs the screen.
 */
import { deg } from '../local/numeric'
import { tv } from '../settings/tuning'
import { solveSlope, tiltOf, type SlopeSolution, type Tilt } from './slope'

/** Acceleration includes gravity, in m/s². Rotation rate is in °/s about the phone's own axes. */
export interface MotionSample { t: number; acc: [number, number, number]; gyro: [number, number, number] }

export type FlowStage = 'first' | 'turn' | 'done' | 'failed'
export type FlowEvent = 'first-done' | 'second-done' | 'failed'

export interface FlowResult { solution: SlopeSolution; turnDeg: number; first: Tilt; second: Tilt }

const G = 9.80665

export class AlignFlow {
  stage: FlowStage = 'first'
  message = 'Place the phone face down on the green, camera end towards the hole.'
  result?: FlowResult
  private first?: Tilt
  private psi = 0
  private lastT?: number
  private stillSince: number | null = null
  private psiAtStill = 0
  private buf: Tilt[] = []
  /** Keeps a rejection message on screen until the phone moves again. */
  private sticky = false

  reset(): void {
    this.stage = 'first'
    this.result = undefined
    this.first = undefined
    this.psi = 0
    this.lastT = undefined
    this.stillSince = null
    this.buf = []
    this.sticky = false
    this.message = 'Place the phone face down on the green, camera end towards the hole.'
  }

  private restartRun(msg?: string) {
    this.stillSince = null
    this.buf = []
    if (msg) { this.message = msg; this.sticky = false }
  }

  push(s: MotionSample): FlowEvent[] {
    if (this.stage === 'done' || this.stage === 'failed') return []
    const dt = this.lastT == null ? 0 : Math.min(0.2, Math.max(0, s.t - this.lastT))
    this.lastT = s.t
    if (this.stage === 'turn') this.psi += s.gyro[2] * dt

    const [ax, ay, az] = s.acc
    const mag = Math.hypot(ax, ay, az)
    const rate = Math.hypot(s.gyro[0], s.gyro[1], s.gyro[2])
    const waiting = this.stage === 'first' ? 'Hold the phone still on the green.' : 'Turn the phone about half a turn, then hold it still.'

    if (mag < 0.85 * G || mag > 1.15 * G) { this.restartRun(waiting); return [] }
    if (az >= 0) { this.restartRun('The phone must lie face down.'); return [] }
    const tilt = tiltOf(ax, ay, az)
    if (deg(Math.asin(Math.min(1, Math.hypot(tilt.x, tilt.y)))) > tv('phoneFlatMaxDeg')) { this.restartRun('The phone is not lying flat. Move it to level ground.'); return [] }
    if (rate > tv('phoneStillDps')) { this.restartRun(waiting); return [] }

    if (this.stillSince == null) { this.stillSince = s.t; this.psiAtStill = this.psi; this.buf = [] }
    const held = s.t - this.stillSince
    const stable = tv('phoneStableS')
    if (held >= Math.min(0.5, stable / 3)) this.buf.push(tilt)
    if (held < stable) { if (!this.sticky) this.message = 'Hold still. Measuring.'; return [] }

    // A full hold. Average it and check it was steady.
    const n = this.buf.length
    const mx = this.buf.reduce((a, b) => a + b.x, 0) / n
    const my = this.buf.reduce((a, b) => a + b.y, 0) / n
    const vx = this.buf.reduce((a, b) => a + (b.x - mx) ** 2, 0) / Math.max(1, n - 1)
    const vy = this.buf.reduce((a, b) => a + (b.y - my) ** 2, 0) / Math.max(1, n - 1)
    const sdDeg = deg(Math.asin(Math.min(1, Math.sqrt(vx + vy))))
    const reading: Tilt = { x: mx, y: my }
    this.restartRun()
    if (sdDeg > tv('phoneSteadyDeg')) { this.message = 'The reading was not steady. Hold the phone still.'; this.sticky = true; return [] }

    if (this.stage === 'first') {
      this.first = reading
      this.stage = 'turn'
      this.psi = 0
      this.message = 'First reading done. Turn the phone about half a turn.'
      return ['first-done']
    }
    // Second reading.
    const turn = this.psiAtStill
    if (Math.abs(turn) < tv('phoneMinTurnDeg')) { this.message = `Turn the phone further. It has turned ${Math.abs(turn).toFixed(0)}°.`; this.sticky = true; return [] }
    const solution = solveSlope(this.first as Tilt, reading, turn)
    if (solution.offsetDeg > tv('phoneOffsetMaxDeg')) {
      this.stage = 'failed'
      this.message = 'The two readings disagree. The phone may have rocked. Try again.'
      return ['failed']
    }
    this.result = { solution, turnDeg: turn, first: this.first as Tilt, second: reading }
    this.stage = 'done'
    this.message = 'Slope measured.'
    return ['second-done']
  }
}

/** Finds the putter tap in a still phone: a jolt that does not turn the phone. */
export class TapDetector {
  private base = 0
  private primed = false
  private lastT?: number
  private psi = 0
  private tapAt: number | null = null
  private psiAtTap = 0

  /** Returns 'tap' on a clean tap, 'moved' when the tap turned the phone, otherwise null. */
  push(s: MotionSample): 'tap' | 'moved' | null {
    const dt = this.lastT == null ? 0 : Math.min(0.2, Math.max(0, s.t - this.lastT))
    this.lastT = s.t
    this.psi += s.gyro[2] * dt
    const m = Math.hypot(...s.acc)
    if (!this.primed) { this.base = m; this.primed = true }
    const dev = Math.abs(m - this.base)
    this.base += 0.02 * (m - this.base)
    if (this.tapAt == null && dev > tv('tapSpikeMs2')) { this.tapAt = s.t; this.psiAtTap = this.psi - s.gyro[2] * dt }
    if (this.tapAt != null && s.t - this.tapAt >= 0.4) {
      const turned = Math.abs(this.psi - this.psiAtTap)
      this.tapAt = null
      return turned > tv('tapMoveDeg') ? 'moved' : 'tap'
    }
    return null
  }
}

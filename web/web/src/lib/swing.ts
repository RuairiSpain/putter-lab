/**
 * Finds practice swings in the head sensor stream and measures them. Works on a stream, one sample at a time.
 *
 * The putter sits still at address. The face normal then defines the line: forward is towards the target. From the first
 * movement, acceleration along that line is integrated to speed and distance. Speed is reset at every address, so error
 * cannot build up between swings. Within a swing it grows with time, so the figures are good to a centimetre or two at best.
 * This has only been run on simulated data.
 */
import type { TracePoint } from './strokePath'
import { HeadTracker } from './headYaw'
import { deg, rad } from '../local/numeric'
import { tv } from '../settings/tuning'

type V = [number, number, number]

export interface ImpactMetrics {
  /** Backswing length, cm. */
  backCm: number
  backS: number
  fwdS: number
  /** Back time divided by forward time. */
  tempo: number
  /** Peak speed in the backswing, m/s. */
  backPeakMs: number
  /** Speed as the putter passes the address position, m/s. */
  impactMs: number
  /** Face angle against address at that moment. Positive is turned left. */
  twistDeg: number
  /** Face turn at the top of the backswing, against address. Positive is left. Its size is the arc angle. */
  topTwistDeg: number
  /** Direction the head is moving at impact against the address line, degrees. Positive is left. An estimate. */
  pathDeg: number
  /** Head height at impact against address, cm. */
  zImpactCm: number
  /** Angle of the head's movement up (positive) or down (negative) at impact, degrees. */
  attackDeg: number
}
export interface SwingMetrics extends ImpactMetrics {
  followCm: number
  /** Rise and fall of the head over the swing, cm. */
  vertCm: number
  strokeS: number
  /** Highest the head gets in the follow-through, against address, cm. */
  followPeakCm: number
  /** The swing sampled at 50 Hz, for drawing the stroke and checking the face turn. */
  trace: TracePoint[]
}
export type SwingEvent =
  | { type: 'ready' }
  | { type: 'start' }
  | { type: 'impact'; m: ImpactMetrics }
  | { type: 'end'; m: SwingMetrics }
  | { type: 'ignored'; why: string }

export type SwingState = 'settling' | 'ready' | 'swinging'

const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180
/** Samples kept from before the start, 0.4 s at 200 Hz. */
const PRE = 80
const RING = 50
const ADDRESS_S = 0.5
const MAX_SWING_S = 5

export class SwingTracker {
  private head = new HeadTracker()
  state: SwingState = 'settling'
  private stillT = 0
  private sum: V = [0, 0, 0]
  private n = 0
  private bias: V = [0, 0, 0]
  private ring: number[] = []
  private pre: V[] = []
  private topTwist = 0
  private vLat = 0
  private vAl = 0
  private zFollow = 0
  private trace: TracePoint[] = []
  private tick = 0
  // Swing
  private yaw0 = 0
  private t = 0
  private v = 0
  private x = 0
  private vz = 0
  private z = 0
  private zMax = 0
  private zMin = 0
  private wentBack = false
  private phase: 'back' | 'fwd' | 'follow' = 'back'
  private minX = 0
  private backPeak = 0
  private tTop = 0
  private impact: ImpactMetrics | null = null
  private maxX = 0
  private endStill = 0

  get yawDeg(): number { return this.head.yawDeg }

  reset(): void {
    this.pre = []
    this.head.reset()
    this.head.freeze = false
    this.head.freezeTilt = false
    this.state = 'settling'
    this.stillT = 0; this.sum = [0, 0, 0]; this.n = 0; this.ring = []
  }

  push(acc: V, gyro: V, dt: number): SwingEvent[] {
    const out: SwingEvent[] = []
    const s = this.head.push(acc, gyro, dt)
    if (!s.ready) return out
    const aw = this.head.worldAcc(acc)
    this.ring.push(s.yawDeg)
    if (this.ring.length > RING) this.ring.shift()

    if (this.state === 'settling') {
      if (!s.still) { this.stillT = 0; this.sum = [0, 0, 0]; this.n = 0; return out }
      this.stillT += dt
      this.sum = [this.sum[0] + aw[0], this.sum[1] + aw[1], this.sum[2] + aw[2]]
      this.n++
      if (this.stillT >= ADDRESS_S) {
        this.bias = [this.sum[0] / this.n, this.sum[1] / this.n, this.sum[2] / this.n]
        this.state = 'ready'
        this.head.freezeTilt = true
        out.push({ type: 'ready' })
      }
      return out
    }

    if (this.state === 'ready') {
      this.pre.push(aw)
      if (this.pre.length > PRE) this.pre.shift()
      const dev = Math.hypot(aw[0] - this.bias[0], aw[1] - this.bias[1], aw[2] - this.bias[2])
      const moving = !s.still || dev > tv('swingStartMs2')
      if (!moving) {
        // Follow slow drift in the still reading, but not the first part of a slow start.
        if (dev > 0.1) return out
        const k = Math.min(1, dt / 0.5)
        this.bias = [this.bias[0] + (aw[0] - this.bias[0]) * k, this.bias[1] + (aw[1] - this.bias[1]) * k, this.bias[2] + (aw[2] - this.bias[2]) * k]
        return out
      }
      this.begin()
      out.push({ type: 'start' })
      // Replay the quiet lead-in, so a slow start is timed and integrated from where it really began.
      const from = this.onsetIndex()
      let ev: SwingEvent[] = []
      for (let i = from; i < this.pre.length; i++) ev = ev.concat(this.swing(this.pre[i], s.yawDeg, i === this.pre.length - 1 ? s.still : false, dt))
      this.pre = []
      return out.concat(ev)
    }

    return out.concat(this.swing(aw, s.yawDeg, s.still, dt))
  }

  /** Where the movement began: the last sample before the deviation rose above the quiet level. */
  private onsetIndex(): number {
    let i = this.pre.length - 1
    while (i > 0) {
      const w = this.pre[i - 1]
      if (Math.hypot(w[0] - this.bias[0], w[1] - this.bias[1], w[2] - this.bias[2]) <= 0.1) break
      i--
    }
    return i
  }

  private begin(): void {
    // The angle from a moment before the movement began is the address angle.
    this.yaw0 = this.ring[0] ?? this.head.yawDeg
    this.state = 'swinging'
    this.head.freeze = true
    this.t = 0; this.v = 0; this.x = 0; this.vz = 0; this.z = 0; this.zMax = 0; this.zMin = 0
    this.wentBack = false; this.phase = 'back'; this.minX = 0; this.backPeak = 0; this.tTop = 0
    this.impact = null; this.maxX = 0; this.endStill = 0; this.topTwist = 0; this.vLat = 0; this.vAl = 0; this.zFollow = 0; this.trace = []; this.tick = 0
  }

  private swing(aw: V, yaw: number, still: boolean, dt: number): SwingEvent[] {
    const out: SwingEvent[] = []
    const a: V = [aw[0] - this.bias[0], aw[1] - this.bias[1], aw[2] - this.bias[2]]
    // The putter moves along the way the face points. For an arcing stroke that direction turns with the face.
    const along = a[0] * Math.cos(rad(yaw)) + a[1] * Math.sin(rad(yaw))
    // The same acceleration in the address frame gives the direction the head is really moving, which is the path.
    const y0 = rad(this.yaw0)
    this.vAl += (a[0] * Math.cos(y0) + a[1] * Math.sin(y0)) * dt
    this.vLat += (-a[0] * Math.sin(y0) + a[1] * Math.cos(y0)) * dt
    this.t += dt
    this.v += along * dt
    this.x += this.v * dt
    this.vz += a[2] * dt
    this.z += this.vz * dt
    this.zMax = Math.max(this.zMax, this.z)
    this.zMin = Math.min(this.zMin, this.z)

    if (this.phase === 'back') {
      if (this.x < this.minX) this.minX = this.x
      if (-this.v > this.backPeak) this.backPeak = -this.v
      if (this.x < -0.01) this.wentBack = true
      if (this.wentBack && this.v >= 0) { this.phase = 'fwd'; this.tTop = this.t; this.topTwist = wrap(yaw - this.yaw0) }
    } else if (this.phase === 'fwd') {
      if (this.x >= 0) {
        const backCm = -this.minX * 100
        if (backCm < tv('swingMinBackCm')) { return this.finish('ignored', 'Swing too small.') }
        const backS = this.tTop
        const fwdS = this.t - this.tTop
        this.impact = {
          backCm, backS, fwdS, tempo: fwdS > 0 ? backS / fwdS : 0,
          backPeakMs: this.backPeak, impactMs: this.v, twistDeg: wrap(yaw - this.yaw0), topTwistDeg: this.topTwist,
          pathDeg: deg(Math.atan2(this.vLat, Math.abs(this.vAl) < 1e-6 ? 1e-6 : this.vAl)),
          zImpactCm: this.z * 100,
          attackDeg: deg(Math.atan2(this.vz, Math.abs(this.v) < 1e-6 ? 1e-6 : this.v)),
        }
        this.phase = 'follow'
        this.maxX = this.x
        this.zFollow = this.z
        out.push({ type: 'impact', m: this.impact })
      }
    } else {
      this.maxX = Math.max(this.maxX, this.x)
      this.zFollow = Math.max(this.zFollow, this.z)
    }

    if (this.tick++ % 4 === 0 && this.trace.length < 400) this.trace.push({ t: this.t, xCm: this.x * 100, zCm: this.z * 100, yawDeg: wrap(yaw - this.yaw0), ph: this.phase === 'back' ? 0 : this.phase === 'fwd' ? 1 : 2 })

    const quiet = still && Math.hypot(a[0], a[1], a[2]) < 0.3
    this.endStill = quiet ? this.endStill + dt : 0
    if (this.endStill >= tv('swingEndStillS') || this.t > MAX_SWING_S) {
      if (this.phase === 'follow' && this.impact) {
        const strokeS = this.t - this.endStill
        const m: SwingMetrics = { ...this.impact, followCm: this.maxX * 100, vertCm: (this.zMax - this.zMin) * 100, strokeS, followPeakCm: this.zFollow * 100, trace: this.trace.filter((p) => p.t <= strokeS + 0.1) }
        return out.concat(this.finish('end', '', m))
      }
      return out.concat(this.finish('ignored', this.t > MAX_SWING_S ? 'Swing took too long.' : 'No forward swing found.'))
    }
    return out
  }

  private finish(kind: 'end' | 'ignored', why: string, m?: SwingMetrics): SwingEvent[] {
    this.state = 'settling'
    this.head.freeze = false
    this.head.freezeTilt = false
    this.stillT = 0; this.sum = [0, 0, 0]; this.n = 0
    return [kind === 'end' ? { type: 'end', m: m! } : { type: 'ignored', why }]
  }
}

export { deg }

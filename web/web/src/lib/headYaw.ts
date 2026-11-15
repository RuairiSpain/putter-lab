/**
 * Streams the head sensor into a face angle (yaw) for the in-position check. Gyro integration with a bias that is
 * learned whenever the putter is still, and a gravity pull on tilt while still. Yaw has no reference of its own, so
 * only differences are meaningful: the angle at the tap is the zero.
 *
 * The sensor X axis is taken to point along the face normal, as the default sensor-to-face offset assumes.
 * Acceleration is in g and rotation rate in degrees per second.
 */
import { deg, rad } from '../local/numeric'

const G = 9.80665
type Q = [number, number, number, number]
type V = [number, number, number]

const mul = (a: Q, b: Q): Q => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
]
const norm = (q: Q): Q => { const n = Math.hypot(...q) || 1; return [q[0] / n, q[1] / n, q[2] / n, q[3] / n] }
/** Rotate a body-frame vector into the world frame. */
function rot(q: Q, v: V): V {
  const [w, x, y, z] = q
  return [
    (1 - 2 * (y * y + z * z)) * v[0] + 2 * (x * y - w * z) * v[1] + 2 * (x * z + w * y) * v[2],
    2 * (x * y + w * z) * v[0] + (1 - 2 * (x * x + z * z)) * v[1] + 2 * (y * z - w * x) * v[2],
    2 * (x * z - w * y) * v[0] + 2 * (y * z + w * x) * v[1] + (1 - 2 * (x * x + y * y)) * v[2],
  ]
}
/** World to body. */
const rotInv = (q: Q, v: V): V => rot([q[0], -q[1], -q[2], -q[3]], v)
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const exp = (w: V, dt: number): Q => {
  const ang = Math.hypot(...w) * dt
  if (ang < 1e-12) return [1, 0, 0, 0]
  const s = Math.sin(ang / 2) / Math.hypot(...w)
  return [Math.cos(ang / 2), w[0] * s, w[1] * s, w[2] * s]
}

export interface HeadState { yawDeg: number; still: boolean; ready: boolean }

export class HeadTracker {
  private q: Q | null = null
  private bias: V = [0, 0, 0]
  private stillFor = 0
  private acc: V[] = []
  private gy: V[] = []
  /** Rotation rate below which the putter counts as still. */
  stillDps = 3
  /** Seconds still before the bias is learned and the tilt pulled to gravity. */
  settleS = 0.3
  yawDeg = 0
  still = false
  /** Stops the gravity pull and bias learning. Set during a swing, when acceleration is real and not tilt. */
  freeze = false
  /** Stops only the gravity pull. Set while waiting for a swing, so a slow start is not mistaken for tilt. */
  freezeTilt = false

  private initFrom(up: V): Q {
    // Rotate the measured up direction onto world z.
    const z: V = [0, 0, 1]
    const u = up.map((v) => v / (Math.hypot(...up) || 1)) as V
    const ax = cross(u, z)
    const s = Math.hypot(...ax)
    const c = u[2]
    const ang = Math.atan2(s, c)
    if (s < 1e-9) return c > 0 ? [1, 0, 0, 0] : [0, 1, 0, 0]
    const half = ang / 2
    return norm([Math.cos(half), (ax[0] / s) * Math.sin(half), (ax[1] / s) * Math.sin(half), (ax[2] / s) * Math.sin(half)])
  }

  push(acc: V, gyro: V, dt: number): HeadState {
    // One bad sample would poison the orientation for good, so it is dropped.
    if (![...acc, ...gyro].every(Number.isFinite) || !(dt > 0) || !Number.isFinite(dt)) return { yawDeg: this.yawDeg, still: this.still, ready: this.q !== null }
    const moving = Math.hypot(...gyro) > this.stillDps
    this.still = !moving
    if (moving) { this.stillFor = 0; this.acc = []; this.gy = [] } else { this.stillFor += dt; this.acc.push(acc); this.gy.push(gyro); if (this.acc.length > 400) { this.acc.shift(); this.gy.shift() } }
    const settled = !moving && !this.freeze && this.stillFor >= this.settleS

    if (!this.q) {
      if (settled) {
        const m = this.acc.reduce<V>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0])
        this.q = this.initFrom(m)
        this.bias = this.mean(this.gy)
      }
      return { yawDeg: this.yawDeg, still: this.still, ready: this.q !== null }
    }
    if (settled) {
      // Learn the bias from the still window, and pull tilt (never yaw) towards gravity.
      this.bias = this.mean(this.gy)
      if (!this.freezeTilt) {
      const up = rotInv(this.q, [0, 0, 1])
      const meas = this.mean(this.acc.slice(-20))
      const mn = Math.hypot(...meas) || 1
      const err = cross(meas.map((v) => v / mn) as V, up)
      this.q = norm(mul(this.q, exp(err, 0.5 * dt * 10)))
      }
    }
    const w: V = [rad(gyro[0] - this.bias[0]), rad(gyro[1] - this.bias[1]), rad(gyro[2] - this.bias[2])]
    this.q = norm(mul(this.q, exp(w, dt)))
    const n = rot(this.q, [1, 0, 0])
    this.yawDeg = deg(Math.atan2(n[1], n[0]))
    return { yawDeg: this.yawDeg, still: this.still, ready: true }
  }

  /** Acceleration in the world frame with gravity removed, in m/s². Zero until the sensor has settled. */
  worldAcc(acc: V): V {
    if (!this.q) return [0, 0, 0]
    const w = rot(this.q, acc)
    return [w[0] * G, w[1] * G, (w[2] - 1) * G]
  }

  private mean(v: V[]): V {
    const n = v.length || 1
    return [v.reduce((a, b) => a + b[0], 0) / n, v.reduce((a, b) => a + b[1], 0) / n, v.reduce((a, b) => a + b[2], 0) / n]
  }

  reset(): void { this.freeze = false; this.freezeTilt = false; this.q = null; this.bias = [0, 0, 0]; this.stillFor = 0; this.acc = []; this.gy = []; this.yawDeg = 0 }
}

import { G } from './config'
import { deg, norm3, rad, type M3, type V3 } from './numeric'

const I3: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]
const mul = (A: M3, B: M3): M3 => {
  const o = new Array<number>(9)
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]
  return o
}
const skew = (w: V3): M3 => [0, -w[2], w[1], w[2], 0, -w[0], -w[1], w[0], 0]
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

export function expmSO3(w: V3): M3 {
  const th = norm3(w)
  const K = skew(w)
  if (th < 1e-9) return I3.map((v, i) => v + K[i])
  const Kn = K.map((v) => v / th)
  const K2 = mul(Kn, Kn)
  return I3.map((v, i) => v + Math.sin(th) * Kn[i] + (1 - Math.cos(th)) * K2[i])
}

/** World<-body rotation at address. z is up from gravity, x is the sensor X axis flattened onto the horizontal plane. */
export function initialRotation(a0: V3): M3 {
  const n = norm3(a0)
  const up: V3 = [a0[0] / n, a0[1] / n, a0[2] / n]
  const d = up[0]
  const xw: V3 = [1 - d * up[0], -d * up[1], -d * up[2]]
  const m = norm3(xw)
  const x: V3 = [xw[0] / m, xw[1] / m, xw[2] / m]
  const y = cross(up, x)
  return [...x, ...y, ...up]
}

function orthonormalise(R: M3): M3 {
  const r0 = R.slice(0, 3) as V3
  const n0 = norm3(r0)
  const a = r0.map((v) => v / n0) as V3
  const r1 = R.slice(3, 6)
  const d = a[0] * r1[0] + a[1] * r1[1] + a[2] * r1[2]
  const b0 = [r1[0] - d * a[0], r1[1] - d * a[1], r1[2] - d * a[2]]
  const nb = norm3(b0)
  const b = b0.map((v) => v / nb) as V3
  return [...a, ...b, ...cross(a, b)]
}

/** Incremental gyro integrator. Batch and live paths share it. */
export class StreamingOrientation {
  R: M3
  private n = 0
  private gMag: number
  private kp: number
  private gate: number
  constructor(R0: M3, gMag = 1, kp = 0, gate = 0.08) {
    this.R = [...R0]
    this.gMag = gMag
    this.kp = kp
    this.gate = gate
  }
  update(omegaRad: V3, acc: ArrayLike<number> | null, dt: number): M3 {
    let om = omegaRad
    if (this.kp > 0 && acc) {
      const na = norm3(acc)
      if (Math.abs(na - this.gMag) < this.gate) {
        const c = cross([acc[0] / na, acc[1] / na, acc[2] / na], this.R.slice(6, 9))
        om = [om[0] + this.kp * c[0], om[1] + this.kp * c[1], om[2] + this.kp * c[2]]
      }
    }
    this.R = mul(this.R, expmSO3([om[0] * dt, om[1] * dt, om[2] * dt]))
    if (++this.n % 256 === 0) this.R = orthonormalise(this.R)
    return this.R
  }
}

export function integrateOrientation(t: number[], gyroDps: number[][], acc: number[][], gMag: number, R0: M3, i0: number, kp = 0): M3[] {
  const N = t.length
  const R: M3[] = new Array(N)
  for (let k = 0; k <= i0; k++) R[k] = R0
  const w = gyroDps.map((g) => [rad(g[0]), rad(g[1]), rad(g[2])])
  const so = new StreamingOrientation(R0, gMag, kp)
  for (let k = i0; k < N - 1; k++) {
    R[k + 1] = so.update([0.5 * (w[k][0] + w[k + 1][0]), 0.5 * (w[k][1] + w[k + 1][1]), 0.5 * (w[k][2] + w[k + 1][2])], acc[k + 1], t[k + 1] - t[k])
  }
  return R
}

export function worldAccel(R: M3[], accG: number[][], gMag: number): number[][] {
  const s = G / gMag
  return R.map((m, i) => {
    const a = accG[i]
    return [(m[0] * a[0] + m[1] * a[1] + m[2] * a[2]) * s, (m[3] * a[0] + m[4] * a[1] + m[5] * a[2]) * s, (m[6] * a[0] + m[7] * a[1] + m[8] * a[2]) * s - G]
  })
}

/** Cumulative trapezoid of rows. The first output row is zero. */
export function cumtrapz(y: number[][], t: number[]): number[][] {
  const out: number[][] = new Array(y.length)
  out[0] = [0, 0, 0]
  for (let i = 1; i < y.length; i++) {
    const dt = t[i] - t[i - 1]
    out[i] = [out[i - 1][0] + 0.5 * (y[i][0] + y[i - 1][0]) * dt, out[i - 1][1] + 0.5 * (y[i][1] + y[i - 1][1]) * dt, out[i - 1][2] + 0.5 * (y[i][2] + y[i - 1][2]) * dt]
  }
  return out
}

/**
 * Integrate with zero-velocity updates at address and the top of the backswing. A constant acceleration bias
 * fitted on that segment is removed. After impact the velocity is ramped to zero at the end of the stroke.
 */
export function zuptIntegrate(t: number[], aw: number[][], iS: number, iTop: number, iImp: number, iEnd: number) {
  const N = t.length
  const ts = t.slice(iS)
  const vRaw = cumtrapz(aw.slice(iS), ts)
  const span = t[iTop] - t[iS]
  const bias: V3 = [vRaw[iTop - iS][0] / span, vRaw[iTop - iS][1] / span, vRaw[iTop - iS][2] / span]
  const v = cumtrapz(aw.slice(iS).map((a) => [a[0] - bias[0], a[1] - bias[1], a[2] - bias[2]]), ts)
  const jImp = iImp - iS, jEnd = iEnd - iS
  const resid = [...v[jEnd]] as V3
  const ramp = new Array<number>(v.length).fill(0)
  if (jEnd > jImp) for (let k = jImp + 1; k <= jEnd; k++) ramp[k] = (k - jImp) / (jEnd - jImp)
  for (let k = jEnd + 1; k < v.length; k++) ramp[k] = 1
  const vEnd = [...v[jEnd]]
  for (let k = 0; k < v.length; k++) for (let c = 0; c < 3; c++) v[k][c] -= ramp[k] * vEnd[c]
  for (let k = jEnd; k < v.length; k++) v[k] = [0, 0, 0]
  const p = cumtrapz(v, ts)
  const vel: number[][] = Array.from({ length: N }, () => [0, 0, 0])
  const pos: number[][] = Array.from({ length: N }, () => [0, 0, 0])
  for (let k = 0; k < v.length; k++) { vel[iS + k] = v[k]; pos[iS + k] = p[k] }
  return { vel, pos, bias, resid }
}

/** Move position and velocity from the sensor to the face centre. rB is the sensor to face vector in the sensor frame. */
export function facePoint(R: M3[], pos: number[][], vel: number[][], omegaRad: number[][], rB: V3, iS: number) {
  const off = R.map((m) => [m[0] * rB[0] + m[1] * rB[1] + m[2] * rB[2], m[3] * rB[0] + m[4] * rB[1] + m[5] * rB[2], m[6] * rB[0] + m[7] * rB[1] + m[8] * rB[2]])
  const posF = pos.map((p, i) => (i < iS ? [0, 0, 0] : [p[0] + off[i][0] - off[iS][0], p[1] + off[i][1] - off[iS][1], p[2] + off[i][2] - off[iS][2]]))
  const velF = vel.map((v, i) => {
    const w = cross(omegaRad[i], rB)
    const m = R[i]
    return [v[0] + m[0] * w[0] + m[1] * w[1] + m[2] * w[2], v[1] + m[3] * w[0] + m[4] * w[1] + m[5] * w[2], v[2] + m[6] * w[0] + m[7] * w[1] + m[8] * w[2]]
  })
  return { pos: posF, vel: velF }
}

export const yawDeg = (R: M3[]): number[] => R.map((m) => deg(Math.atan2(m[3], m[0])))
export const pitchDeg = (R: M3[]): number[] => R.map((m) => deg(Math.asin(Math.max(-1, Math.min(1, m[6])))))
export const rollDeg = (R: M3[]): number[] => R.map((m) => deg(Math.atan2(m[7], m[8])))

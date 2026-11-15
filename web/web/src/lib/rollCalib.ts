/**
 * Fits the ball-to-head speed ratio to real putts. For each putt: the head speed the sensor measured and the distance the
 * ball rolled on a flat green. Roll is proportional to the square of the ratio, so the best fit is a least squares
 * line through the origin on that square.
 */
import { FT } from '../local/config'
import { tv } from '../settings/tuning'

export interface CalibRow { headMs: number; rollM: number }
export interface Fit {
  ratio: number
  n: number
  /** Typical error of the fitted model against your putts, metres. */
  rmsM: number
  maxErrM: number
  predicted: number[]
}

export const MIN_PUTTS = 3

export function fitRatio(rows: CalibRow[], stimpFt: number = tv('stimpFt')): Fit | null {
  const use = rows.filter((r) => r.headMs > 0.05 && r.rollM > 0)
  if (use.length < MIN_PUTTS) return null
  const a = tv('releaseSpeedMs') ** 2 / (2 * stimpFt * FT)
  // Roll = ratio² × u, where u is the roll at a ratio of one.
  const u = use.map((r) => (r.headMs * r.headMs) / (2 * a))
  const k = use.reduce((s, r, i) => s + r.rollM * u[i], 0) / u.reduce((s, x) => s + x * x, 0)
  const predicted = u.map((x) => k * x)
  const err = use.map((r, i) => predicted[i] - r.rollM)
  return {
    ratio: Math.sqrt(k),
    n: use.length,
    rmsM: Math.sqrt(err.reduce((s, e) => s + e * e, 0) / err.length),
    maxErrM: Math.max(...err.map(Math.abs)),
    predicted,
  }
}

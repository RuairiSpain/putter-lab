import { mean, sd } from './stats'

export interface Fit { slope: number; intercept: number; r2: number }

/** Least-squares line y = slope*x + intercept. Null with fewer than 3 points or no spread in x. */
export function linearFit(xs: number[], ys: number[]): Fit | null {
  const n = xs.length
  if (n < 3) return null
  const mx = mean(xs), my = mean(ys)
  let sxx = 0, sxy = 0, syy = 0
  for (let i = 0; i < n; i++) { sxx += (xs[i] - mx) ** 2; sxy += (xs[i] - mx) * (ys[i] - my); syy += (ys[i] - my) ** 2 }
  if (sxx === 0) return null
  const slope = sxy / sxx
  return { slope, intercept: my - slope * mx, r2: syy === 0 ? 0 : (sxy * sxy) / (sxx * syy) }
}

import { defaultOf, tv } from '../settings/tuning'

export const MIN_FOR_DRIFT = defaultOf('minForDrift')

/**
 * Compares the first and second half of the session. A shift larger than the drift limit (one spread by default, the SD of all strokes) is drift.
 * With `side`, the sign means left (positive) or right (negative).
 */
export function driftLine(values: number[], unit: string, side = false): string {
  const n = values.length
  if (n < tv('minForDrift')) return `Needs ${tv('minForDrift')} strokes to check for drift.`
  const h = Math.floor(n / 2)
  const diff = mean(values.slice(n - h)) - mean(values.slice(0, h))
  const spread = sd(values)
  const limit = tv('driftSdMultiple')
  if (Math.abs(diff) < limit * spread) return `No drift. The first and second half average within ${limit === 1 ? 'one spread' : `${limit} spreads`} of each other.`
  const dir = side ? (diff > 0 ? 'further left' : 'further right') : diff > 0 ? 'higher' : 'lower'
  return `Drift: the second half averages ${Math.abs(diff).toFixed(2)}${unit} ${dir} than the first.`
}

/** Head speeds that roll the ball the target distance plus or minus the tolerance. Roll goes with speed squared. */
export function paceBandSpeeds(neededMs: number, distanceM: number, toleranceM: number): [number, number] {
  const lo = Math.max(0, distanceM - toleranceM)
  return [neededMs * Math.sqrt(lo / distanceM), neededMs * Math.sqrt((distanceM + toleranceM) / distanceM)]
}

/** Forward stroke length that gives a wanted speed, from a fit of speed against length. Null if the fit is flat or negative. */
export function lengthForSpeed(fit: Fit, speedMs: number): number | null {
  return fit.slope > 0 ? (speedMs - fit.intercept) / fit.slope : null
}

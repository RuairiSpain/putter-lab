import { countPeaks, diff, median, savgol, sum } from './numeric'
import type { Track } from './track'

export const WINDOW = 15
export const POLY = 4

export function pathDerivs(trk: Track): { speed: number[]; acc: number[]; jerk: number[] } {
  const dt = median(diff(trk.t))
  const speed = trk.vel.map((v) => Math.hypot(v[0], v[1]))
  const w = Math.min(WINDOW, Math.floor(speed.length / 2) * 2 - 1)
  return { speed, acc: savgol(speed, w, POLY, 1, dt), jerk: savgol(speed, w, POLY, 2, dt) }
}

/** Dimensionless jerk cost, sqrt(0.5 * integral(j^2) * T^5 / L^2). Lower is smoother. */
export function normalisedJerk(jerk: number[], dt: number, lengthM: number): number {
  const T = dt * (jerk.length - 1)
  if (T <= 0 || lengthM <= 0) return NaN
  return Math.sqrt(0.5 * (sum(jerk.map((j) => j * j)) * dt) * T ** 5 / lengthM ** 2)
}

/** Top of backswing to just before impact. The filter smears the impact step over half a window. */
export function forwardSlice(trk: Track): [number, number] {
  return [trk.phases.iTop, trk.phases.iImp - Math.floor(WINDOW / 2)]
}

export function speedPeaks(speed: number[], relProminence = 0.05): number {
  const mx = Math.max(...speed)
  if (speed.length < 3 || mx <= 0) return 0
  return countPeaks([0, ...speed, 0], relProminence * mx)
}

export function accelSignChanges(acc: number[], relDeadBand = 0.1): number {
  if (!acc.length) return 0
  const pk = Math.max(...acc.map(Math.abs))
  const a = acc.filter((v) => Math.abs(v) > relDeadBand * pk)
  let n = 0
  for (let i = 1; i < a.length; i++) if (Math.sign(a[i]) !== Math.sign(a[i - 1])) n++
  return a.length > 1 ? n : 0
}

import type { Config } from './config'
import { argmax, argmin, colMedian, diff, median, norm3 } from './numeric'

export interface Phases { iA0: number; iA1: number; iS: number; iTop: number; iImp: number; iEnd: number }

export function findAddress(t: number[], acc: number[][], gyro: number[][], det: Config['detect']): [number, number] {
  const fs = 1 / median(diff(t))
  const n0 = Math.trunc(0.3 * fs)
  const g0 = colMedian(gyro, 0, n0), a0 = colMedian(acc, 0, n0)
  const moving = t.map((_, i) =>
    norm3([gyro[i][0] - g0[0], gyro[i][1] - g0[1], gyro[i][2] - g0[2]]) > det.stillGyroDps ||
    norm3([acc[i][0] - a0[0], acc[i][1] - a0[1], acc[i][2] - a0[2]]) > det.stillAccG)
  let onset = -1
  for (let k = 0; k < t.length - 2; k++) if (moving[k] && moving[k + 1] && moving[k + 2]) { onset = k; break }
  if (onset < 0) throw new Error('No motion found. Was the stroke recorded?')
  const i0 = Math.trunc(0.1 * fs), i1 = onset - Math.trunc(det.onsetPadS * fs)
  if ((i1 - i0) / fs < det.minStillS) throw new Error(`Need at least ${det.minStillS.toFixed(1)} s still at address, got ${((i1 - i0) / fs).toFixed(2)} s`)
  return [i0, i1]
}

/** vRaw is velocity from a first integration with drift, starting at iA1. */
export function detectPhases(t: number[], gyro: number[][], gbias: number[], aw: number[][], vRaw: number[][], iA0: number, iA1: number, det: Config['detect']): Phases {
  const fs = 1 / median(diff(t))
  const iS = iA1, N = t.length
  const vx = vRaw.map((v) => v[0])
  const jPk = argmax(vx)
  let jTop = -1
  for (let k = 0; k < jPk; k++) if (vx[k] <= 0) jTop = k
  if (jTop < 0) throw new Error('No backswing found (forward velocity never negative).')
  const w = Math.trunc(0.04 * fs)
  const lo = Math.max(1, jTop - w), hi = Math.min(vx.length - 1, jTop + w)
  const sp = vRaw.map((v) => Math.hypot(v[0], v[1]))
  jTop = argmin(sp, lo, hi)
  const iTop = iS + jTop, iPk = iS + jPk
  const lo2 = Math.max(iPk - 5, iTop + 1), hi2 = Math.min(iPk + 9, N - 1)
  const iImp = argmin(aw.map((a) => a[0]), lo2, hi2)
  const still = t.map((_, i) =>
    norm3([gyro[i][0] - gbias[0], gyro[i][1] - gbias[1], gyro[i][2] - gbias[2]]) < det.endGyroDps && norm3(aw[i]) < det.endAccMs2)
  const m = Math.trunc(det.endStillS * fs)
  let iEnd = N - 1
  for (let k = iImp + 3; k < N - m; k++) {
    let ok = true
    for (let q = k; q < k + m; q++) if (!still[q]) { ok = false; break }
    if (ok) { iEnd = k; break }
  }
  return { iA0, iA1, iS, iTop, iImp, iEnd }
}

/**
 * Turn bursty BLE arrival times into sample times. Mirrors putterlab/timebase.py.
 *
 * Delay is one-sided: a packet can arrive late, never early. So the lower envelope of (arrival - n*dt)
 * follows the true sample clock, and a persistent upward step of it marks lost samples.
 */
import { argmax, diff, median, percentile, roundHalfEven } from './numeric'

export interface TimeFit {
  t: number[]
  dt: number
  rateHz: number
  lost: [number, number][]
  nLost: number
  jitterP95Ms: number
  maxDelayMs: number
  notes: string[]
}

/** Median pairwise slope. Above 20000 pairs it takes an evenly spaced subset. NumPy used a seeded random subset. */
export function theilSen(x: number[], y: number[], maxSpan?: number): number {
  const n = x.length
  if (n < 2) return 0
  let pairs: [number, number][] = []
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j])
  if (maxSpan != null) {
    const keep = pairs.filter(([i, j]) => x[j] - x[i] <= maxSpan)
    if (keep.length) pairs = keep
  }
  if (pairs.length > 20000) {
    const stride = pairs.length / 20000
    pairs = Array.from({ length: 20000 }, (_, k) => pairs[Math.floor(k * stride)])
  }
  return median(pairs.map(([i, j]) => (y[j] - y[i]) / (x[j] - x[i])))
}

export function sampleTimesLs(hostT: number[]): TimeFit {
  const n = hostT.length
  const mx = (n - 1) / 2
  const my = hostT.reduce((a, b) => a + b, 0) / n
  let sxy = 0, sxx = 0
  for (let i = 0; i < n; i++) { sxy += (i - mx) * (hostT[i] - my); sxx += (i - mx) ** 2 }
  const b = sxy / sxx, a = my - b * mx
  const t = hostT.map((_, i) => a + b * i)
  const d = hostT.map((h, i) => h - t[i])
  return { t, dt: b, rateHz: 1 / b, lost: [], nLost: 0, jitterP95Ms: 1e3 * percentile(d.map(Math.abs), 95), maxDelayMs: 1e3 * Math.max(...d), notes: ['least-squares fit'] }
}

export function reconstructTimes(hostT: number[], nominalHz = 200, block = 20, confirm = 4): TimeFit {
  const a = hostT
  const N = a.length
  const dt0 = 1 / nominalHz
  if (N < 8 * block) {
    const fit = sampleTimesLs(a)
    fit.notes.push('record too short for envelope fit')
    return fit
  }
  const o = a.map((v, i) => v - i * dt0)
  const nb = Math.floor(N / block)
  const starts = Array.from({ length: nb }, (_, i) => i * block)
  const ends = starts.map((s) => s + block)
  ends[nb - 1] = N
  const cen = starts.map((s, i) => (s + ends[i] - 1) / 2)
  const blockMin = (arr: number[]) => starts.map((s, i) => Math.min(...arr.slice(s, ends[i])))
  const m = blockMin(o)
  const slope = theilSen(cen, m, 8 * block)
  const o2 = o.map((v, i) => v - slope * i)
  const m2 = m.map((v, i) => v - slope * cen[i])

  let level = Math.min(...m2.slice(0, 4))
  const events: [number, number][] = []
  let lastS = 0
  for (let j = 0; j < nb; j++) {
    const d = m2[j] - level
    if (d < 0) level = m2[j]
    else if (d > 0.6 * dt0 && j + confirm <= nb) {
      const win = m2.slice(j, j + confirm)
      const plateau = Math.min(...win)
      const k = roundHalfEven((plateau - level) / dt0)
      if (k >= 2 && win.every((w) => w >= plateau - 0.3 * dt0 && w <= plateau + 1.3 * dt0)) {
        const lo = j > 0 ? starts[j - 1] : 0
        let lastLow = -1
        for (let q = lo; q < starts[j]; q++) if (o2[q] <= level + 0.6 * dt0) lastLow = q - lo
        let s = lo + (lastLow >= 0 ? lastLow + 1 : starts[j] - lo)
        s = Math.max(s, lastS + 1)
        events.push([s, k])
        lastS = s
        level = plateau
        j += confirm - 1
      }
    }
  }
  const L = new Array<number>(N).fill(0)
  for (const [s, k] of events) for (let i = s; i < N; i++) L[i] += k
  const idx = L.map((l, i) => i + l)
  const o3 = a.map((v, i) => v - idx[i] * dt0)
  const m3 = blockMin(o3)
  const x = cen.map((c) => idx[Math.trunc(c)])
  const slope2 = theilSen(x, m3)
  const dt = dt0 + slope2
  const c0 = median(m3.map((v, i) => v - slope2 * x[i]))
  const t = idx.map((i) => c0 + i * dt)
  const p2 = percentile(a.map((v, i) => v - t[i]), 2)
  const delay = a.map((v, i) => v - t[i] - p2)
  const notes: string[] = []
  const nLost = events.reduce((s, [, k]) => s + k, 0)
  if (nLost) notes.push(`${nLost} samples missing in ${events.length} gap(s). Single lost samples are not detectable`)
  if (Math.abs(1 / dt / nominalHz - 1) > 0.03) notes.push(`sample rate ${(1 / dt).toFixed(1)} Hz differs from nominal ${nominalHz.toFixed(0)} Hz`)
  return { t, dt, rateHz: 1 / dt, lost: events, nLost, jitterP95Ms: 1e3 * percentile(delay, 95), maxDelayMs: 1e3 * Math.max(...delay), notes }
}

/** True where a grid point lies inside a span with more than `tolerate` missing samples. */
export function gapMask(tEst: number[], grid: number[], rateHz: number, tolerate = 0): boolean[] {
  const dt = 1 / rateHz
  const mask = new Array<boolean>(grid.length).fill(false)
  const d = diff(tEst)
  for (let g = 0; g < d.length; g++) {
    if (d[g] > (tolerate + 1.5) * dt) for (let i = 0; i < grid.length; i++) if (grid[i] > tEst[g] && grid[i] < tEst[g + 1]) mask[i] = true
  }
  return mask
}

/** Linear resampling onto a uniform grid. The grid length matches numpy.arange. */
export function resampleUniform(tEst: number[], arrays: number[][][], rateHz: number) {
  const dt = 1 / rateHz
  const lo = tEst[0], hi = tEst[tEst.length - 1]
  const n = Math.max(0, Math.ceil((hi - lo) / dt))
  const grid = Array.from({ length: n }, (_, i) => lo + i * dt)
  const out = arrays.map((arr) => {
    const cols = arr[0].length
    const res: number[][] = Array.from({ length: n }, () => new Array<number>(cols))
    let j = 0
    for (let i = 0; i < n; i++) {
      const g = grid[i]
      while (j < tEst.length - 2 && tEst[j + 1] < g) j++
      const f = Math.min(1, Math.max(0, (g - tEst[j]) / (tEst[j + 1] - tEst[j])))
      for (let c = 0; c < cols; c++) res[i][c] = arr[j][c] + f * (arr[j + 1][c] - arr[j][c])
    }
    return res
  })
  return { grid, out, gapStrict: gapMask(tEst, grid, rateHz, 0) }
}

/** Linear interpolation of columns onto a grid. Values outside the range take the nearest end, like numpy.interp. */
export function interpColumns(grid: number[], t: number[], arr: number[][]): number[][] {
  const cols = arr[0].length
  const out: number[][] = Array.from({ length: grid.length }, () => new Array<number>(cols))
  let j = 0
  for (let i = 0; i < grid.length; i++) {
    const g = grid[i]
    if (g <= t[0]) { for (let c = 0; c < cols; c++) out[i][c] = arr[0][c]; continue }
    if (g >= t[t.length - 1]) { for (let c = 0; c < cols; c++) out[i][c] = arr[arr.length - 1][c]; continue }
    while (j < t.length - 2 && t[j + 1] < g) j++
    const f = (g - t[j]) / (t[j + 1] - t[j])
    for (let c = 0; c < cols; c++) out[i][c] = arr[j][c] + f * (arr[j + 1][c] - arr[j][c])
  }
  return out
}

/** Gyro magnitude after removing the mean of the first 0.4 s. A rigid putter gives the same value at both sensors. */
function gyroMag(t: number[], gyro: number[][]): number[] {
  let n0 = 5
  const lim = t[0] + 0.4
  let k = 0
  while (k < t.length && t[k] < lim) k++
  n0 = Math.max(5, k)
  const m = [0, 0, 0]
  for (let i = 0; i < n0; i++) for (let c = 0; c < 3; c++) m[c] += gyro[i][c] / n0
  return gyro.map((g) => Math.hypot(g[0] - m[0], g[1] - m[1], g[2] - m[2]))
}

/**
 * Lag L such that sensor B reads at t+L what sensor A read at t. Returns seconds and the normalised correlation at
 * the peak. A low correlation means too little rotation to align on, so do not trust the lag. Mirrors timebase.estimate_lag.
 */
export function estimateLag(ta: number[], ga: number[][], tb: number[], gb: number[][], maxLag = 0.25, dt = 0.001): { lagS: number; score: number } {
  const ma = gyroMag(ta, ga), mb = gyroMag(tb, gb)
  const lo = Math.max(ta[0], tb[0]) + maxLag
  const hi = Math.min(ta[ta.length - 1], tb[tb.length - 1]) - maxLag
  const grid: number[] = []
  for (let g = lo; g < hi; g += dt) grid.push(g)
  if (grid.length < 50) return { lagS: 0, score: 0 }
  const A = interpColumns(grid, ta, ma.map((v) => [v])).map((r) => r[0])
  const am = A.reduce((a, b) => a + b, 0) / A.length
  for (let i = 0; i < A.length; i++) A[i] -= am
  const na = Math.hypot(...A) + 1e-12
  const nl = Math.round((2 * maxLag) / dt) + 1
  const lags = Array.from({ length: nl }, (_, i) => -maxLag + i * dt)
  const bcol = mb.map((v) => [v])
  const sc = lags.map((L) => {
    const B = interpColumns(grid.map((g) => g + L), tb, bcol).map((r) => r[0])
    const bm = B.reduce((a, b) => a + b, 0) / B.length
    let dot = 0, nb = 0
    for (let i = 0; i < B.length; i++) { const b = B[i] - bm; dot += A[i] * b; nb += b * b }
    return dot / (na * (Math.sqrt(nb) + 1e-12))
  })
  let k = 0
  for (let i = 1; i < sc.length; i++) if (sc[i] > sc[k]) k = i
  let off = 0
  if (k > 0 && k < lags.length - 1) {
    const den = sc[k - 1] - 2 * sc[k] + sc[k + 1]
    off = den !== 0 ? (0.5 * (sc[k - 1] - sc[k + 1])) / den : 0
  }
  return { lagS: lags[k] + off * dt, score: sc[k] }
}

export { argmax }

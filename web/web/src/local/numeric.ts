/** Small numeric helpers that match the NumPy and SciPy behaviour the Python analysis relies on. */

export type V3 = [number, number, number]
export type M3 = number[] // row-major, length 9

export const sum = (v: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i]; return s }
export const mean = (v: ArrayLike<number>): number => sum(v) / v.length

/** NumPy median: mean of the two middle values for an even count. */
export function median(v: ArrayLike<number>): number {
  const a = Array.from(v).sort((x, y) => x - y)
  const n = a.length
  if (!n) return NaN
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2
}

/** NumPy percentile, linear interpolation. */
export function percentile(v: ArrayLike<number>, q: number): number {
  const a = Array.from(v).sort((x, y) => x - y)
  if (!a.length) return NaN
  const pos = ((a.length - 1) * q) / 100
  const lo = Math.floor(pos), hi = Math.ceil(pos)
  return a[lo] + (a[hi] - a[lo]) * (pos - lo)
}

/** Python round(): halves go to the even neighbour. */
export function roundHalfEven(x: number): number {
  const r = Math.round(x)
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r
}

export const norm2 = (x: number, y: number): number => Math.hypot(x, y)
export const norm3 = (v: ArrayLike<number>): number => Math.hypot(v[0], v[1], v[2])
export const deg = (r: number): number => (r * 180) / Math.PI
export const rad = (d: number): number => (d * Math.PI) / 180

export const diff = (v: ArrayLike<number>): number[] => Array.from({ length: Math.max(0, v.length - 1) }, (_, i) => v[i + 1] - v[i])

export function argmax(v: ArrayLike<number>, lo = 0, hi = v.length): number {
  let k = lo
  for (let i = lo + 1; i < hi; i++) if (v[i] > v[k]) k = i
  return k
}
export function argmin(v: ArrayLike<number>, lo = 0, hi = v.length): number {
  let k = lo
  for (let i = lo + 1; i < hi; i++) if (v[i] < v[k]) k = i
  return k
}

/** Column mean of rows [a, b). */
export function colMean(rows: number[][], a: number, b: number): V3 {
  const o: V3 = [0, 0, 0]
  for (let i = a; i < b; i++) for (let c = 0; c < 3; c++) o[c] += rows[i][c]
  return [o[0] / (b - a), o[1] / (b - a), o[2] / (b - a)]
}
export function colMedian(rows: number[][], a: number, b: number): V3 {
  return [0, 1, 2].map((c) => median(rows.slice(a, b).map((r) => r[c]))) as V3
}

/** Solve A x = b for a small dense system by Gaussian elimination with partial pivoting. */
export function solve(A: number[][], b: number[]): number[] {
  const n = b.length
  const M = A.map((r, i) => [...r, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c]
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  const x = new Array<number>(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n]
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]
    x[r] = s / M[r][r]
  }
  return x
}

/** Least-squares polynomial fit in a centred coordinate. Returns coefficients a_0..a_p for u = x - centre. */
export function polyfitCentred(xs: number[], ys: number[], order: number, centre: number): number[] {
  const n = order + 1
  const AtA = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  const Aty = new Array<number>(n).fill(0)
  for (let i = 0; i < xs.length; i++) {
    const u = xs[i] - centre
    const pw = Array.from({ length: n }, (_, j) => u ** j)
    for (let r = 0; r < n; r++) {
      Aty[r] += pw[r] * ys[i]
      for (let c = 0; c < n; c++) AtA[r][c] += pw[r] * pw[c]
    }
  }
  return solve(AtA, Aty)
}

const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1))

/** Derivative of order d of a polynomial a_0..a_p at u. */
export function polyderEval(a: number[], d: number, u: number): number {
  let s = 0
  for (let j = d; j < a.length; j++) s += (fact(j) / fact(j - d)) * a[j] * u ** (j - d)
  return s
}

/**
 * scipy.signal.savgol_filter with mode='interp': a centred convolution inside, and a polynomial fit to the
 * first and last window at the edges.
 */
export function savgol(x: ArrayLike<number>, window: number, order: number, deriv = 0, delta = 1): number[] {
  const n = x.length
  if (window % 2 === 0 || window > n) throw new Error('savgol window must be odd and no longer than the data')
  const h = (window - 1) / 2
  const u = Array.from({ length: window }, (_, i) => i - h)
  // Coefficients: row `deriv` of the pseudo-inverse of the Vandermonde matrix, times deriv!.
  const p = order + 1
  const AtA = Array.from({ length: p }, (_, r) => Array.from({ length: p }, (_, c) => sum(u.map((v) => v ** (r + c)))))
  const e = new Array<number>(p).fill(0)
  e[deriv] = 1
  const w = solve(AtA, e) // (AtA)^-1 e_deriv
  const coeff = u.map((v) => (fact(deriv) * sum(w.map((wj, j) => wj * v ** j))) / delta ** deriv)
  const y = new Array<number>(n).fill(0)
  for (let i = h; i < n - h; i++) {
    let s = 0
    for (let k = 0; k < window; k++) s += coeff[k] * x[i - h + k]
    y[i] = s
  }
  const xs = Array.from({ length: window }, (_, i) => i)
  const head = polyfitCentred(xs, Array.from({ length: window }, (_, i) => x[i]), order, h)
  for (let i = 0; i < h; i++) y[i] = polyderEval(head, deriv, i - h) / delta ** deriv
  const t0 = n - window
  const tail = polyfitCentred(xs, Array.from({ length: window }, (_, i) => x[t0 + i]), order, h)
  for (let i = n - h; i < n; i++) y[i] = polyderEval(tail, deriv, i - t0 - h) / delta ** deriv
  return y
}

/**
 * Count of peaks with at least the given prominence. Matches scipy.signal.find_peaks for strict maxima,
 * with a flat top counted once.
 */
export function countPeaks(x: ArrayLike<number>, prominence: number): number {
  const n = x.length
  let count = 0
  let i = 1
  while (i < n - 1) {
    if (x[i - 1] < x[i]) {
      let a = i
      while (a + 1 < n && x[a + 1] === x[i]) a++
      if (a + 1 < n && x[a + 1] < x[i]) {
        const mid = Math.floor((i + a) / 2)
        let lmin = x[mid]
        for (let j = mid - 1; j >= 0 && x[j] <= x[mid]; j--) lmin = Math.min(lmin, x[j])
        let rmin = x[mid]
        for (let j = mid + 1; j < n && x[j] <= x[mid]; j++) rmin = Math.min(rmin, x[j])
        if (x[mid] - Math.max(lmin, rmin) >= prominence) count++
      }
      i = a + 1
    } else i++
  }
  return count
}

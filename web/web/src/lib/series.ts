/** Index of the sample nearest to a time. t must be ascending. */
export function indexAt(t: number[], tMs: number): number {
  let lo = 0
  let hi = t.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (t[mid] <= tMs) lo = mid
    else hi = mid
  }
  return Math.abs(t[lo] - tMs) <= Math.abs(t[hi] - tMs) ? lo : hi
}

export const valueAt = (t: number[], y: number[], tMs: number): number => y[indexAt(t, tMs)]

export function extent(values: number[]): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const v of values) {
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  return [lo, hi]
}

/** Steps of 1, 2, 2.5, 5 times a power of ten, giving at most maxTicks ticks inside [lo, hi]. */
export function niceTicks(lo: number, hi: number, maxTicks = 6): number[] {
  const span = hi - lo
  if (!(span > 0)) return [lo]
  const raw = span / maxTicks
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v / step) * step)
  return out
}

export function linePath(xs: number[], ys: number[], sx: (v: number) => number, sy: (v: number) => number, stride = 1): string {
  let d = ''
  for (let i = 0; i < xs.length; i += stride) d += `${i === 0 ? 'M' : 'L'}${sx(xs[i]).toFixed(1)} ${sy(ys[i]).toFixed(1)}`
  return d
}

/** Median of a list. Returns 0 when empty. */
export function median(v: number[]): number {
  if (!v.length) return 0
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

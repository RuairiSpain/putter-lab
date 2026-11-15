import type { Stroke } from '../contract/types'

export const mean = (v: number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0)

export function sd(v: number[]): number {
  if (v.length < 2) return 0
  const m = mean(v)
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1))
}

export interface MetricStat {
  n: number
  mean: number
  sd: number
}

/** Mean and sample SD of one metric over valid strokes. */
export function metricStat(strokes: Stroke[], key: string, from: 'metrics' | 'derived' = 'metrics'): MetricStat {
  const v = strokes.filter((s) => s.valid && key in s[from]).map((s) => s[from][key])
  return { n: v.length, mean: mean(v), sd: sd(v) }
}

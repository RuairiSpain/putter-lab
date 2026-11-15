import { useId } from 'react'
import { extent, linePath, niceTicks } from '../lib/series'
import './plots.css'

export interface PlotLine {
  t: number[]
  y: number[]
  tone?: 'main' | 'ghost' | 'accent'
}
export interface PlotBand {
  fromMs: number
  toMs: number
  tone: 'back' | 'forward' | 'after'
  label?: string
}
export interface PlotMark {
  tMs: number
  label?: string
}
export interface PlotPoint {
  tMs: number
  y: number
  label?: string
}

export interface TimeSeriesPlotProps {
  title: string
  unit: string
  lines: PlotLine[]
  xRangeMs: [number, number]
  /** Only samples inside this window set the y range. Lines are clipped to the plot. */
  yWindowMs?: [number, number]
  bands?: PlotBand[]
  marks?: PlotMark[]
  points?: PlotPoint[]
  height?: number
  showXAxis?: boolean
  zeroLine?: boolean
  /** Set the y range from the 2nd to 98th percentile so brief spikes do not flatten the rest. Spikes run off the plot. */
  robust?: boolean
}

function percentiles(v: number[], a: number, b: number): [number, number] {
  const s = [...v].sort((x, y) => x - y)
  return [s[Math.floor(a * (s.length - 1))], s[Math.ceil(b * (s.length - 1))]]
}

const W = 400
const M = { l: 48, r: 8, t: 6, b: 4 }

/** Generic time plot. Time is in ms relative to impact. Used by the strips and the face curve. */
export function TimeSeriesPlot({ title, unit, lines, xRangeMs, yWindowMs, bands = [], marks = [], points = [], height = 88, showXAxis = false, zeroLine = false, robust = false }: TimeSeriesPlotProps) {
  const clipId = useId()
  const H = height + (showXAxis ? 16 : 0)
  const [x0, x1] = xRangeMs
  const win = yWindowMs ?? xRangeMs
  const ys = lines.flatMap((l) => l.y.filter((_, i) => l.t[i] >= win[0] && l.t[i] <= win[1]))
  let [lo, hi] = ys.length ? (robust ? percentiles(ys, 0.02, 0.98) : extent(ys)) : [0, 1]
  if (zeroLine) { lo = Math.min(lo, 0); hi = Math.max(hi, 0) }
  if (hi - lo < 1e-9) { lo -= 1; hi += 1 }
  const pad = (hi - lo) * 0.08
  lo -= pad; hi += pad
  const ph = height - M.t - M.b
  const sx = (t: number) => M.l + ((t - x0) / (x1 - x0)) * (W - M.l - M.r)
  const sy = (v: number) => M.t + (1 - (v - lo) / (hi - lo)) * ph
  const yTicks = niceTicks(lo, hi, 3)
  const xTicks = showXAxis ? niceTicks(x0, x1, 6) : []
  const order = ['ghost', 'main', 'accent']
  const sorted = [...lines].sort((a, b) => order.indexOf(a.tone ?? 'main') - order.indexOf(b.tone ?? 'main'))
  return (
    <svg className="pl-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} in ${unit}`}>
      <title>{title}</title>
      <defs><clipPath id={clipId}><rect x={M.l} y={M.t} width={W - M.l - M.r} height={ph} /></clipPath></defs>
      {bands.map((b, i) => (
        <rect key={i} className={`pl-band pl-band-${b.tone}`} x={sx(b.fromMs)} width={Math.max(0, sx(b.toMs) - sx(b.fromMs))} y={M.t} height={ph} />
      ))}
      {yTicks.map((v) => (
        <g key={v}>
          <line className="pl-grid" x1={M.l} x2={W - M.r} y1={sy(v)} y2={sy(v)} />
          <text className="pl-axis-text" x={M.l - 4} y={sy(v) + 3} textAnchor="end">{Number(v.toPrecision(3))}</text>
        </g>
      ))}
      {zeroLine && <line className="pl-zero" x1={M.l} x2={W - M.r} y1={sy(0)} y2={sy(0)} />}
      {marks.map((m, i) => (
        <g key={i}>
          <line className="pl-mark" x1={sx(m.tMs)} x2={sx(m.tMs)} y1={M.t} y2={M.t + ph} />
          {m.label && <text className="pl-mark-text" x={sx(m.tMs) + 3} y={M.t + 9}>{m.label}</text>}
        </g>
      ))}
      <g clipPath={`url(#${clipId})`}>
        {sorted.map((l, i) => (
          <path key={i} className={`pl-line pl-line-${l.tone ?? 'main'}`} d={linePath(l.t, l.y, sx, sy)} />
        ))}
      </g>
      {points.map((p, i) => (
        <g key={i}>
          <circle className="pl-point" cx={sx(p.tMs)} cy={sy(p.y)} r={3.5} />
          {p.label && <text className="pl-point-text" x={sx(p.tMs)} y={sy(p.y) - 7} textAnchor="middle">{p.label}</text>}
        </g>
      ))}
      <text className="pl-axis-title" x={4} y={M.t + 9}>{unit}</text>
      {xTicks.map((t) => (
        <text key={t} className="pl-axis-text" x={sx(t)} y={H - 3} textAnchor="middle">{t}</text>
      ))}
    </svg>
  )
}

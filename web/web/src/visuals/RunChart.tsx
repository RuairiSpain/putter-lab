import { useMemo } from 'react'
import { driftLine } from '../lib/drift'
import { niceTicks } from '../lib/series'
import { mean, sd } from '../lib/stats'
import './plots.css'

export interface RunPoint { id: string; value: number }

export interface RunChartProps {
  /** Valid strokes in the order they were hit. */
  points: RunPoint[]
  label: string
  unit: string
  /** Optional reference band, such as the tempo range. */
  reference?: [number, number]
  /** Positive means left, so drift is worded left and right. */
  side?: boolean
  selectedId?: string
  onSelect?: (id: string) => void
  digits?: number
}

const W = 320, H = 190, ML = 40, MR = 10, MT = 10, MB = 26

/** One metric, stroke by stroke. The band is the player's own spread (one SD each side of the mean). */
export function RunChart({ points, label, unit, reference, side = false, selectedId, onSelect, digits = 1 }: RunChartProps) {
  const g = useMemo(() => {
    const v = points.map((p) => p.value)
    const m = v.length ? mean(v) : 0
    const s = v.length > 1 ? sd(v) : 0
    const lo0 = Math.min(...(v.length ? v : [0]), m - s, reference?.[0] ?? Infinity)
    const hi0 = Math.max(...(v.length ? v : [0]), m + s, reference?.[1] ?? -Infinity)
    const pad = (hi0 - lo0) * 0.1 || 1
    const ticks = niceTicks(lo0 - pad, hi0 + pad, 5)
    const lo = Math.min(lo0 - pad, ticks[0]), hi = Math.max(hi0 + pad, ticks[ticks.length - 1])
    return { v, m, s, lo, hi, ticks }
  }, [points, reference])
  const n = points.length
  const x = (i: number) => ML + (n <= 1 ? (W - ML - MR) / 2 : (i / (n - 1)) * (W - ML - MR))
  const y = (val: number) => MT + (1 - (val - g.lo) / (g.hi - g.lo)) * (H - MT - MB)
  if (!n) return <div className="pl-empty">No strokes yet</div>
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join('')
  return (
    <figure className="pl-run" aria-label={`${label} by stroke, mean ${g.m.toFixed(digits)}${unit}`}>
      <svg viewBox={`0 0 ${W} ${H}`} className="pl-plot" role="img">
        <title>{label} by stroke</title>
        {g.ticks.map((t) => (
          <g key={t}><line x1={ML} x2={W - MR} y1={y(t)} y2={y(t)} className="pl-grid" /><text x={ML - 5} y={y(t) + 3} textAnchor="end" className="pl-axis-text">{+t.toFixed(2)}</text></g>
        ))}
        {reference && <rect x={ML} width={W - ML - MR} y={y(reference[1])} height={Math.max(1, y(reference[0]) - y(reference[1]))} className="pl-run-ref" />}
        <rect x={ML} width={W - ML - MR} y={y(g.m + g.s)} height={Math.max(1, y(g.m - g.s) - y(g.m + g.s))} className="pl-run-band" />
        <line x1={ML} x2={W - MR} y1={y(g.m)} y2={y(g.m)} className="pl-run-mean" />
        {g.lo < 0 && g.hi > 0 && <line x1={ML} x2={W - MR} y1={y(0)} y2={y(0)} className="pl-zero" />}
        <path d={path} className="pl-line pl-line-accent" />
        {points.map((p, i) => {
          const sel = p.id === selectedId
          return (
            <g key={p.id} transform={`translate(${x(i)} ${y(p.value)})`} role="button" tabIndex={0} aria-label={`Stroke ${i + 1}, ${p.value.toFixed(digits)}${unit}`}
               className={`pl-run-pt${sel ? ' pl-run-sel' : ''}`} onClick={() => onSelect?.(p.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect?.(p.id)}>
              <circle r={12} className="pl-hit" /><circle r={sel ? 5.5 : 3.5} />
            </g>
          )
        })}
        {points.map((_, i) => (n <= 12 || i % Math.ceil(n / 12) === 0) && <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className="pl-axis-text">{i + 1}</text>)}
      </svg>
      <figcaption className="pl-caption">{driftLine(g.v, unit, side)}</figcaption>
      <div className="pl-legend"><span><span className="pl-swatch pl-sw-now" />Your spread (one SD)</span>{reference && <span><span className="pl-swatch pl-sw-band" />Reference range</span>}<span>Dashed: mean</span></div>
    </figure>
  )
}

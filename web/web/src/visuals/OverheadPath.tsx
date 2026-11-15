import { useMemo } from 'react'
import type { PhaseTimes } from '../contract/types'
import { extent, indexAt } from '../lib/series'
import './plots.css'

export interface PathSeries {
  t_ms: number[]
  x_mm: number[]
  y_mm: number[]
  speed_m_s: number[]
}

export interface OverheadPathProps {
  series: PathSeries
  phases: PhaseTimes
  faceYawImpactDeg: number
  others?: PathSeries[]
  ballDiameterMm?: number
  /** Sideways magnification. Leave unset to choose one that keeps the picture about 1 to 3 wide. Strokes are long and thin, so 1 hides the arc. */
  exaggeration?: number
}

const rad = (d: number) => (d * Math.PI) / 180

/** Top-down view along the target line. Colour is speed. Red line is the face, green is the path, both magnified sideways. */
export function OverheadPath({ series, phases, faceYawImpactDeg, others = [], ballDiameterMm = 42.67, exaggeration: exagProp }: OverheadPathProps) {
  const g = useMemo(() => {
    const i0 = indexAt(series.t_ms, phases.start_ms)
    const ii = indexAt(series.t_ms, 0)
    const ie = indexAt(series.t_ms, phases.end_ms)
    const [xa, xb] = extent(series.x_mm.slice(i0, ie + 1))
    // The scale follows the selected stroke. Other strokes that swing wider run off the edge of the view.
    const yAbs = Math.max(...series.y_mm.slice(i0, ie + 1).map(Math.abs), 1)
    const span = Math.max(xb - Math.min(xa, 0), 50)
    const exaggeration = exagProp ?? Math.round(Math.min(25, Math.max(1, (0.2 * span) / yAbs)))
    const half = Math.max(yAbs * exaggeration, 18) + 12
    const j = Math.max(i0, ii - 3)
    const pathDeg = (Math.atan2(series.y_mm[ii] - series.y_mm[j], series.x_mm[ii] - series.x_mm[j]) * 180) / Math.PI
    const vmax = Math.max(...series.speed_m_s.slice(i0, ii + 1), 1e-6)
    return { i0, ii, ie, xa, xb, half, pathDeg, vmax, exaggeration }
  }, [series, phases, exagProp])
  const exaggeration = g.exaggeration

  const vx0 = Math.min(g.xa, 0) - 20
  const vx1 = Math.max(g.xb, ballDiameterMm) + 20
  const unit = (vx1 - vx0) / 42
  const sy = (y: number) => -y * exaggeration
  const dir = (deg: number) => { const a = Math.atan(Math.tan(rad(deg)) * exaggeration); return [Math.cos(a), -Math.sin(a)] }
  const xi = series.x_mm[g.ii]
  const yi = sy(series.y_mm[g.ii])
  const [fx, fy] = dir(faceYawImpactDeg)
  const [px, py] = dir(g.pathDeg)
  const L = Math.min(60, (vx1 - vx0) * 0.25)
  const pts = (s: PathSeries, a: number, b: number) => { let d = ''; for (let i = a; i <= b; i++) d += `${i === a ? 'M' : 'L'}${s.x_mm[i].toFixed(1)} ${sy(s.y_mm[i]).toFixed(1)}`; return d }
  const segs: { d: string; pct: number }[] = []
  for (let i = g.i0; i < g.ii; i += 3) {
    const k = Math.min(i + 3, g.ii)
    segs.push({ d: `M${series.x_mm[i].toFixed(1)} ${sy(series.y_mm[i]).toFixed(1)}L${series.x_mm[k].toFixed(1)} ${sy(series.y_mm[k]).toFixed(1)}`, pct: Math.round((100 * series.speed_m_s[k]) / g.vmax) })
  }
  return (
    <figure aria-label={`Overhead stroke path, sideways scale ${exaggeration} times`}>
      <svg className="pl-overhead" viewBox={`${vx0} ${-g.half} ${vx1 - vx0} ${2 * g.half}`} role="img">
        <title>Overhead stroke path</title>
        <line className="pl-oh-target" vectorEffect="non-scaling-stroke" x1={vx0} x2={vx1} y1={0} y2={0} />
        {others.map((o, i) => <path key={i} className="pl-oh-ghost" vectorEffect="non-scaling-stroke" d={pts(o, indexAt(o.t_ms, phases.start_ms), indexAt(o.t_ms, 0))} />)}
        <path className="pl-oh-after" vectorEffect="non-scaling-stroke" d={pts(series, g.ii, g.ie)} />
        {segs.map((s, i) => <path key={i} className="pl-oh-seg" vectorEffect="non-scaling-stroke" d={s.d} style={{ stroke: `color-mix(in srgb, var(--pl-accent) ${s.pct}%, var(--pl-line))` }} />)}
        <circle className="pl-oh-ball" vectorEffect="non-scaling-stroke" cx={ballDiameterMm / 2} cy={0} r={ballDiameterMm / 2} />
        <line className="pl-oh-pathdir" vectorEffect="non-scaling-stroke" x1={xi} y1={yi} x2={xi + px * L} y2={yi + py * L} />
        <line className="pl-oh-face" vectorEffect="non-scaling-stroke" x1={xi} y1={yi} x2={xi + fx * L} y2={yi + fy * L} />
        <text className="pl-oh-text" style={{ fontSize: unit * 1.6 }} x={vx0 + unit} y={-g.half + unit * 2.2}>Back</text>
        <text className="pl-oh-text" style={{ fontSize: unit * 1.6 }} x={vx1 - unit} y={-g.half + unit * 2.2} textAnchor="end">Target</text>
      </svg>
      <figcaption className="pl-sub">Sideways scale ×{exaggeration}. Path darker where faster. Red line: face at impact. Green line: path at impact.</figcaption>
    </figure>
  )
}

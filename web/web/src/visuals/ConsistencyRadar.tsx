import { polar } from '../lib/polar'
import './plots.css'

export interface RadarAxis {
  key: string
  label: string
  /** 0 to 100, or null when there are too few strokes. */
  score: number | null
}

export interface ConsistencyRadarProps {
  axes: RadarAxis[]
  /** Optional earlier session drawn behind. */
  previous?: RadarAxis[]
  previousLabel?: string
  /** Legend text for the main shape. */
  nowLabel?: string
  onTarget?: number
}

const C = 130, R = 84

/** Hexagon with one spoke per skill. Further out is more consistent. The dashed ring is the on-target score. */
export function ConsistencyRadar({ axes, previous, previousLabel = 'Last session', nowLabel = 'This session', onTarget = 80 }: ConsistencyRadarProps) {
  const n = axes.length
  const ang = (i: number) => (360 * i) / n
  const pt = (i: number, score: number) => polar(C, C, (R * score) / 100, ang(i))
  const complete = (a: RadarAxis[]) => a.length === n && a.every((v) => v.score != null)
  const poly = (a: RadarAxis[]) => a.map((v, i) => pt(i, v.score ?? 0)).map((p) => `${p.x},${p.y}`).join(' ')
  const ring = (s: number) => axes.map((_, i) => pt(i, s)).map((p) => `${p.x},${p.y}`).join(' ')
  const scored = axes.filter((a) => a.score != null).length
  return (
    <figure className="pl-radar" aria-label={axes.map((a) => `${a.label} ${a.score == null ? 'not scored' : Math.round(a.score)}`).join(', ')}>
      <svg viewBox="0 0 260 260" className="pl-plot" role="img">
        <title>Radar of skill scores</title>
        {[40, 100].map((s) => <polygon key={s} points={ring(s)} className="pl-rd-ring" />)}
        <polygon points={ring(onTarget)} className="pl-rd-target" />
        {axes.map((_, i) => { const p = pt(i, 100); return <line key={i} x1={C} y1={C} x2={p.x} y2={p.y} className="pl-rd-spoke" /> })}
        {previous && complete(previous) && <polygon points={poly(previous)} className="pl-rd-prev" />}
        {complete(axes) && <polygon points={poly(axes)} className="pl-rd-now" />}
        {axes.map((a, i) => a.score != null && <circle key={a.key} cx={pt(i, a.score).x} cy={pt(i, a.score).y} r={3.5} className="pl-rd-dot" />)}
        {axes.map((a, i) => {
          const p = polar(C, C, R + 22, ang(i))
          return (
            <text key={a.key} x={p.x} y={p.y} textAnchor="middle" className="pl-axis-text">
              <tspan x={p.x} dy="-0.2em">{a.label}</tspan>
              <tspan x={p.x} dy="1.2em" className="pl-point-text">{a.score == null ? '–' : Math.round(a.score)}</tspan>
            </text>
          )
        })}
      </svg>
      <figcaption className="pl-caption">
        {scored === n ? 'Dashed ring is on target (80).' : 'Too few strokes to draw the shape yet.'}
      </figcaption>
      {previous && complete(previous) && <div className="pl-legend"><span><span className="pl-swatch pl-sw-prev" />{previousLabel}</span><span><span className="pl-swatch pl-sw-now" />{nowLabel}</span></div>}
    </figure>
  )
}

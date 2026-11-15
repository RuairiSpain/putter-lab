import { useMemo } from 'react'
import type { PhaseTimes } from '../contract/types'
import { heightScale, liftLine } from '../lib/vertical'
import { tv } from '../settings/tuning'
import { extent, indexAt } from '../lib/series'
import './plots.css'

export interface SideSeries { t_ms: number[]; x_mm: number[]; z_mm: number[] }

export interface VerticalPathProps {
  series: SideSeries
  phases: PhaseTimes
  liftTopMm: number
  others?: SideSeries[]
  ballDiameterMm?: number
}

/** Side view along the target line, target on the right. Height is magnified and estimated, so read the shape and not the last millimetre. */
export function VerticalPath({ series, phases, liftTopMm, others = [], ballDiameterMm = 42.67 }: VerticalPathProps) {
  const g = useMemo(() => {
    const i0 = indexAt(series.t_ms, phases.start_ms), it = indexAt(series.t_ms, phases.top_ms)
    const ii = indexAt(series.t_ms, 0), ie = indexAt(series.t_ms, phases.end_ms)
    const [xa, xb] = extent(series.x_mm.slice(i0, ie + 1))
    const zAbs = Math.max(...series.z_mm.slice(i0, ie + 1).map(Math.abs), 1)
    const span = Math.max(xb - Math.min(xa, 0), 50)
    const k = heightScale(zAbs, span)
    const zs = series.z_mm.slice(i0, ie + 1).map((z) => z * k)
    const r = ballDiameterMm / 2
    const top = Math.max(...zs, r * k, 10) + 8
    const bottom = Math.min(...zs, -r * k) - 8
    return { i0, it, ii, ie, xa, xb, k, top, bottom, r }
  }, [series, phases, ballDiameterMm])
  const vx0 = Math.min(g.xa, 0) - 20, vx1 = Math.max(g.xb, ballDiameterMm) + 20
  const sz = (z: number) => -z * g.k
  const line = (s: SideSeries, a: number, b: number) => { let d = ''; for (let i = a; i <= b; i++) d += `${i === a ? 'M' : 'L'}${s.x_mm[i].toFixed(1)} ${sz(s.z_mm[i]).toFixed(1)}`; return d }
  const unit = (vx1 - vx0) / 42
  return (
    <figure aria-label={`Side view of the stroke, height magnified ${g.k} times`}>
      <svg className="pl-overhead" viewBox={`${vx0} ${-g.top} ${vx1 - vx0} ${g.top - g.bottom}`} role="img">
        <title>Side view of the stroke</title>
        <line className="pl-oh-target" vectorEffect="non-scaling-stroke" x1={vx0} x2={vx1} y1={0} y2={0} />
        <line className="pl-vp-ground" vectorEffect="non-scaling-stroke" x1={vx0} x2={vx1} y1={g.r * g.k} y2={g.r * g.k} />
        {others.map((o, i) => <path key={i} className="pl-oh-ghost" vectorEffect="non-scaling-stroke" d={line(o, indexAt(o.t_ms, phases.start_ms), indexAt(o.t_ms, 0))} />)}
        <path className="pl-oh-after" vectorEffect="non-scaling-stroke" d={line(series, g.ii, g.ie)} />
        <path className="pl-vp-back" vectorEffect="non-scaling-stroke" d={line(series, g.i0, g.it)} />
        <path className="pl-vp-fwd" vectorEffect="non-scaling-stroke" d={line(series, g.it, g.ii)} />
        <circle className="pl-oh-ball" vectorEffect="non-scaling-stroke" cx={ballDiameterMm / 2} cy={0} r={unit * 1.6} />
        <circle className="pl-vp-top" vectorEffect="non-scaling-stroke" cx={series.x_mm[g.it]} cy={sz(series.z_mm[g.it])} r={unit * 1.2} />
        <text className="pl-oh-text" style={{ fontSize: unit * 1.6 }} x={vx0 + unit} y={-g.top + unit * 2.2}>Back</text>
        <text className="pl-oh-text" style={{ fontSize: unit * 1.6 }} x={vx1 - unit} y={-g.top + unit * 2.2} textAnchor="end">Target</text>
      </svg>
      <figcaption className="pl-sub">{liftLine(liftTopMm)} Height ×{g.k}, estimated from the accelerometer to about ±{tv('heightErrorMm')} mm. Dashed line: set-up height at the ball centre. Solid line: ground.</figcaption>
    </figure>
  )
}

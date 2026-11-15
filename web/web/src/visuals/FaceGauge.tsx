import { arcPath, clamp, polar } from '../lib/polar'
import { faceLine } from '../lib/translate'
import './visuals.css'

export interface FaceGaugeProps {
  /** Face angle at impact in degrees. Positive is left. Null while waiting for a stroke. */
  valueDeg: number | null
  meanDeg?: number
  history?: number[]
  /** Half width of the green zone in degrees. */
  zoneDeg: number
  /** Full scale in degrees either side. */
  rangeDeg?: number
}

const SWEEP = 75 // dial sweep either side of vertical, degrees

/** Half dial. Needle is the latest stroke, tick is the session mean, faint ticks are earlier strokes. */
export function FaceGauge({ valueDeg, meanDeg, history = [], zoneDeg, rangeDeg = 3 }: FaceGaugeProps) {
  const cx = 100, cy = 100, r = 80
  const ang = (v: number) => (clamp(v, -rangeDeg, rangeDeg) / rangeDeg) * SWEEP
  const z = ang(zoneDeg)
  return (
    <figure className="pl-gauge" aria-label={valueDeg == null ? 'Face gauge, no stroke yet' : faceLine(valueDeg)}>
      <svg viewBox="0 0 200 118" role="img">
        <title>Face angle at impact</title>
        <path d={arcPath(cx, cy, r, -SWEEP, SWEEP)} className="pl-gauge-track" />
        <path d={arcPath(cx, cy, r, -z, z)} className="pl-gauge-zone" />
        {history.map((h, i) => {
          const a = polar(cx, cy, r - 4, ang(h)), b = polar(cx, cy, r + 4, ang(h))
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="pl-gauge-hist" />
        })}
        {meanDeg != null && (() => {
          const a = polar(cx, cy, r - 12, ang(meanDeg)), b = polar(cx, cy, r + 8, ang(meanDeg))
          return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="pl-gauge-mean" />
        })()}
        {valueDeg != null && (() => {
          const tip = polar(cx, cy, r - 6, ang(valueDeg))
          return (
            <g>
              <line x1={cx} y1={cy} x2={tip.x} y2={tip.y} className="pl-gauge-needle" />
              <circle cx={cx} cy={cy} r={5} className="pl-gauge-hub" />
            </g>
          )
        })()}
        <text x={cx - r} y={cy + 14} className="pl-tick" textAnchor="middle">Left</text>
        <text x={cx + r} y={cy + 14} className="pl-tick" textAnchor="middle">Right</text>
      </svg>
      <figcaption className="pl-caption">{valueDeg == null ? 'Waiting for a stroke' : faceLine(valueDeg)}</figcaption>
    </figure>
  )
}

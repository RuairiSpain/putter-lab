import { useMemo } from 'react'
import { classifyMiss, type Status } from '../lib/status'
import { swarm } from '../lib/swarm'
import './visuals.css'

export interface CupPoint {
  id: string
  /** Lateral miss at the cup in mm. Positive is left of the line. */
  missMm: number
  valid: boolean
}

export interface CupViewProps {
  points: CupPoint[]
  selectedId?: string
  cupDiameterMm: number
  ballDiameterMm: number
  /** Half width of the view in mm. */
  rangeMm?: number
  onSelect?: (id: string) => void
}

const MARK = 7 // marker radius in view units (mm). Markers are not to scale.

/** Top-down cup at true scale with where each start line would arrive. Direction only. */
export function CupView({ points, selectedId, cupDiameterMm, ballDiameterMm, rangeMm = 120, onSelect }: CupViewProps) {
  const cupR = cupDiameterMm / 2
  const windowR = cupR - ballDiameterMm / 2
  const placed = useMemo(
    () => swarm(points.map((p) => ({ id: p.id, x: -p.missMm })), MARK * 2.2),
    [points],
  )
  const byId = new Map(placed.map((p) => [p.id, p]))
  const status = (p: CupPoint): Status => classifyMiss(p.missMm, windowR, p.valid)
  const drops = points.filter((p) => status(p) === 'good').length
  const h = rangeMm * 0.9

  return (
    <figure className="pl-cup" aria-label={`Cup view. ${drops} of ${points.length} start lines would drop.`}>
      <svg viewBox={`${-rangeMm} ${-h / 2} ${rangeMm * 2} ${h}`} role="img">
        <title>Cup view, direction only</title>
        <line x1={-rangeMm} x2={rangeMm} y1={0} y2={0} className="pl-axis" />
        <circle r={cupR} className="pl-cup-hole" />
        <circle r={windowR} className="pl-cup-window" />
        <text x={-rangeMm + 4} y={-h / 2 + 12} className="pl-tick" textAnchor="start">Left</text>
        <text x={rangeMm - 4} y={-h / 2 + 12} className="pl-tick" textAnchor="end">Right</text>
        {points.map((p) => {
          const pos = byId.get(p.id)!
          const st = status(p)
          const sel = p.id === selectedId
          const x = Math.max(-rangeMm + MARK, Math.min(rangeMm - MARK, pos.x))
          return (
            <g key={p.id} transform={`translate(${x} ${pos.y})`} className={`pl-dot pl-dot-${st}${sel ? ' is-selected' : ''}`}
               onClick={() => onSelect?.(p.id)} role="button" aria-label={`Stroke ${p.id}, ${Math.round(Math.abs(p.missMm))} mm ${p.missMm >= 0 ? 'left' : 'right'}`}>
              <circle r={sel ? MARK * 1.5 : MARK} />
              {st === 'invalid' && <line x1={-MARK} x2={MARK} y1={-MARK} y2={MARK} />}
            </g>
          )
        })}
      </svg>
      <figcaption className="pl-sub">Cup at true scale. Dashed ring: where the ball centre still drops. Markers are not to scale.</figcaption>
    </figure>
  )
}

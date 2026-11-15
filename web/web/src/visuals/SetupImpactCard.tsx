import type { Status } from '../lib/status'
import { clamp } from '../lib/polar'
import './plots.css'

export interface DeltaRowData {
  key: string
  title: string
  /** Label at the left end and right end of the scale. */
  leftLabel: string
  rightLabel: string
  /** Which end positive values move toward. */
  positive: 'left' | 'right'
  /** Value at the top of the backswing, relative to set-up. */
  top?: number
  /** Value at impact, relative to set-up. */
  impact: number
  /** Scale half-width in degrees. */
  range: number
  /** Half-width of the acceptable zone around set-up, if there is one. */
  zone?: number
  tone: Status | 'neutral'
  line: string
}

export interface SetupImpactCardProps {
  rows: DeltaRowData[]
}

const W = 300
const C = W / 2
const HALF = 120

function DeltaScale({ row }: { row: DeltaRowData }) {
  const sign = row.positive === 'right' ? 1 : -1
  const x = (v: number) => C + sign * (clamp(v, -row.range, row.range) / row.range) * HALF
  const imp = x(row.impact)
  return (
    <svg viewBox={`0 0 ${W} 46`} role="img" aria-label={`${row.title}. ${row.line}`}>
      <line className="pl-delta-track" x1={C - HALF} x2={C + HALF} y1={18} y2={18} />
      {row.zone != null && <line className="pl-delta-zone" x1={x(-row.zone)} x2={x(row.zone)} y1={18} y2={18} />}
      <line className={`pl-delta-link pl-t-${row.tone}`} x1={C} x2={imp} y1={18} y2={18} />
      {row.top != null && <circle className="pl-delta-top" cx={x(row.top)} cy={18} r={4} />}
      <circle className="pl-delta-setup" cx={C} cy={18} r={7} />
      <circle className={`pl-delta-imp pl-t-${row.tone}`} cx={imp} cy={18} r={8} />
      <text className="pl-delta-end" x={C - HALF} y={42} textAnchor="start">{row.leftLabel}</text>
      <text className="pl-delta-end" x={C} y={42} textAnchor="middle">Set-up</text>
      <text className="pl-delta-end" x={C + HALF} y={42} textAnchor="end">{row.rightLabel}</text>
    </svg>
  )
}

/** Set-up against impact on three axes. Hollow ring is set-up, small dot is the top of the backswing, large dot is impact. */
export function SetupImpactCard({ rows }: SetupImpactCardProps) {
  if (!rows.length) return <div className="pl-empty">No stroke yet</div>
  return (
    <div className="pl-delta">
      {rows.map((r) => (
        <div className="pl-delta-row" key={r.key}>
          <h4>{r.title}</h4>
          <DeltaScale row={r} />
          <p className={`pl-sub ${r.tone === 'good' ? 'pl-good' : r.tone === 'near' ? 'pl-near' : r.tone === 'miss' ? 'pl-miss' : ''}`}>
            {r.tone === 'good' ? '✓ ' : r.tone === 'near' ? '~ ' : r.tone === 'miss' ? '✗ ' : ''}{r.line}
          </p>
        </div>
      ))}
    </div>
  )
}

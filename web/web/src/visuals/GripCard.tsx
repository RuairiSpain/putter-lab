import { clamp } from '../lib/polar'
import { PUSH_ABOVE, WRIST_BELOW, gapLine, gapTone, handsLine, slowLine, slowTone, steadyLine, styleOf, type Tone } from '../lib/grip'
import './plots.css'

export interface GripCardProps {
  /** Handle travel divided by head travel, forward stroke. */
  ratio: number
  /** Ratios of the other valid strokes, shown as small ticks. */
  others: number[]
  swingDeg: number
  lossPct: number
  gapDeg: number
}

const W = 300, ML = 14, MR = 14
const LO = -0.2, HI = 1.2
const x = (v: number) => ML + ((clamp(v, LO, HI) - LO) / (HI - LO)) * (W - ML - MR)
const mark: Record<Tone, string> = { good: '✓', near: '~', miss: '✗' }

/** Where the stroke is driven from. The marker is this stroke, ticks are the others. Zone edges are design choices. */
export function GripCard({ ratio, others, swingDeg, lossPct, gapDeg }: GripCardProps) {
  const style = styleOf(ratio)
  const rows: { key: string; tone: Tone; text: string }[] = [
    { key: 'slow', tone: slowTone(lossPct), text: slowLine(lossPct) },
    { key: 'gap', tone: gapTone(gapDeg), text: gapLine(gapDeg) },
  ]
  return (
    <div className="pl-grip">
      <svg viewBox={`0 0 ${W} 74`} role="img" aria-label={handsLine(ratio, swingDeg)}>
        <rect className="pl-gr-zone pl-gr-wrist" x={x(LO)} y={20} width={x(WRIST_BELOW) - x(LO)} height={16} />
        <rect className="pl-gr-zone pl-gr-rock" x={x(WRIST_BELOW)} y={20} width={x(PUSH_ABOVE) - x(WRIST_BELOW)} height={16} />
        <rect className="pl-gr-zone pl-gr-push" x={x(PUSH_ABOVE)} y={20} width={x(HI) - x(PUSH_ABOVE)} height={16} />
        {others.map((o, i) => <line key={i} className="pl-gr-other" x1={x(o)} x2={x(o)} y1={22} y2={34} />)}
        <line className="pl-gr-now" x1={x(ratio)} x2={x(ratio)} y1={14} y2={42} />
        <circle className="pl-gr-dot" cx={x(ratio)} cy={28} r={6} />
        <text className="pl-delta-end" x={(x(LO) + x(WRIST_BELOW)) / 2} y={54} textAnchor="middle">Wrist</text>
        <text className="pl-delta-end" x={(x(WRIST_BELOW) + x(PUSH_ABOVE)) / 2} y={54} textAnchor="middle">Shoulder rock</text>
        <text className="pl-delta-end" x={(x(PUSH_ABOVE) + x(HI)) / 2} y={54} textAnchor="middle">Arms push</text>
        <text className="pl-delta-end" x={x(0)} y={68} textAnchor="middle">0</text>
        <text className="pl-delta-end" x={x(1)} y={68} textAnchor="middle">1</text>
        <text className="pl-axis-title" x={W / 2} y={10} textAnchor="middle">Hands travel ÷ head travel</text>
      </svg>
      <p className="pl-grip-main">{handsLine(ratio, swingDeg)}</p>
      <ul className="pl-grip-rows">
        {rows.map((r) => <li key={r.key} className={`pl-t-${r.tone}`}><span aria-hidden="true">{mark[r.tone]}</span> {r.text}</li>)}
      </ul>
      <p className="pl-caption">{steadyLine([ratio, ...others])} Zone edges are design choices.</p>
      <span hidden data-style={style} />
    </div>
  )
}

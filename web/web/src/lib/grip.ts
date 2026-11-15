import type { Stroke } from '../contract/types'
import { mean, sd } from './stats'
import { defaultOf, tv } from '../settings/tuning'

/** Design choices, not published standards. Ratio is handle travel divided by head travel in the forward stroke. */
export const WRIST_BELOW = defaultOf('wristBelow')
export const PUSH_ABOVE = defaultOf('pushAbove')
export const GAP_WARN_DEG = defaultOf('gripGapWarnDeg')
export const LOSS_WARN_PCT = defaultOf('handleLossWarnPct')
export const LOSS_EASE_PCT = defaultOf('handleEasePct')
export const MIN_FOR_STEADY = defaultOf('gripMinStrokes')

export type StrokeStyle = 'wrist' | 'rock' | 'push'

export const hasGrip = (s: Pick<Stroke, 'metrics'>): boolean => Number.isFinite(s.metrics.handle_head_ratio)

export const styleOf = (ratio: number): StrokeStyle => (ratio < tv('wristBelow') ? 'wrist' : ratio > tv('pushAbove') ? 'push' : 'rock')

export const styleName: Record<StrokeStyle, string> = { wrist: 'Wrist hinge', rock: 'Shoulder rock', push: 'Arms push' }

const pct = (v: number) => `${Math.round(100 * v)}%`

export function handsLine(ratio: number, swingDeg: number): string {
  const rotation = swingDeg < 1 ? 'The shaft barely rotates.' : `The shaft rotates ${swingDeg.toFixed(1)}°.`
  return `Hands travel ${pct(Math.max(0, ratio))} as far as the head. ${styleName[styleOf(ratio)]}. ${rotation}`
}

export type Tone = 'good' | 'near' | 'miss'

export function slowTone(lossPct: number): Tone { return lossPct > tv('handleLossWarnPct') ? 'miss' : lossPct > tv('handleEasePct') ? 'near' : 'good' }

export function slowLine(lossPct: number): string {
  if (lossPct > tv('handleLossWarnPct')) return `Hands slowed ${Math.round(lossPct)}% before impact. Keep them moving`
  if (lossPct > tv('handleEasePct')) return `Hands eased off ${Math.round(lossPct)}% before impact`
  return 'Hands kept speeding up to impact'
}

export const gapTone = (gapDeg: number): Tone => (gapDeg > tv('gripGapWarnDeg') ? 'miss' : 'good')

export const gapLine = (gapDeg: number): string =>
  gapDeg > tv('gripGapWarnDeg') ? `Sensors disagree by ${gapDeg.toFixed(1)}°. Check the grip sensor is tight` : `Head and grip sensors agree to ${gapDeg.toFixed(1)}°`

/** How much the ratio varies from stroke to stroke. Needs five strokes. */
export function steadyLine(ratios: number[]): string {
  if (ratios.length < tv('gripMinStrokes')) return `Needs ${tv('gripMinStrokes')} strokes to judge how steady the stroke style is.`
  const s = sd(ratios)
  const m = mean(ratios)
  const word = s < tv('steadySdGood') ? 'steady' : s < tv('steadySdOk') ? 'mostly steady' : 'varies a lot'
  return `Stroke style is ${word}: ratio ${m.toFixed(2)} ± ${s.toFixed(2)}.`
}

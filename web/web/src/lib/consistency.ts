/**
 * Consistency scoring.
 *
 * Score = 100 * exp(-k * (spread / target)^2), with k chosen so that a spread exactly on target scores 80.
 * Zero spread scores 100. Twice the target scores about 41. The 80 anchor and the shape are design choices.
 *
 * Targets come from the task where there is a principled one:
 *  - face, path: two spreads of start-line error fit inside the cup window, split by the face and path weights.
 *  - tempo: the reference band half-width equals two spreads.
 *  - loft: one spread equals half the band width. A design choice, since dynamic loft spread has no firm reference.
 *  - pace: two spreads of roll distance fit inside the pace tolerance. Roll goes with speed squared.
 *  - hands: needs a grip sensor, so the axis appears only when strokes have it. One spread of 0.05 in the hands to head travel ratio is on target. A design choice.
 *  - smoothness: a design choice (15 percent spread in normalised jerk). It has no published basis.
 */
import type { Setup, Stroke } from '../contract/types'
import { mean, sd } from './stats'
import type { Status } from './status'
import { defaultOf, tv } from '../settings/tuning'

export type Scored = Pick<Stroke, 'valid' | 'metrics' | 'derived'>

/** Defaults. The live values come from the settings, read at call time. */
export const MIN_STROKES = defaultOf('minStrokes')
export const ON_TARGET = defaultOf('onTarget')
export const SMOOTH_CV_TARGET = defaultOf('smoothCv')
export const HANDS_SD_TARGET = defaultOf('handsSd')
const k = () => -Math.log(tv('onTarget') / 100)

export type AxisKey = 'face' | 'path' | 'tempo' | 'pace' | 'loft' | 'smooth' | 'hands'

export interface AxisResult {
  key: AxisKey
  label: string
  n: number
  /** Average of the underlying value. Shows bias, such as a face that averages left. */
  mean: number
  /** Spread in the units below. Sample SD, or SD divided by the mean for pace and smoothness. */
  spread: number
  spreadUnit: '°' | '' | '%'
  target: number
  /** Null until there are enough valid strokes. */
  score: number | null
  /** True when the target has no published or physical basis. */
  designChoice: boolean
}

export interface SessionConsistency {
  n: number
  axes: AxisResult[]
  /** Mean of the axis scores. Null if fewer than three axes can be scored. */
  overall: number | null
}

export function consistencyScore(spread: number, target: number): number {
  if (!(target > 0) || !Number.isFinite(spread)) return 0
  return 100 * Math.exp(-k() * (spread / target) ** 2)
}

export function toneForScore(score: number | null): Status | 'neutral' {
  if (score == null) return 'neutral'
  return score >= tv('onTarget') ? 'good' : score >= tv('closeBelow') ? 'near' : 'miss'
}

export function scoreWord(score: number | null): string {
  if (score == null) return `Needs ${tv('minStrokes')} strokes`
  return score >= tv('onTarget') ? 'On target' : score >= tv('closeBelow') ? 'Close' : 'Loose'
}

interface Def {
  key: AxisKey
  label: string
  pick: (s: Scored) => number
  spreadUnit: AxisResult['spreadUnit']
  relative: boolean
  target: (setup: Setup) => number
  designChoice?: boolean
}

const band = (b: number[]) => (b[1] - b[0]) / tv('tempoSdDivisor')

const HANDS: Def = { key: 'hands', label: 'Hands', pick: (s) => s.metrics.handle_head_ratio, spreadUnit: '', relative: false, target: () => tv('handsSd'), designChoice: true }

const DEFS: Def[] = [
  { key: 'face', label: 'Face', pick: (s) => s.metrics.face_yaw_impact_deg, spreadUnit: '°', relative: false, target: (u) => u.make_tolerance_deg / (2 * u.face_weight) },
  { key: 'path', label: 'Path', pick: (s) => s.metrics.path_angle_impact_deg, spreadUnit: '°', relative: false, target: (u) => u.make_tolerance_deg / (2 * (1 - u.face_weight)) },
  { key: 'tempo', label: 'Tempo', pick: (s) => s.metrics.tempo_ratio, spreadUnit: '', relative: false, target: (u) => band(u.tempo_band) },
  { key: 'pace', label: 'Pace', pick: (s) => s.metrics.impact_speed_m_s, spreadUnit: '%', relative: true, target: (u) => (100 * (u.pace_tolerance_m / 2)) / (2 * u.distance_m) },
  { key: 'loft', label: 'Loft', pick: (s) => s.metrics.dynamic_loft_deg, spreadUnit: '°', relative: false, target: (u) => (u.dynamic_loft_band_deg[1] - u.dynamic_loft_band_deg[0]) * tv('loftSdShare'), designChoice: true },
  { key: 'smooth', label: 'Smoothness', pick: (s) => s.metrics.jerk_norm_forward, spreadUnit: '%', relative: true, target: () => 100 * tv('smoothCv'), designChoice: true },
]

export function sessionConsistency(strokes: Scored[], setup: Setup): SessionConsistency {
  const valid = strokes.filter((s) => s.valid)
  const hasHands = valid.some((s) => Number.isFinite(s.metrics.handle_head_ratio))
  const axes = (hasHands ? [...DEFS, HANDS] : DEFS).map((d): AxisResult => {
    const v = valid.map(d.pick).filter(Number.isFinite)
    const m = mean(v)
    const spread = d.relative ? (m ? (100 * sd(v)) / Math.abs(m) : 0) : sd(v)
    const target = d.target(setup)
    const ok = v.length >= tv('minStrokes')
    return { key: d.key, label: d.label, n: v.length, mean: m, spread, spreadUnit: d.spreadUnit, target, score: ok ? consistencyScore(spread, target) : null, designChoice: !!d.designChoice }
  })
  const scored = axes.map((a) => a.score).filter((s): s is number => s != null)
  return { n: valid.length, axes, overall: scored.length >= 3 ? mean(scored) : null }
}

/** Plain-words mean for the table. Face and path say which side they average to. */
export function formatMean(a: Pick<AxisResult, 'key' | 'mean'>): string {
  const side = (v: number) => (Math.abs(v) < 0.05 ? 'on line' : `${Math.abs(v).toFixed(1)}° ${v > 0 ? 'left' : 'right'}`)
  switch (a.key) {
    case 'face': case 'path': return side(a.mean)
    case 'tempo': return `${a.mean.toFixed(2)} : 1`
    case 'pace': return `${a.mean.toFixed(2)} m/s`
    case 'loft': return `${a.mean.toFixed(1)}°`
    case 'smooth': return a.mean.toFixed(1)
    case 'hands': return `${a.mean.toFixed(2)} of head`
  }
}

export function formatSpread(a: Pick<AxisResult, 'spread' | 'spreadUnit'>, value = a.spread): string {
  return a.spreadUnit === '%' ? `${value.toFixed(0)}%` : a.spreadUnit === '°' ? `${value.toFixed(2)}°` : value.toFixed(2)
}

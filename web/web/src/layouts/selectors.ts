import type { Setup, Stroke } from '../contract/types'
import { valueAt } from '../lib/series'
import { makeWindowMm, strokeMiss, strokeStatus, type Status } from '../lib/status'
import { loftLine, turnLine, twistLine } from '../lib/translate'
import type { CupPoint, DeltaRowData, StripItem } from '../visuals'

export const cupPoints = (strokes: Stroke[]): CupPoint[] =>
  strokes.map((s) => ({ id: s.id, missMm: strokeMiss(s), valid: s.valid }))

export const stripItems = (strokes: Stroke[], setup: Setup): StripItem[] =>
  strokes.map((s, i) => ({ id: s.id, label: String(i + 1), status: strokeStatus(s, setup), missMm: strokeMiss(s) }))

export const windowOf = makeWindowMm

/** Face angle at which the start line just reaches the cup window. */
export const faceZoneDeg = (setup: Setup): number => setup.make_tolerance_deg / setup.face_weight

const zoneTone = (v: number, zone: number, valid: boolean): Status => {
  if (!valid) return 'invalid'
  const a = Math.abs(v)
  return a <= zone ? 'good' : a <= zone * 1.5 ? 'near' : 'miss'
}

/** Set-up against impact on the three face axes. All values are relative to the set-up pose. */
export function setupImpactRows(s: Stroke, setup: Setup): DeltaRowData[] {
  const t = s.series.t_ms
  const top = s.phases.top_ms
  const pick = (k: 'face_yaw_deg' | 'face_pitch_deg' | 'face_roll_deg') => ({ top: valueAt(t, s.series[k], top), impact: valueAt(t, s.series[k], 0) })
  const yaw = pick('face_yaw_deg'), pitch = pick('face_pitch_deg'), roll = pick('face_roll_deg')
  const zone = faceZoneDeg(setup)
  const [lo, hi] = setup.dynamic_loft_band_deg
  const dyn = s.metrics.dynamic_loft_deg
  const loftTone: Status = !s.valid ? 'invalid' : dyn >= lo && dyn <= hi ? 'good' : 'near'
  return [
    { key: 'yaw', title: 'Open or closed', leftLabel: 'Left', rightLabel: 'Right', positive: 'left', ...yaw, range: 3, zone, tone: zoneTone(yaw.impact, zone, s.valid), line: turnLine(yaw.impact) },
    { key: 'loft', title: 'Loft', leftLabel: 'Less loft', rightLabel: 'More loft', positive: 'right', ...pitch, range: 3, tone: loftTone, line: loftLine(pitch.impact, dyn) },
    { key: 'twist', title: 'Twist', leftLabel: 'Left side up', rightLabel: 'Right side up', positive: 'left', ...roll, range: 3, tone: s.valid ? 'neutral' : 'invalid', line: twistLine(roll.impact) },
  ]
}

import type { HistorySession } from '../contract/types'
import { sessionConsistency, type SessionConsistency } from '../lib/consistency'
import type { RadarAxis, ScatterPoint, TrendRow } from '../visuals'

export const scatterPoints = (strokes: Stroke[]): ScatterPoint[] =>
  strokes.filter((s) => s.valid).map((s) => ({ id: s.id, pathDeg: s.metrics.path_angle_impact_deg, faceDeg: s.metrics.face_yaw_impact_deg }))

export const radarAxes = (c: SessionConsistency): RadarAxis[] => c.axes.map((a) => ({ key: a.key, label: a.label, score: a.score }))

/** One row per skill plus overall. Scores per session, oldest first. */
export function trendRows(history: HistorySession[]): TrendRow[] {
  const per = history.map((h) => sessionConsistency(h.strokes, h.setup))
  const keys = per[0]?.axes ?? []
  return [
    { key: 'overall', label: 'Overall', values: per.map((c) => c.overall) },
    ...keys.map((a, i) => ({ key: a.key, label: a.label, values: per.map((c) => c.axes[i].score) })),
  ]
}

export interface RunMetric { key: string; label: string; unit: string; digits: number; side?: boolean }
export const RUN_METRICS: RunMetric[] = [
  { key: 'face_yaw_impact_deg', label: 'Face at impact', unit: '°', digits: 1, side: true },
  { key: 'path_angle_impact_deg', label: 'Path at impact', unit: '°', digits: 1, side: true },
  { key: 'tempo_ratio', label: 'Tempo ratio', unit: '', digits: 2 },
  { key: 'impact_speed_m_s', label: 'Impact speed', unit: ' m/s', digits: 2 },
  { key: 'dynamic_loft_deg', label: 'Dynamic loft', unit: '°', digits: 1 },
  { key: 'forward_length_mm', label: 'Forward length', unit: ' mm', digits: 0 },
  { key: 'lift_top_mm', label: 'Lift at top', unit: ' mm', digits: 0 },
  { key: 'handle_head_ratio', label: 'Hands ÷ head travel', unit: '', digits: 2 },
  { key: 'shaft_swing_deg', label: 'Shaft rotation', unit: '°', digits: 1 },
]

/** Valid strokes in hit order, for one metric. Strokes missing the metric are skipped. */
export const runPoints = (strokes: Stroke[], key: string): { id: string; value: number }[] =>
  strokes.filter((s) => s.valid && Number.isFinite(s.metrics[key])).map((s) => ({ id: s.id, value: s.metrics[key] }))

export const lengthSpeedPoints = (strokes: Stroke[]): { id: string; lengthMm: number; speedMs: number }[] =>
  strokes.filter((s) => s.valid && Number.isFinite(s.metrics.forward_length_mm) && Number.isFinite(s.metrics.impact_speed_m_s))
    .map((s) => ({ id: s.id, lengthMm: s.metrics.forward_length_mm, speedMs: s.metrics.impact_speed_m_s }))

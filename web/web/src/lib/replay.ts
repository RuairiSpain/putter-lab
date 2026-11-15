import type { PhaseTimes } from '../contract/types'
import { indexAt } from './series'

export interface ReplaySeries { t_ms: number[]; x_mm: number[]; y_mm: number[]; speed_m_s: number[]; face_yaw_deg: number[] }
export interface Frame { i: number; x: number; y: number; yawDeg: number; speed: number }

export const frameAt = (s: ReplaySeries, tMs: number): Frame => {
  const i = indexAt(s.t_ms, tMs)
  return { i, x: s.x_mm[i], y: s.y_mm[i], yawDeg: s.face_yaw_deg[i], speed: s.speed_m_s[i] }
}

export type ReplayPhase = 'Address' | 'Backswing' | 'Forward' | 'Impact' | 'Follow-through'

export function phaseAt(p: PhaseTimes, tMs: number, impactWindowMs = 6): ReplayPhase {
  if (tMs < p.start_ms) return 'Address'
  if (tMs < p.top_ms) return 'Backswing'
  if (Math.abs(tMs - p.impact_ms) <= impactWindowMs) return 'Impact'
  return tMs < p.impact_ms ? 'Forward' : 'Follow-through'
}

/** Sideways magnification that makes a long, thin stroke readable. Same rule as the overhead path. */
export function sidewaysScale(yAbsMm: number, spanMm: number): number {
  return Math.round(Math.min(25, Math.max(1, (0.2 * spanMm) / Math.max(yAbsMm, 1))))
}

/** Next playback time. Returns the end time and `done` when it passes the end. */
export function advance(tMs: number, dtMs: number, speed: number, endMs: number): { t: number; done: boolean } {
  const t = tMs + dtMs * speed
  return t >= endMs ? { t: endMs, done: true } : { t, done: false }
}

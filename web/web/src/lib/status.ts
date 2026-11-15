import type { Setup, Stroke } from '../contract/types'

export type Status = 'good' | 'near' | 'miss' | 'invalid'

/** Half-width of the area where the ball centre can still fall into the cup, in mm. */
export function makeWindowMm(setup: Pick<Setup, 'cup_diameter_mm' | 'ball_diameter_mm'>): number {
  return (setup.cup_diameter_mm - setup.ball_diameter_mm) / 2
}

/** Direction-only classification. Pace is shown separately. */
export function classifyMiss(missMm: number, windowMm: number, valid = true): Status {
  if (!valid) return 'invalid'
  const a = Math.abs(missMm)
  if (a <= windowMm) return 'good'
  if (a <= windowMm * 1.5) return 'near'
  return 'miss'
}

export function strokeMiss(s: Stroke): number {
  return s.derived.start_line_miss_mm ?? 0
}

export function strokeStatus(s: Stroke, setup: Setup): Status {
  return classifyMiss(strokeMiss(s), makeWindowMm(setup), s.valid)
}

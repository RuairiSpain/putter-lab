import { describe, expect, it } from 'vitest'
import type { SessionOut } from '../contract/types'
import raw from '../fixtures/raw-captures.json'
import ref from '../fixtures/demo-session.json'
import { analyseToSession, type Capture } from './analyse'
import { defaultConfig } from './config'

const caps = raw.captures as unknown as Capture[]
const expected = ref as unknown as SessionOut
const cfg = defaultConfig({ distanceM: raw.distanceM, stimpFt: raw.stimpFt })
const out = analyseToSession(caps, cfg)

// Absolute tolerances. Python and TypeScript read the same rounded raw samples, so they agree to rounding.
const TOL: Record<string, number> = {
  face_yaw_impact_deg: 0.02, face_yaw_top_deg: 0.02, path_angle_impact_deg: 0.02, face_to_path_deg: 0.03, impact_speed_m_s: 0.005,
  peak_speed_m_s: 0.005, lift_top_mm: 0.5, tempo_ratio: 0.02, backswing_time_ms: 10, forward_time_ms: 10, dynamic_loft_deg: 0.02, jerk_norm_forward: 0.05,
}

// Grip metrics need the second sensor. Captures carry it, so they must match too.
const GRIP_TOL: Record<string, number> = {
  handle_head_ratio: 0.01, handle_speed_impact_m_s: 0.01, handle_speed_loss_pct: 1.5, shaft_swing_deg: 0.1, grip_head_angle_gap_deg: 0.15,
}

describe('LocalEngine analysis matches the Python reference', () => {
  it('produces the same metric names and units', () => {
    expect(Object.keys(out.strokes[0].metrics).sort()).toEqual(Object.keys(expected.strokes[0].metrics).sort())
    expect(out.units).toEqual(expected.units)
  })
  it('has the same setup', () => {
    for (const k of Object.keys(expected.setup) as (keyof typeof expected.setup)[]) expect(out.setup[k]).toEqual(expected.setup[k])
  })
  for (let i = 0; i < expected.strokes.length; i++) {
    it(`stroke ${i + 1}: key metrics, validity, flags and phases`, () => {
      const a = out.strokes[i], b = expected.strokes[i]
      expect(a.valid).toBe(b.valid)
      for (const [k, tol] of Object.entries(TOL)) expect(Math.abs(a.metrics[k] - b.metrics[k]), `${k}: ${a.metrics[k]} vs ${b.metrics[k]}`).toBeLessThanOrEqual(tol)
      expect(a.flags.map((f) => f.code).sort()).toEqual(b.flags.map((f) => f.code).sort())
      for (const [k, tol] of Object.entries(GRIP_TOL)) expect(Math.abs(a.metrics[k] - b.metrics[k]), `${k}: ${a.metrics[k]} vs ${b.metrics[k]}`).toBeLessThanOrEqual(tol)
      expect(a.series.grip_x_mm).toHaveLength(a.series.t_ms.length)
      expect(Math.abs(a.phases.top_ms - b.phases.top_ms)).toBeLessThanOrEqual(10)
      expect(Math.abs(a.phases.start_ms - b.phases.start_ms)).toBeLessThanOrEqual(10)
      expect(Math.abs(a.derived.start_line_miss_mm - b.derived.start_line_miss_mm)).toBeLessThanOrEqual(1)
    })
  }
  it('every metric is finite', () => {
    for (const s of out.strokes) for (const v of Object.values(s.metrics)) expect(Number.isFinite(v)).toBe(true)
  })
})

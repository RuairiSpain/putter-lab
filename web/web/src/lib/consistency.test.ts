import { describe, expect, it } from 'vitest'
import type { Setup } from '../contract/types'
import { consistencyScore, MIN_STROKES, ON_TARGET, scoreWord, sessionConsistency, toneForScore, type Scored } from './consistency'
import { covariance, ellipsePoints, faceShareOfSpread, K95 } from './ellipse'

const setup: Setup = { distance_m: 2, stimp_ft: 10, face_weight: 0.83, make_tolerance_deg: 0.9357, cup_diameter_mm: 108, ball_diameter_mm: 42.67, pace_tolerance_m: 0.5, tempo_band: [1.8, 2.2], dynamic_loft_band_deg: [3, 4] }

const stroke = (o: Partial<Record<string, number>> = {}, valid = true): Scored => ({
  valid,
  metrics: { face_yaw_impact_deg: 0, path_angle_impact_deg: 0, tempo_ratio: 2, impact_speed_m_s: 1.5, dynamic_loft_deg: 3.5, jerk_norm_forward: 8, ...o },
  derived: {},
})

describe('consistencyScore', () => {
  it('is 100 at zero spread, 80 on target, falling after', () => {
    expect(consistencyScore(0, 1)).toBe(100)
    expect(consistencyScore(1, 1)).toBeCloseTo(ON_TARGET, 6)
    expect(consistencyScore(2, 1)).toBeCloseTo(100 * 0.8 ** 4, 6)
    expect(consistencyScore(0.5, 1)).toBeGreaterThan(consistencyScore(0.9, 1))
  })
  it('guards bad input', () => {
    expect(consistencyScore(1, 0)).toBe(0)
    expect(consistencyScore(NaN, 1)).toBe(0)
  })
  it('tones and words', () => {
    expect(toneForScore(85)).toBe('good')
    expect(toneForScore(70)).toBe('near')
    expect(toneForScore(30)).toBe('miss')
    expect(toneForScore(null)).toBe('neutral')
    expect(scoreWord(null)).toBe(`Needs ${MIN_STROKES} strokes`)
    expect(scoreWord(90)).toBe('On target')
  })
})

describe('sessionConsistency', () => {
  it('derives targets from the setup', () => {
    const r = sessionConsistency(Array.from({ length: 6 }, () => stroke()), setup)
    const t = Object.fromEntries(r.axes.map((a) => [a.key, a.target]))
    expect(t.face).toBeCloseTo(0.9357 / (2 * 0.83), 6)
    expect(t.path).toBeCloseTo(0.9357 / (2 * 0.17), 6)
    expect(t.tempo).toBeCloseTo(0.1, 6)
    expect(t.pace).toBeCloseTo(6.25, 6)
    expect(t.loft).toBeCloseTo(0.5, 6)
    expect(t.smooth).toBeCloseTo(15, 6)
    expect(r.axes.find((a) => a.key === 'smooth')!.designChoice).toBe(true)
    expect(r.axes.find((a) => a.key === 'loft')!.designChoice).toBe(true)
    expect(r.axes.find((a) => a.key === 'face')!.designChoice).toBe(false)
  })
  it('identical strokes score 100 everywhere', () => {
    const r = sessionConsistency(Array.from({ length: 6 }, () => stroke()), setup)
    expect(r.axes.every((a) => a.score === 100)).toBe(true)
    expect(r.overall).toBe(100)
  })
  it('needs enough valid strokes and ignores invalid ones', () => {
    const four = sessionConsistency([...Array.from({ length: 4 }, () => stroke()), stroke({ face_yaw_impact_deg: 50 }, false)], setup)
    expect(four.n).toBe(4)
    expect(four.axes.every((a) => a.score === null)).toBe(true)
    expect(four.overall).toBeNull()
    const five = sessionConsistency([...Array.from({ length: 5 }, () => stroke()), stroke({ face_yaw_impact_deg: 50 }, false)], setup)
    expect(five.axes[0].spread).toBe(0)
  })
  it('a wider face spread scores lower and shows its bias', () => {
    const wide = [-1.2, 0.2, 1.1, -0.9, 1.4, 0.1].map((v) => stroke({ face_yaw_impact_deg: v + 0.3 }))
    const r = sessionConsistency(wide, setup)
    const face = r.axes[0]
    expect(face.mean).toBeCloseTo(0.3 + 0.1167, 3)
    expect(face.score!).toBeLessThan(60)
    expect(r.axes[2].score).toBe(100)
  })
  it('pace uses relative spread so speed scale does not matter', () => {
    const a = sessionConsistency([1.4, 1.5, 1.6, 1.5, 1.45, 1.55].map((v) => stroke({ impact_speed_m_s: v })), setup).axes[3]
    const b = sessionConsistency([2.8, 3.0, 3.2, 3.0, 2.9, 3.1].map((v) => stroke({ impact_speed_m_s: v })), setup).axes[3]
    expect(a.spread).toBeCloseTo(b.spread, 6)
  })
})

describe('ellipse', () => {
  it('covariance of a line is fully correlated', () => {
    const c = covariance([1, 2, 3, 4], [2, 4, 6, 8])
    expect(c.sxy).toBeCloseTo(Math.sqrt(c.sxx * c.syy), 9)
    expect(covariance([1], [1])).toEqual({ sxx: 0, syy: 0, sxy: 0 })
  })
  it('circle radius is k times the SD', () => {
    const pts = ellipsePoints(1, 2, { sxx: 4, syy: 4, sxy: 0 })
    pts.forEach(([x, y]) => expect(Math.hypot(x - 1, y - 2)).toBeCloseTo(2 * K95, 6))
  })
  it('a degenerate line gives a flat ellipse without NaN', () => {
    const pts = ellipsePoints(0, 0, { sxx: 1, syy: 1, sxy: 1 })
    expect(pts.flat().every(Number.isFinite)).toBe(true)
  })
  it('face share follows the weights', () => {
    expect(faceShareOfSpread(1, 1, 0.83)).toBeCloseTo(0.83 ** 2 / (0.83 ** 2 + 0.17 ** 2), 6)
    expect(faceShareOfSpread(0, 0, 0.83)).toBe(0.5)
    expect(faceShareOfSpread(1, 0, 0.83)).toBe(1)
  })
})

describe('hands axis', () => {
  const setup = { make_tolerance_deg: 0.5, face_weight: 0.8, tempo_band: [1.8, 2.2], pace_tolerance_m: 0.5, distance_m: 2, dynamic_loft_band_deg: [2, 5] } as never
  const mk = (r: number | undefined) => ({ valid: true, derived: {}, metrics: { face_yaw_impact_deg: 0, path_angle_impact_deg: 0, tempo_ratio: 2, impact_speed_m_s: 1, dynamic_loft_deg: 3, jerk_norm_forward: 1, ...(r == null ? {} : { handle_head_ratio: r }) } })
  it('is absent without a grip sensor', () => {
    expect(sessionConsistency(Array.from({ length: 6 }, () => mk(undefined)), setup).axes.map((a) => a.key)).not.toContain('hands')
  })
  it('scores 80 at the target spread and is a design choice', () => {
    const v = [0.2, 0.5, 0.2, 0.5, 0.2, 0.5]
    const h = sessionConsistency(v.map(mk), setup).axes.find((a) => a.key === 'hands')!
    expect(h.designChoice).toBe(true)
    expect(h.target).toBe(0.05)
    expect(h.score).toBeGreaterThan(0); expect(h.score).toBeLessThan(10)
    const steady = sessionConsistency([0.35, 0.36, 0.34, 0.35, 0.355, 0.345].map(mk), setup).axes.find((a) => a.key === 'hands')!
    expect(steady.score).toBeGreaterThan(95)
  })
})

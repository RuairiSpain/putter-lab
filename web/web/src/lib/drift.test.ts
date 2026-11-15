import { describe, expect, it } from 'vitest'
import { driftLine, lengthForSpeed, linearFit, paceBandSpeeds } from './drift'
import { advance, frameAt, phaseAt, sidewaysScale } from './replay'

describe('linearFit', () => {
  it('recovers a line', () => {
    const f = linearFit([1, 2, 3, 4], [3, 5, 7, 9])!
    expect(f.slope).toBeCloseTo(2); expect(f.intercept).toBeCloseTo(1); expect(f.r2).toBeCloseTo(1)
  })
  it('returns null for too few points or flat x', () => {
    expect(linearFit([1, 2], [1, 2])).toBeNull()
    expect(linearFit([2, 2, 2], [1, 2, 3])).toBeNull()
  })
  it('gives r2 0 for flat y', () => expect(linearFit([1, 2, 3], [4, 4, 4])!.r2).toBe(0))
})

describe('driftLine', () => {
  it('waits for enough strokes', () => expect(driftLine([1, 2, 3], '°')).toMatch(/Needs 8/))
  it('reports no drift on a steady series', () => expect(driftLine([0, 1, 0, 1, 0, 1, 0, 1], '°')).toMatch(/^No drift/))
  it('names left and right', () => {
    const up = [0, 0.1, 0, 0.1, 5, 5.1, 5, 5.1]
    expect(driftLine(up, '°', true)).toMatch(/further left/)
    expect(driftLine(up.map((v) => -v), '°', true)).toMatch(/further right/)
    expect(driftLine(up, ' m/s')).toMatch(/higher/)
  })
})

describe('pace band and length', () => {
  it('is centred below and above the needed speed', () => {
    const [lo, hi] = paceBandSpeeds(2, 2, 0.5)
    expect(lo).toBeCloseTo(2 * Math.sqrt(0.75)); expect(hi).toBeCloseTo(2 * Math.sqrt(1.25))
  })
  it('does not go below zero', () => expect(paceBandSpeeds(2, 0.4, 0.5)[0]).toBe(0))
  it('inverts the fit, and refuses a flat fit', () => {
    expect(lengthForSpeed({ slope: 0.01, intercept: 0.5, r2: 1 }, 1.5)).toBeCloseTo(100)
    expect(lengthForSpeed({ slope: 0, intercept: 1, r2: 0 }, 1.5)).toBeNull()
  })
})

describe('replay', () => {
  const s = { t_ms: [-20, -10, 0, 10], x_mm: [0, 5, 10, 15], y_mm: [0, 1, 0, -1], speed_m_s: [0, 1, 2, 1], face_yaw_deg: [0, 0.1, 0.2, 0.3] }
  it('picks the frame at or nearest a time', () => {
    expect(frameAt(s, 0)).toMatchObject({ i: 2, x: 10, speed: 2 })
    expect(frameAt(s, -100).i).toBe(0)
    expect(frameAt(s, 100).i).toBe(3)
  })
  const p = { start_ms: -300, top_ms: -100, impact_ms: 0, end_ms: 150 }
  it('names phases', () => {
    expect(phaseAt(p, -400)).toBe('Address'); expect(phaseAt(p, -200)).toBe('Backswing')
    expect(phaseAt(p, -50)).toBe('Forward'); expect(phaseAt(p, 3)).toBe('Impact'); expect(phaseAt(p, 80)).toBe('Follow-through')
  })
  it('advances and stops at the end', () => {
    expect(advance(0, 16, 0.5, 100)).toEqual({ t: 8, done: false })
    expect(advance(95, 16, 1, 100)).toEqual({ t: 100, done: true })
  })
  it('limits the sideways scale', () => {
    expect(sidewaysScale(0.001, 500)).toBe(25); expect(sidewaysScale(1000, 100)).toBe(1)
  })
})

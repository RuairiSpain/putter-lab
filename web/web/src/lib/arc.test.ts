import { describe, expect, it } from 'vitest'
import { ARC_STEPS, fitArc, judgeArc, MIN_ARC_SWINGS, nearestTemplate, normaliseShape } from './arc'
import { SwingTracker, type ImpactMetrics, type SwingEvent } from './swing'
import { simulateSwing, type SwingSimOptions } from './swingSim'

const run = (o: SwingSimOptions): ImpactMetrics | undefined => {
  const t = new SwingTracker()
  let m: ImpactMetrics | undefined
  for (const s of simulateSwing(o)) for (const e of t.push(s.acc, s.gyro, 1 / 200) as SwingEvent[]) if (e.type === 'impact') m = e.m
  return m
}

describe('arc steps', () => {
  it('run from 0 to 24 in threes', () => { expect(ARC_STEPS).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24]) })
  it('round to the nearest template', () => {
    expect(nearestTemplate(13.4)).toBe(12)
    expect(nearestTemplate(13.6)).toBe(15)
    expect(nearestTemplate(-2)).toBe(0)
    expect(nearestTemplate(40)).toBe(24)
  })
})

describe('measuring the arc from a swing', () => {
  for (const arc of [0, 6, 12, 18, 24]) {
    it(`reads a ${arc}° arc within 1°`, () => {
      const m = run({ backCm: 21, followCm: 20, arcDeg: arc })
      expect(m).toBeDefined()
      expect(Math.abs(Math.abs(m!.topTwistDeg) - arc)).toBeLessThan(1)
    })
  }
  it('does not mistake the arc for face twist at impact', () => {
    const m = run({ backCm: 21, followCm: 20, arcDeg: 18, twistDeg: 0.4 })
    expect(m!.twistDeg).toBeCloseTo(0.4, 0)
  })
  it('keeps back length and speed close on a strong arc', () => {
    const straight = run({ backCm: 21, followCm: 20, arcDeg: 0 })!
    const arced = run({ backCm: 21, followCm: 20, arcDeg: 24 })!
    expect(Math.abs(arced.backCm / straight.backCm - 1)).toBeLessThan(0.03)
    expect(Math.abs(arced.impactMs / straight.impactMs - 1)).toBeLessThan(0.03)
  })
})

describe('fitArc', () => {
  it('needs enough swings', () => { expect(fitArc([12, 13, 12, 14].slice(0, MIN_ARC_SWINGS - 1))).toBeNull() })
  it('takes the median and a robust spread', () => {
    const s = fitArc([12, 13, 12.5, 13.5, 12.2])!
    expect(s.arcDeg).toBeCloseTo(12.5, 1)
    expect(s.spreadDeg!).toBeLessThan(1)
    expect(s.n).toBe(5)
  })
  it('is not pulled far by one wild swing', () => {
    const s = fitArc([12, 12.5, 13, 12.2, 30])!
    expect(s.arcDeg).toBeLessThan(13)
  })
  it('ignores NaN and impossible values', () => {
    expect(fitArc([12, 12, 12, 12, Number.NaN, 200])).toBeNull()
    expect(fitArc([12, 12, 12, 12, 12, Number.NaN])!.n).toBe(5)
  })
})

describe('judgeArc and saved shapes', () => {
  const shape = { arcDeg: 15, spreadDeg: 1, n: 5 }
  it('accepts the usual arc, either sign', () => {
    expect(judgeArc(14, shape, 3).ok).toBe(true)
    expect(judgeArc(-16, shape, 3).ok).toBe(true)
  })
  it('flags a flatter or rounder arc', () => {
    const flat = judgeArc(9, shape, 3)
    const round = judgeArc(21, shape, 3)
    expect(flat.ok).toBe(false)
    expect(!flat.ok && flat.flatter).toBe(true)
    expect(!round.ok && round.flatter).toBe(false)
  })
  it('rejects stored shapes that are not usable', () => {
    expect(normaliseShape(null)).toBeNull()
    expect(normaliseShape({ arcDeg: 'a' })).toBeNull()
    expect(normaliseShape({ arcDeg: -3 })).toBeNull()
    expect(normaliseShape({ arcDeg: 12, spreadDeg: -1, n: 'x' })).toEqual({ arcDeg: 12, spreadDeg: null, n: 0 })
  })
})

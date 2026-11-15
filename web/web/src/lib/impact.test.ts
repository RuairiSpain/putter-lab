import { describe, expect, it } from 'vitest'
import { closureRateDps, offlineAtHoleCm, sideWords, upDownWords } from './impactStats'
import { SwingTracker, type SwingMetrics } from './swing'
import { simulateSwing, type SwingSimOptions } from './swingSim'

const run = (o: SwingSimOptions): SwingMetrics => {
  const t = new SwingTracker()
  let m: SwingMetrics | undefined
  for (const s of simulateSwing({ backCm: 21, followCm: 20, ...o })) for (const e of t.push(s.acc, s.gyro, 1 / 200)) if (e.type === 'end') m = e.m
  if (!m) throw new Error('no swing')
  return m
}

describe('path at impact', () => {
  it('reads straight for a straight stroke', () => { expect(Math.abs(run({}).pathDeg)).toBeLessThan(0.5) })
  for (const p of [-3, -1.5, 1.5, 3]) {
    it(`reads a ${p}° path within 0.7°`, () => { expect(Math.abs(run({ pathDeg: p }).pathDeg - p)).toBeLessThan(0.7) })
  }
  it('reads a path with an arc and with noise within 1°', () => {
    expect(Math.abs(run({ pathDeg: 2, arcDeg: 12, noise: true, seed: 5 }).pathDeg - 2)).toBeLessThan(1)
  })
  it('keeps face to target separate from path', () => {
    const m = run({ pathDeg: 2, twistDeg: 1 })
    expect(m.twistDeg).toBeCloseTo(3, 0)
    expect(m.pathDeg).toBeCloseTo(2, 0)
  })
})

describe('height and attack angle', () => {
  it('reports the head height at impact and the follow-through peak', () => {
    const b = 2
    const m = run({ bounceCm: b })
    expect(m.followPeakCm).toBeGreaterThanOrEqual(m.zImpactCm - 1e-6)
    expect(m.followPeakCm).toBeLessThanOrEqual(b + 0.3)
    // The simulated height is b/2 (1 - cos(w t)). At impact t is back + forward time.
    const tb = 0.7, tf = 0.35, B = 0.21, F = 0.2
    const vi = (B * Math.PI) / (2 * tf)
    const total = tb + tf + (F * Math.PI) / (2 * vi)
    const w = (2 * Math.PI) / total
    const zExp = (b / 2) * (1 - Math.cos(w * (tb + tf)))
    expect(Math.abs(m.zImpactCm - zExp)).toBeLessThan(0.3)
  })
  it('gives the sign of the attack angle from the height movement', () => {
    const m = run({ bounceCm: 2 })
    const tb = 0.7, tf = 0.35, B = 0.21, F = 0.2
    const vi = (B * Math.PI) / (2 * tf)
    const total = tb + tf + (F * Math.PI) / (2 * vi)
    const w = (2 * Math.PI) / total
    const vz = 0.01 * w * Math.sin(w * (tb + tf))
    expect(Math.sign(m.attackDeg)).toBe(Math.sign(vz))
    expect(Math.abs(m.attackDeg - (Math.atan2(vz, m.impactMs) * 180) / Math.PI)).toBeLessThan(0.6)
  })
})

describe('closure rate and offline', () => {
  it('is near zero for a face that is not turning', () => { expect(Math.abs(closureRateDps(run({}).trace, 1.05))).toBeLessThan(3) })
  it('is the rate of the last 0.1 s', () => {
    const tr = Array.from({ length: 11 }, (_, i) => ({ t: 1 + i * 0.01, xCm: 0, zCm: 0, yawDeg: 10 + i * 0.5, ph: 1 as const }))
    expect(closureRateDps(tr, 1.1)).toBeCloseTo(50, 3)
  })
  it('returns 0 with too few points', () => { expect(closureRateDps([], 1)).toBe(0) })
  it('puts a 1° face about 3.5 cm off line at 2 m', () => { expect(offlineAtHoleCm(1, 2)).toBeCloseTo(3.49, 1) })
  it('words an angle', () => {
    expect(sideWords(1.23)).toBe('1.2° left')
    expect(sideWords(-0.8)).toBe('0.8° right')
    expect(sideWords(0.01)).toBe('square')
    expect(upDownWords(0.7, ' cm')).toBe('0.7 cm up')
    expect(upDownWords(-1, '°')).toBe('1.0° down')
  })
})

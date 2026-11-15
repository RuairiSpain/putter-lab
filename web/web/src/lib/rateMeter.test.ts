import { describe, expect, it } from 'vitest'
import { RateMeter } from './rateMeter'

describe('RateMeter', () => {
  it('is null until it has seen enough', () => {
    const m = new RateMeter()
    m.add(10, 0); m.add(10, 50)
    expect(m.rateHz()).toBeNull()
  })
  it('measures 200 Hz delivered in bursts of ten', () => {
    const m = new RateMeter()
    for (let t = 0; t <= 3000; t += 50) m.add(10, t)
    expect(m.rateHz()!).toBeGreaterThan(195); expect(m.rateHz()!).toBeLessThan(205)
  })
  it('measures a sensor left at 50 Hz', () => {
    const m = new RateMeter()
    for (let t = 0; t <= 3000; t += 100) m.add(5, t)
    expect(m.rateHz()!).toBeCloseTo(50, -1)
  })
  it('follows a change and ignores bad input', () => {
    const m = new RateMeter(1000)
    for (let t = 0; t <= 2000; t += 50) m.add(5, t)
    for (let t = 2050; t <= 4000; t += 50) m.add(10, t)
    expect(m.rateHz()!).toBeGreaterThan(190)
    m.add(0, 5000); m.add(NaN, 5000); m.add(5, NaN)
    expect(Number.isFinite(m.rateHz()!)).toBe(true)
  })
})

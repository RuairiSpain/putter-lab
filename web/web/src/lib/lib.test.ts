import { describe, expect, it } from 'vitest'
import { classifyMiss, makeWindowMm } from './status'
import { metricStat, sd } from './stats'
import { swarm } from './swarm'
import { cupLine, faceLine, paceLine, startLine, tempoLine } from './translate'

describe('translate', () => {
  it('describes face side with the data sign convention (positive is left)', () => {
    expect(faceLine(0.4)).toBe('Face 0.4° left')
    expect(faceLine(-0.4)).toBe('Face 0.4° right')
    expect(faceLine(0.01)).toBe('Face square')
  })
  it('turns a miss into millimetres at distance', () => {
    expect(startLine(-17.4, 3)).toBe('Starts 17 mm right at 3.0 m')
    expect(startLine(0.2, 3)).toBe('Starts on line at 3.0 m')
  })
  it('grades the cup outcome', () => {
    const w = 32.7
    expect(cupLine(5, w)).toBe('Dead centre')
    expect(cupLine(30, w)).toBe('Inside the cup edge')
    expect(cupLine(40, w)).toBe('Just outside the edge')
    expect(cupLine(80, w)).toBe('Misses the cup')
  })
  it('describes tempo and pace', () => {
    expect(tempoLine(2.0, [1.8, 2.2])).toContain('In the 1.8 to 2.2 range')
    expect(tempoLine(2.6, [1.8, 2.2])).toContain('long')
    expect(tempoLine(1.5, [1.8, 2.2])).toContain('short')
    expect(paceLine(0.6)).toBe('Would finish 60 cm long')
    expect(paceLine(-2.3)).toBe('Would finish 2.3 m short')
    expect(paceLine(0.01)).toBe('Pace on target')
  })
})

describe('status', () => {
  it('make window is cup radius minus ball radius', () => {
    expect(makeWindowMm({ cup_diameter_mm: 108, ball_diameter_mm: 42.67 })).toBeCloseTo(32.665, 2)
  })
  it('classifies direction only and respects validity', () => {
    expect(classifyMiss(10, 32.7)).toBe('good')
    expect(classifyMiss(-40, 32.7)).toBe('near')
    expect(classifyMiss(60, 32.7)).toBe('miss')
    expect(classifyMiss(0, 32.7, false)).toBe('invalid')
  })
})

describe('stats and swarm', () => {
  it('sample SD', () => {
    expect(sd([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3)
    expect(sd([1])).toBe(0)
  })
  it('metricStat skips invalid strokes', () => {
    const mk = (v: number, valid: boolean) => ({ valid, metrics: { m: v }, derived: {} }) as never
    const r = metricStat([mk(1, true), mk(3, true), mk(100, false)], 'm')
    expect(r).toEqual({ n: 2, mean: 2, sd: Math.SQRT2 })
  })
  it('swarm keeps x and avoids overlap', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, x: (i % 3) * 2 }))
    const out = swarm(items, 14)
    items.forEach((it) => expect(out.find((o) => o.id === it.id)!.x).toBe(it.x))
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++)
        expect(Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y)).toBeGreaterThanOrEqual(14 - 1e-9)
  })
})

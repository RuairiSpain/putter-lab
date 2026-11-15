import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Metronome } from './metronome'

describe('Metronome', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const make = () => {
    let t = 0
    const ticks: number[] = []
    const m = new Metronome({ now: () => t, tick: (at) => ticks.push(at) })
    const advance = (s: number) => { for (let i = 0; i < Math.round(s / 0.025); i++) { t += 0.025; vi.advanceTimersByTime(25) } }
    return { m, ticks, advance }
  }
  it('ticks at the interval', () => {
    const { m, ticks, advance } = make()
    m.start(700)
    advance(3)
    expect(ticks.length).toBeGreaterThanOrEqual(4)
    for (let i = 1; i < ticks.length; i++) expect(ticks[i] - ticks[i - 1]).toBeCloseTo(0.7, 6)
  })
  it('changes interval while running', () => {
    const { m, ticks, advance } = make()
    m.start(1000)
    advance(1.5)
    m.setInterval(500)
    advance(2)
    const gaps = ticks.slice(1).map((x, i) => x - ticks[i])
    expect(gaps[gaps.length - 1]).toBeCloseTo(0.5, 6)
  })
  it('stops', () => {
    const { m, ticks, advance } = make()
    m.start(500)
    advance(1)
    m.stop()
    const n = ticks.length
    advance(2)
    expect(ticks.length).toBe(n)
    expect(m.running).toBe(false)
  })
})

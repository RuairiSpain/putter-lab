import { describe, expect, it } from 'vitest'
import { analyseFace, buildPath, type TracePoint } from './strokePath'
import { SwingTracker, type SwingMetrics } from './swing'
import { simulateSwing, type SwingSimOptions } from './swingSim'

const run = (o: SwingSimOptions): SwingMetrics => {
  const t = new SwingTracker()
  let m: SwingMetrics | undefined
  for (const s of simulateSwing({ backCm: 21, followCm: 20, ...o })) for (const e of t.push(s.acc, s.gyro, 1 / 200)) if (e.type === 'end') m = e.m
  if (!m) throw new Error('no swing')
  return m
}

describe('trace from the tracker', () => {
  it('covers the swing at about 50 Hz, in order, with all three phases', () => {
    const m = run({})
    expect(m.trace.length).toBeGreaterThan(40)
    expect(m.trace.length).toBeLessThan(400)
    for (let i = 1; i < m.trace.length; i++) expect(m.trace[i].t).toBeGreaterThan(m.trace[i - 1].t)
    expect(new Set(m.trace.map((p) => p.ph))).toEqual(new Set([0, 1, 2]))
  })
  it('goes back, then forward past address', () => {
    const m = run({})
    const min = Math.min(...m.trace.map((p) => p.xCm))
    const max = Math.max(...m.trace.map((p) => p.xCm))
    expect(min).toBeLessThan(-19)
    expect(max).toBeGreaterThan(17)
  })
})

describe('buildPath', () => {
  it('is straight for a straight stroke', () => {
    const p = buildPath(run({ arcDeg: 0 }).trace)
    expect(Math.max(...p.map((q) => Math.abs(q.py)))).toBeLessThan(0.6)
  })
  it('swings out sideways on an arc, by about distance squared over twice the radius', () => {
    const p = buildPath(run({ arcDeg: 24 }).trace)
    const side = Math.max(...p.map((q) => Math.abs(q.py)))
    expect(side).toBeGreaterThan(2)
    expect(side).toBeLessThan(6)
  })
  it('ignores bad points', () => {
    const t: TracePoint[] = [{ t: 0, xCm: 0, zCm: 0, yawDeg: 0, ph: 0 }, { t: 0.1, xCm: Number.NaN, zCm: 0, yawDeg: 0, ph: 0 }, { t: 0.2, xCm: -1, zCm: 0, yawDeg: 0, ph: 0 }]
    expect(buildPath(t)).toHaveLength(2)
  })
})

describe('analyseFace', () => {
  for (const arc of [0, 6, 12, 24]) {
    it(`calls a clean ${arc}° arc smooth, with noise`, () => {
      expect(analyseFace(run({ arcDeg: arc, noise: true, seed: 3 }).trace, 1).ok).toBe(true)
    })
  }
  it('flags a flick in the forward swing and says where', () => {
    const f = analyseFace(run({ arcDeg: 12, wobbleDeg: 3 }).trace, 1)
    expect(f.ok).toBe(false)
    expect(f.phase).toBe('forward')
    expect(f.maxDeg).toBeGreaterThan(1)
  })
  it('does not flag a small flick under the limit', () => {
    expect(analyseFace(run({ arcDeg: 12, wobbleDeg: 0.5 }).trace, 1).ok).toBe(true)
  })
  it('copes with too few points', () => {
    expect(analyseFace([], 1).ok).toBe(true)
    expect(analyseFace([{ t: 0, xCm: 0, zCm: 0, yawDeg: 0, ph: 0 }], 1).ok).toBe(true)
  })
})

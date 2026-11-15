import { describe, expect, it } from 'vitest'
import { SwingTracker, type SwingEvent, type SwingMetrics } from './swing'
import { simulateSwing, type SwingSimOptions } from './swingSim'
import { useSettings } from '../settings/store'
import { rollDistanceM } from './puttPlan'
import { Baseline, faceLimitDeg, judgeImpact, judgeStroke } from './practiceRules'

const DT = 1 / 200
function run(o: SwingSimOptions, extra: SwingSimOptions[] = []) {
  const t = new SwingTracker()
  const ev: SwingEvent[] = []
  for (const sw of [o, ...extra]) for (const s of simulateSwing(sw)) ev.push(...t.push(s.acc, s.gyro, DT))
  return ev
}
const ends = (ev: SwingEvent[]) => ev.filter((e): e is Extract<SwingEvent, { type: 'end' }> => e.type === 'end').map((e) => e.m)

describe('SwingTracker', () => {
  it('measures a clean swing', () => {
    const [m] = ends(run({ backCm: 15, backS: 0.7, fwdS: 0.35, followCm: 14, twistDeg: 0 }))
    expect(m.backCm).toBeGreaterThan(13.5); expect(m.backCm).toBeLessThan(16.5)
    expect(m.backS).toBeCloseTo(0.7, 1)
    expect(m.fwdS).toBeCloseTo(0.35, 1)
    expect(m.tempo).toBeGreaterThan(1.8); expect(m.tempo).toBeLessThan(2.2)
    expect(m.followCm).toBeGreaterThan(12); expect(m.followCm).toBeLessThan(16)
    // Impact speed is back length times pi over twice the forward time.
    expect(m.impactMs).toBeCloseTo((0.15 * Math.PI) / (2 * 0.35), 1)
    expect(Math.abs(m.twistDeg)).toBeLessThan(0.15)
  })
  it('measures face twist with its sign', () => {
    const [l] = ends(run({ twistDeg: 1.5 }))
    const [r] = ends(run({ twistDeg: -1.2 }))
    expect(l.twistDeg).toBeCloseTo(1.5, 0)
    expect(r.twistDeg).toBeCloseTo(-1.2, 0)
  })
  it('measures vertical movement', () => {
    const [flat] = ends(run({ bounceCm: 0.2 }))
    const [bounce] = ends(run({ bounceCm: 4 }))
    expect(bounce.vertCm).toBeGreaterThan(flat.vertCm + 2)
    expect(bounce.vertCm).toBeGreaterThan(3.2); expect(bounce.vertCm).toBeLessThan(4.8)
  })
  it('finds several swings in a row', () => {
    expect(ends(run({}, [{ backCm: 20, backS: 0.8, fwdS: 0.4 }, { twistDeg: 2 }]))).toHaveLength(3)
  })
  it('copes with noise and gyro bias', () => {
    const [m] = ends(run({ noise: true, gyroBiasDps: 0.4, twistDeg: 0 }))
    expect(m.backCm).toBeGreaterThan(12); expect(m.backCm).toBeLessThan(18)
    expect(Math.abs(m.twistDeg)).toBeLessThan(0.4)
  })
  it('ignores a nudge', () => {
    const ev = run({ backCm: 1, backS: 0.3, fwdS: 0.15 })
    expect(ends(ev)).toHaveLength(0)
    expect(ev.some((e) => e.type === 'ignored')).toBe(true)
  })
  it('reports impact before the follow-through ends', () => {
    const ev = run({})
    expect(ev.findIndex((e) => e.type === 'impact')).toBeLessThan(ev.findIndex((e) => e.type === 'end'))
  })
})

describe('practice rules', () => {
  const learn = (b: Baseline, m: SwingMetrics) => { for (let i = 0; i < 3; i++) b.add(m) }
  const base: SwingMetrics = { backCm: 15, backS: 0.7, fwdS: 0.35, tempo: 2, backPeakMs: 0.3, impactMs: 0.96, twistDeg: 0, topTwistDeg: 0, pathDeg: 0, zImpactCm: 0, attackDeg: 0, followPeakCm: 0, followCm: 14, vertCm: 0.5, strokeS: 1.4, trace: [] }
  const opt = (b: Baseline, ms: number | null = 700) => ({ distanceM: 2, metronomeMs: ms, baseline: b })

  it('face limit follows the window and the distance', () => {
    expect(faceLimitDeg(2)).toBeCloseTo(0.94, 1)
    expect(faceLimitDeg(5)).toBeLessThan(faceLimitDeg(2))
  })
  it('passes a good swing', () => {
    const b = new Baseline(); learn(b, base)
    expect(judgeImpact(base, opt(b))).toEqual([])
    expect(judgeStroke(base, opt(b))).toEqual([])
  })
  it('flags face, tempo and a long roll with their own sounds', () => {
    const b = new Baseline(); learn(b, base)
    const f = judgeImpact({ ...base, twistDeg: 2, tempo: 3, impactMs: 1.4 }, opt(b))
    expect(f.map((x) => x.sound).sort()).toEqual(['face', 'long', 'tempo'])
  })
  it('estimates the roll on a flat 10 Stimp green', () => {
    expect(rollDistanceM(0.96)).toBeGreaterThan(1.9)
    expect(rollDistanceM(0.96)).toBeLessThan(2.1)
    expect(rollDistanceM(0.96, 12)).toBeGreaterThan(rollDistanceM(0.96, 8))
  })
  it('flags a short roll at 0.5 m or more and not under it', () => {
    const b = new Baseline()
    const at = (roll: number) => judgeImpact({ ...base, impactMs: Math.sqrt(roll / (rollDistanceM(1) )) }, opt(b)).map((x) => x.sound)
    expect(at(1.4)).toEqual(['short'])
    expect(at(1.6)).toEqual([])
    expect(at(2.6)).toEqual(['long'])
    expect(at(2.4)).toEqual([])
  })
  it('compares speed with your own swings when the distance check is off', () => {
    useSettings.getState().set('distanceCheck', 0)
    const b = new Baseline(); learn(b, base)
    const f = judgeImpact({ ...base, impactMs: 1.4 }, opt(b))
    expect(f.map((x) => x.sound)).toEqual(['speed'])
    useSettings.getState().resetAll()
  })
  it('flags backswing time against the metronome only when it is on', () => {
    const b = new Baseline(); learn(b, base)
    const slow = { ...base, backS: 1.0 }
    expect(judgeImpact(slow, opt(b, 700)).some((x) => x.metric === 'time')).toBe(true)
    expect(judgeImpact(slow, opt(b, null)).some((x) => x.metric === 'time')).toBe(false)
  })
  it('sets no speed alert until the target is learned', () => {
    const b = new Baseline()
    expect(judgeImpact({ ...base, impactMs: 2 }, opt(b)).some((x) => x.metric === 'speed')).toBe(false)
  })
  it('flags the stroke shape with no ball', () => {
    const b = new Baseline(); learn(b, base)
    const f = judgeStroke({ ...base, backCm: 20, followCm: 8, vertCm: 4 }, opt(b))
    expect(f.map((x) => x.metric).sort()).toEqual(['back', 'follow', 'height'])
  })
})

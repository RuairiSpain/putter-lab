import { beforeEach, describe, expect, it } from 'vitest'
import { useSettings } from '../settings/store'
import { AlignFlow, TapDetector, type MotionSample } from './alignFlow'
import { AlignReference } from './alignRef'
import { simulatePhone } from './phoneSim'
import { planWords, puttPlan } from './puttPlan'
import { slopeWords, solveSlope, tiltOf } from './slope'

beforeEach(() => { window.localStorage.clear(); useSettings.getState().resetAll() })

const run = (samples: MotionSample[]) => {
  const f = new AlignFlow()
  const ev: string[] = []
  for (const s of samples) ev.push(...f.push(s))
  return { f, ev }
}

describe('solveSlope', () => {
  const sx = -Math.sin(Math.atan(0.02)) // 2% rising to the right, face down
  const sy = Math.sin(Math.atan(0.01)) // 1% uphill
  const read = (psi: number, c: [number, number]) => {
    const co = Math.cos((psi * Math.PI) / 180), si = Math.sin((psi * Math.PI) / 180)
    return { x: co * sx + si * sy + c[0], y: -si * sx + co * sy + c[1] }
  }
  it('recovers the slope and cancels a fixed offset for any turn of 120° or more', () => {
    for (const turn of [120, 150, 180, -150]) {
      const sol = solveSlope(read(0, [0.02, -0.015]), read(turn, [0.02, -0.015]), turn)
      expect(sol.crossPct, `turn ${turn}`).toBeCloseTo(2, 1)
      expect(sol.alongPct, `turn ${turn}`).toBeCloseTo(1, 1)
      expect(sol.offsetDeg, `turn ${turn}`).toBeCloseTo(Math.asin(Math.hypot(0.02, 0.015)) * 180 / Math.PI, 1)
    }
  })
  it('would be wrong without the turn: a single reading carries the offset', () => {
    const r = read(0, [0.03, 0.03])
    expect(Math.abs(r.y * 100 - 1)).toBeGreaterThan(2)
  })
  it('rejects a turn that is too small', () => {
    expect(() => solveSlope(read(0, [0, 0]), read(20, [0, 0]), 20)).toThrow(/too small/)
  })
  it('tolerates a 5° error in the measured turn with a small slope error', () => {
    const sol = solveSlope(read(0, [0.02, 0]), read(180, [0.02, 0]), 175)
    expect(Math.abs(sol.crossPct - 2)).toBeLessThan(0.3)
  })
  it('reads tilt as the sine of each axis', () => {
    const t = tiltOf(0, 9.80665 * Math.sin(0.1), -9.80665 * Math.cos(0.1))
    expect(t.y).toBeCloseTo(Math.sin(0.1), 6)
  })
  it('says the slope in words', () => {
    expect(slopeWords({ alongPct: 0.6, crossPct: -1.8 })).toEqual(['0.6% uphill', '1.8% across, higher on the left'])
    expect(slopeWords({ alongPct: 0, crossPct: 0 })).toEqual(['Level along the line', 'Level across the line'])
  })
})

describe('puttPlan', () => {
  const base = { distanceM: 3, stimpFt: 10, alongPct: 0, crossPct: 0 }
  it('aims straight on a flat green', () => {
    const p = puttPlan(base)
    expect(p.feasible).toBe(true)
    expect(Math.abs(p.aimRightDeg)).toBeLessThan(0.05)
    expect(planWords(p)[0]).toMatch(/No break/)
  })
  it('aims uphill of a cross slope: ground rising to the right breaks left, so aim right', () => {
    const p = puttPlan({ ...base, crossPct: 2 })
    expect(p.aimRightDeg).toBeGreaterThan(3.5)
    expect(p.aimRightDeg).toBeLessThan(6)
    expect(p.offsetCm).toBeGreaterThan(15)
    expect(puttPlan({ ...base, crossPct: -2 }).aimRightDeg).toBeCloseTo(-p.aimRightDeg, 1)
  })
  it('breaks more at longer distances and on faster greens', () => {
    const near = puttPlan({ ...base, distanceM: 2, crossPct: 2 }).offsetCm
    const far = puttPlan({ ...base, distanceM: 5, crossPct: 2 }).offsetCm
    expect(far).toBeGreaterThan(near)
    expect(puttPlan({ ...base, stimpFt: 13, crossPct: 2 }).offsetCm).toBeGreaterThan(puttPlan({ ...base, stimpFt: 8, crossPct: 2 }).offsetCm)
  })
  it('needs more speed uphill and less downhill, and plays longer or shorter', () => {
    const flat = puttPlan(base)
    const up = puttPlan({ ...base, alongPct: 2 })
    const down = puttPlan({ ...base, alongPct: -2 })
    expect(up.ballSpeedMs).toBeGreaterThan(flat.ballSpeedMs)
    expect(down.ballSpeedMs).toBeLessThan(flat.ballSpeedMs)
    expect(up.playsLikeM).toBeGreaterThan(3)
    expect(down.playsLikeM).toBeLessThan(3)
  })
  it('gives up on a slope too steep for the estimate', () => {
    expect(puttPlan({ ...base, crossPct: 9 }).feasible).toBe(false)
  })
  it('follows the settings', () => {
    const a = puttPlan({ ...base, crossPct: 2 }).aimRightDeg
    useSettings.getState().set('rollFactor', 0.6)
    expect(puttPlan({ ...base, crossPct: 2 }).aimRightDeg).toBeLessThan(a)
  })
})

describe('AlignFlow', () => {
  it('measures the slope and cancels a fixed offset, signalling after each reading', () => {
    const { f, ev } = run(simulatePhone({ alongPct: 0.8, crossPct: -1.6, offsetDeg: [0.3, -0.25] }))
    expect(ev).toEqual(['first-done', 'second-done'])
    expect(f.stage).toBe('done')
    expect(f.result?.solution.alongPct).toBeCloseTo(0.8, 1)
    expect(f.result?.solution.crossPct).toBeCloseTo(-1.6, 1)
    expect(f.result?.turnDeg).toBeCloseTo(180, 0)
  })
  it('works with a turn short of 180°', () => {
    const { f } = run(simulatePhone({ alongPct: 1, crossPct: 2, turnDeg: 140, offsetDeg: [0.2, 0.1] }))
    expect(f.result?.solution.crossPct).toBeCloseTo(2, 1)
  })
  it('asks for more turning when the phone barely moved', () => {
    const { f, ev } = run(simulatePhone({ alongPct: 1, crossPct: 1, turnDeg: 60 }))
    expect(ev).toEqual(['first-done'])
    expect(f.message).toMatch(/Turn the phone further/)
    expect(f.stage).toBe('turn')
  })
  it('rejects readings that disagree because the phone rocked', () => {
    const { f, ev } = run(simulatePhone({ alongPct: 1, crossPct: 1, rockDeg: 1 }))
    expect(ev).not.toContain('second-done')
    expect(f.result).toBeUndefined()
  })
  it('flags a large offset as a failed pair', () => {
    const { f, ev } = run(simulatePhone({ alongPct: 1, crossPct: 1, offsetDeg: [1.5, 0] }))
    expect(ev).toEqual(['first-done', 'failed'])
    expect(f.stage).toBe('failed')
    f.reset()
    expect(f.stage).toBe('first')
  })
  it('refuses a phone lying face up', () => {
    const f = new AlignFlow()
    for (let i = 0; i < 300; i++) f.push({ t: i / 60, acc: [0, 0, 9.80665], gyro: [0, 0, 0] })
    expect(f.stage).toBe('first')
    expect(f.message).toMatch(/face down/)
  })
  it('refuses ground that is not flat', () => {
    const f = new AlignFlow()
    for (let i = 0; i < 300; i++) f.push({ t: i / 60, acc: [0, 9.80665 * Math.sin(0.3), -9.80665 * Math.cos(0.3)], gyro: [0, 0, 0] })
    expect(f.message).toMatch(/not lying flat/)
  })
  it('restarts the hold when the phone is moved', () => {
    const f = new AlignFlow()
    const still = (t: number) => f.push({ t, acc: [0, 0, -9.80665], gyro: [0, 0, 0] })
    for (let i = 0; i < 60; i++) still(i / 60)
    f.push({ t: 1.02, acc: [0, 0, -9.80665], gyro: [0, 0, 30] })
    for (let i = 0; i < 60; i++) still(1.05 + i / 60)
    expect(f.stage).toBe('first')
  })
  it('follows the hold time setting', () => {
    useSettings.getState().set('phoneStableS', 3)
    const { ev } = run(simulatePhone({ alongPct: 1, crossPct: 1, holdS: 2.2 }))
    expect(ev).toEqual([])
  })
})

describe('TapDetector', () => {
  const quiet = (d: TapDetector, from: number, n: number, spike?: number, spin = 0) => {
    let out: string | null = null
    for (let i = 0; i < n; i++) {
      const t = from + i / 60
      const r = d.push({ t, acc: [0, 0, 9.80665 + (spike && i === 5 ? spike : 0)], gyro: [0, 0, spin && i >= 5 && i < 8 ? spin : 0] })
      if (r) out = r
    }
    return out
  }
  it('finds a tap', () => {
    const d = new TapDetector()
    expect(quiet(d, 0, 60)).toBeNull()
    expect(quiet(d, 1, 60, 2)).toBe('tap')
  })
  it('ignores weak jolts', () => {
    const d = new TapDetector()
    quiet(d, 0, 60)
    expect(quiet(d, 1, 60, 0.2)).toBeNull()
  })
  it('rejects a tap that turned the phone', () => {
    const d = new TapDetector()
    quiet(d, 0, 60)
    expect(quiet(d, 1, 60, 2, 60)).toBe('moved')
  })
})

describe('AlignReference', () => {
  it('measures the angle from the tap and wraps it', () => {
    const r = new AlignReference()
    expect(r.delta(10)).toBeNull()
    r.capture(170)
    expect(r.delta(-175)).toBeCloseTo(15, 6)
    expect(r.delta(168)).toBeCloseTo(-2, 6)
  })
  it('flashes green and amber only when still inside the angle for a moment', () => {
    const r = new AlignReference()
    r.capture(0)
    expect(r.check(0.2, 0, true).band).toBe('out')
    expect(r.check(0.2, 0.6, true).band).toBe('good')
    expect(r.check(0.8, 0.7, true).band).toBe('near')
    expect(r.check(1.5, 0.8, true).band).toBe('out')
    expect(r.check(0.2, 0.9, false).band).toBe('out')
  })
  it('uses the settings for the tolerances', () => {
    useSettings.getState().set('alignTolDeg', 2)
    const r = new AlignReference()
    r.capture(0)
    r.check(1.5, 0, true)
    expect(r.check(1.5, 0.6, true).band).toBe('near')
  })
})

describe('puttPlan with a slope profile', () => {
  const base = { distanceM: 4, stimpFt: 10, alongPct: 0, crossPct: 2 }
  it('matches the single reading when every point has the same slope', () => {
    const one = puttPlan(base)
    const prof = puttPlan({ ...base, profile: [{ xM: 0, alongPct: 0, crossPct: 2 }, { xM: 2, alongPct: 0, crossPct: 2 }] })
    expect(prof.aimRightDeg).toBeCloseTo(one.aimRightDeg, 2)
    expect(prof.ballSpeedMs).toBeCloseTo(one.ballSpeedMs, 2)
  })
  it('breaks more when the slope steepens towards the hole', () => {
    const one = puttPlan(base)
    const steeper = puttPlan({ ...base, profile: [{ xM: 0, alongPct: 0, crossPct: 2 }, { xM: 2, alongPct: 0, crossPct: 4 }] })
    expect(steeper.aimRightDeg).toBeGreaterThan(one.aimRightDeg + 0.5)
  })
  it('breaks less when the slope eases towards the hole', () => {
    const one = puttPlan(base)
    const easier = puttPlan({ ...base, profile: [{ xM: 0, alongPct: 0, crossPct: 2 }, { xM: 2, alongPct: 0, crossPct: 0.5 }] })
    expect(easier.aimRightDeg).toBeLessThan(one.aimRightDeg - 0.5)
  })
  it('uses the order of the points, not the order given', () => {
    const a = puttPlan({ ...base, profile: [{ xM: 2, alongPct: 0, crossPct: 4 }, { xM: 0, alongPct: 0, crossPct: 2 }] })
    const b = puttPlan({ ...base, profile: [{ xM: 0, alongPct: 0, crossPct: 2 }, { xM: 2, alongPct: 0, crossPct: 4 }] })
    expect(a.aimRightDeg).toBeCloseTo(b.aimRightDeg, 6)
  })
  it('gives up if any point is too steep', () => {
    expect(puttPlan({ ...base, profile: [{ xM: 0, alongPct: 0, crossPct: 2 }, { xM: 2, alongPct: 0, crossPct: 9 }] }).feasible).toBe(false)
  })
})

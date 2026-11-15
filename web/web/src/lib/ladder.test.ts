import { beforeEach, describe, expect, it } from 'vitest'
import { newLadder, ladderStep, rungDistanceM, toleranceM, type LadderState } from './ladder'
import { fitRatio } from './rollCalib'
import { headSpeedForRollM, rollDistanceM } from './puttPlan'
import { useSettings } from '../settings/store'

beforeEach(() => { localStorage.clear(); useSettings.getState().resetAll() })

describe('ladder', () => {
  it('lays rungs from the settings', () => {
    expect([0, 1, 2].map(rungDistanceM)).toEqual([1, 2, 3])
    useSettings.getState().set('ladderStartM', 2); useSettings.getState().set('ladderStepM', 0.5)
    expect([0, 1, 2].map(rungDistanceM)).toEqual([2, 2.5, 3])
  })
  it('never makes the tolerance finer than the floor', () => {
    expect(toleranceM(1)).toBe(0.25)
    expect(toleranceM(5)).toBeCloseTo(0.75)
  })
  it('climbs on a good roll and stays on a miss', () => {
    let st = newLadder()
    let r = ladderStep(st, 1.1); expect(r.event).toBe('climb'); st = r.state; expect(st.rung).toBe(1)
    r = ladderStep(st, 1.2); expect(r.event).toBe('short'); st = r.state; expect(st.rung).toBe(1); expect(st.misses).toBe(1)
    r = ladderStep(st, 2.9); expect(r.event).toBe('long'); expect(r.attempt.errM).toBeCloseTo(0.9)
  })
  it('drops a rung after the set number of misses in a row, and a clear resets the count', () => {
    let st: LadderState = { ...newLadder(), rung: 2 }
    st = ladderStep(st, 1).state; st = ladderStep(st, 1).state
    st = ladderStep(st, 3).state // clears rung 2 (target 3), resets
    expect(st.misses).toBe(0)
    st = { ...st, rung: 2, misses: 0 }
    let r = ladderStep(st, 1); r = ladderStep(r.state, 1); r = ladderStep(r.state, 1)
    expect(r.event).toBe('drop-short'); expect(r.state.rung).toBe(1)
  })
  it('does not drop below the first rung', () => {
    let st = newLadder()
    for (let i = 0; i < 5; i++) st = ladderStep(st, 4).state
    expect(st.rung).toBe(0)
  })
  it('finishes at the top rung', () => {
    let st: LadderState = { ...newLadder(), rung: 5 }
    const r = ladderStep(st, 6)
    expect(r.event).toBe('done'); expect(r.state.done).toBe(true)
    st = r.state; expect(st.rung).toBe(5)
  })
})

describe('roll calibration', () => {
  const putts = (ratio: number, heads: number[], wobble = 0) =>
    heads.map((h, i) => {
      const saved = useSettings.getState().values.impactRatio
      useSettings.getState().set('impactRatio', ratio)
      const d = rollDistanceM(h) * (1 + wobble * (i % 2 ? 1 : -1))
      useSettings.getState().set('impactRatio', saved ?? 1.65)
      return { headMs: h, rollM: d }
    })

  it('recovers the ratio from exact putts', () => {
    const f = fitRatio(putts(1.5, [0.5, 0.7, 0.9, 1.1, 1.3]))!
    expect(f.ratio).toBeCloseTo(1.5, 3)
    expect(f.rmsM).toBeLessThan(0.001)
  })
  it('is close with measurement scatter and reports it', () => {
    const f = fitRatio(putts(1.5, [0.5, 0.7, 0.9, 1.1, 1.3], 0.06))!
    expect(f.ratio).toBeGreaterThan(1.45); expect(f.ratio).toBeLessThan(1.55)
    expect(f.rmsM).toBeGreaterThan(0.03)
  })
  it('needs three putts and ignores unusable rows', () => {
    expect(fitRatio(putts(1.5, [0.7, 0.9]))).toBeNull()
    expect(fitRatio([...putts(1.5, [0.7, 0.9]), { headMs: 1, rollM: 0 }])).toBeNull()
  })
  it('the roll and head speed functions are inverses', () => {
    expect(rollDistanceM(headSpeedForRollM(3.2))).toBeCloseTo(3.2, 6)
  })
})

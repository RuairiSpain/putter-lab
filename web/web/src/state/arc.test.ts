import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/cue', async (orig) => ({
  ...(await orig<typeof import('../lib/cue')>()),
  playAlert: vi.fn(), buzz: vi.fn(), beep: vi.fn(), unlockAudio: vi.fn(), scheduleTick: vi.fn(), setVolume: vi.fn(), playClimb: vi.fn(), say: vi.fn(), audioNow: () => 0,
}))

import { playAlert } from '../lib/cue'
import { usePractice } from './practiceStore'
import { useHead } from './headStore'
import { useSettings } from '../settings/store'

const GOOD = { backCm: 21, followCm: 20 }
const swing = (o: object = {}) => usePractice.getState().simSwing({ ...GOOD, ...o })

beforeEach(async () => {
  localStorage.clear()
  useSettings.getState().resetAll()
  usePractice.getState().stop()
  usePractice.getState().setArc(null)
  usePractice.getState().stopArcMeasure()
  usePractice.getState().clearSession()
  useHead.getState().clear()
  ;(playAlert as unknown as ReturnType<typeof vi.fn>).mockClear()
  usePractice.getState().setBall(false)
  usePractice.getState().setMetronome(false)
  await usePractice.getState().start()
})

describe('measuring and saving the arc', () => {
  it('collects the arc of each swing and plays no alert while measuring', () => {
    usePractice.getState().startArcMeasure()
    for (const a of [11, 12, 13, 12, 12.5]) swing({ arcDeg: a, twistDeg: 3 })
    const s = usePractice.getState()
    expect(s.arcSwings).toHaveLength(5)
    expect(s.swings).toBe(0)
    expect(playAlert).not.toHaveBeenCalled()
  })
  it('refuses to save before enough swings', () => {
    usePractice.getState().startArcMeasure()
    swing({ arcDeg: 12 })
    expect(usePractice.getState().saveMeasuredArc()).toMatch(/at least/)
    expect(usePractice.getState().shape).toBeNull()
  })
  it('saves the median and keeps it across a reload', () => {
    usePractice.getState().startArcMeasure()
    for (const a of [11.5, 12, 12.5, 12, 13]) swing({ arcDeg: a })
    expect(usePractice.getState().saveMeasuredArc()).toBeNull()
    const s = usePractice.getState()
    expect(s.shape?.arcDeg).toBeGreaterThan(11.5)
    expect(s.shape?.arcDeg).toBeLessThan(12.8)
    expect(s.measuringArc).toBe(false)
    expect(JSON.parse(localStorage.getItem('putterlab.practice.v1') ?? '{}').shape.n).toBe(5)
  })
  it('stops measuring when the session stops, so alerts do not stay off', () => {
    usePractice.getState().startArcMeasure()
    usePractice.getState().stop()
    expect(usePractice.getState().measuringArc).toBe(false)
  })
})

describe('judging each swing against the saved arc', () => {
  it('flags a flatter swing with the path sound and names it', () => {
    usePractice.getState().setArc(18)
    swing({ arcDeg: 6 })
    const last = usePractice.getState().last!
    expect(last.faults.some((f) => f.metric === 'arc' && /flatter/.test(f.label))).toBe(true)
    expect(playAlert).toHaveBeenCalledWith('path', expect.any(Number))
  })
  it('accepts the usual arc', () => {
    usePractice.getState().setArc(12)
    swing({ arcDeg: 12.5 })
    expect(usePractice.getState().last!.faults.some((f) => f.metric === 'arc')).toBe(false)
  })
  it('raises no arc fault when no arc is saved', () => {
    swing({ arcDeg: 20 })
    expect(usePractice.getState().last!.faults.some((f) => f.metric === 'arc')).toBe(false)
  })
  it('records the session mean arc in the history', () => {
    usePractice.getState().setArc(12)
    swing({ arcDeg: 12 }); swing({ arcDeg: 12 })
    const h = usePractice.getState().history[0]
    expect(h.meanArcDeg).toBeGreaterThan(10)
  })
})

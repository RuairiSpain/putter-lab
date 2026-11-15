import { beforeEach, describe, expect, it } from 'vitest'
import { commonestFault, HISTORY_MAX, inRangePct, loadHistory, saveHistory, SessionStats, upsert } from './practiceHistory'

const base = { swings: 4, inRange: 3, faultCounts: { face: 1 }, distanceM: 2, intervalMs: 700 }
beforeEach(() => localStorage.clear())

describe('practice history', () => {
  it('averages a session', () => {
    const s = new SessionStats()
    s.add({ impactMs: 0.6, tempo: 2, twistDeg: -1, backCm: 14 }, true)
    s.add({ impactMs: 0.8, tempo: 2.2, twistDeg: 3, backCm: 16 }, false)
    const r = s.record({ ...base, id: 1 })
    expect(r.meanImpactMs).toBeCloseTo(0.7); expect(r.meanTwistDeg).toBeCloseTo(2); expect(r.ballSwings).toBe(1); expect(r.noBallSwings).toBe(1)
  })
  it('replaces by id, sorts newest first and caps', () => {
    const s = new SessionStats()
    let list = upsert([], s.record({ ...base, id: 1 }))
    list = upsert(list, s.record({ ...base, id: 2 }))
    list = upsert(list, s.record({ ...base, id: 1, swings: 9 }))
    expect(list.map((r) => r.id)).toEqual([2, 1])
    expect(list[1].swings).toBe(9)
    for (let i = 10; i < 10 + HISTORY_MAX + 5; i++) list = upsert(list, s.record({ ...base, id: i }))
    expect(list).toHaveLength(HISTORY_MAX)
  })
  it('round-trips and survives bad storage', () => {
    const s = new SessionStats()
    saveHistory([s.record({ ...base, id: 5 })])
    expect(loadHistory()[0].id).toBe(5)
    localStorage.setItem('putterlab.practice.sessions.v1', '{not json')
    expect(loadHistory()).toEqual([])
  })
  it('reports share in range and the commonest fault', () => {
    const r = new SessionStats().record({ ...base, id: 1, faultCounts: { face: 1, tempo: 3 } })
    expect(inRangePct(r)).toBe(75)
    expect(commonestFault(r)).toEqual(['tempo', 3])
    expect(commonestFault({ ...r, faultCounts: {} })).toBeNull()
  })
})

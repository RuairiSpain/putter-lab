import { describe, expect, it } from 'vitest'
import type { HistorySession, Player, Setup } from '../contract/types'
import { compareLine, compareSessions, sortForAttention, summarisePlayer } from './roster'
import { sessionConsistency } from './consistency'

const setup: Setup = { distance_m: 2, stimp_ft: 10, face_weight: 0.83, make_tolerance_deg: 0.9357, cup_diameter_mm: 108, ball_diameter_mm: 42.67, pace_tolerance_m: 0.5, tempo_band: [1.8, 2.2], dynamic_loft_band_deg: [3, 4] }
const stroke = (i: number, face: number) => ({ id: `s${i}`, valid: true, derived: {}, metrics: { face_yaw_impact_deg: face, path_angle_impact_deg: 0, tempo_ratio: 2, impact_speed_m_s: 1.5, dynamic_loft_deg: 3.5, jerk_norm_forward: 8 } })
/** Six strokes whose face angles alternate by +-amp. Bigger amp means a wider face spread. */
const session = (label: string, amp: number): HistorySession => ({ label, setup, strokes: [1, -1, 1, -1, 1, -1].map((s, i) => stroke(i, s * amp)) })
const player = (id: string, ...amps: number[]): Player => ({ id, name: id.toUpperCase(), sessions: amps.map((a, i) => session(`S${i + 1}`, a)) })

describe('summarisePlayer', () => {
  it('reports change, weakest skill and a drop flag', () => {
    const s = summarisePlayer(player('a', 0.1, 1.5))
    expect(s.latestLabel).toBe('S2')
    expect(s.change!).toBeLessThan(-5)
    expect(s.weakest!.key).toBe('face')
    expect(s.attention).toBe('drop')
  })
  it('flags a weak skill without a drop', () => {
    expect(summarisePlayer(player('b', 1.5, 1.5)).attention).toBe('weak')
  })
  it('a steady good player needs no attention', () => {
    const s = summarisePlayer(player('c', 0.1, 0.1))
    expect(s.attention).toBe('none')
    expect(s.change).toBe(0)
  })
  it('a single session has no change', () => {
    expect(summarisePlayer(player('d', 0.1)).change).toBeNull()
  })
  it('a player with no sessions gives an empty summary', () => {
    const s = summarisePlayer({ id: 'e', name: 'E', sessions: [] })
    expect(s.overall).toBeNull()
    expect(s.weakest).toBeNull()
    expect(s.attention).toBe('none')
  })
})

describe('sortForAttention', () => {
  it('puts drops first, then weak, then the rest by score', () => {
    const rows = [player('good', 0.1, 0.1), player('weak', 1.5, 1.5), player('drop', 0.1, 1.5), player('ok', 0.2, 0.2)].map(summarisePlayer)
    expect(sortForAttention(rows).map((r) => r.id)).toEqual(['drop', 'weak', 'ok', 'good'])
  })
})

describe('compareSessions', () => {
  const a = sessionConsistency(session('A', 0.1).strokes, setup)
  const b = sessionConsistency(session('B', 1.0).strokes, setup)
  it('gives a positive delta where the first is better', () => {
    const rows = compareSessions(a, b)
    expect(rows.find((r) => r.key === 'face')!.delta!).toBeGreaterThan(30)
    expect(rows.find((r) => r.key === 'tempo')!.delta).toBe(0)
  })
  it('has no delta when a side has too few strokes', () => {
    const few = sessionConsistency(session('F', 0.1).strokes.slice(0, 3), setup)
    expect(compareSessions(few, b).every((r) => r.delta === null)).toBe(true)
  })
  it('names the biggest difference in words', () => {
    expect(compareLine(compareSessions(a, b), 'Ann', 'Bo')).toBe('Face is 63 points better in Ann.'.replace('63', String(Math.round(compareSessions(a, b).find((r) => r.key === 'face')!.delta!))))
    expect(compareLine(compareSessions(a, a), 'Ann', 'Bo')).toMatch(/within 5 points/)
  })
})

import { describe, expect, it } from 'vitest'
import { labTiles, type LabContext } from './lab'
import { SwingTracker, type ImpactMetrics, type SwingMetrics } from './swing'
import { simulateSwing, type SwingSimOptions } from './swingSim'
import type { Fault } from './practiceRules'

const run = (o: SwingSimOptions): { impact: ImpactMetrics; end: SwingMetrics } => {
  const t = new SwingTracker()
  let impact: ImpactMetrics | undefined
  let end: SwingMetrics | undefined
  for (const s of simulateSwing({ backCm: 21, followCm: 20, ...o })) for (const e of t.push(s.acc, s.gyro, 1 / 200)) { if (e.type === 'impact') impact = e.m; if (e.type === 'end') end = e.m }
  return { impact: impact!, end: end! }
}
const ctx = (over: Partial<LabContext> = {}): LabContext => ({ faults: [], distanceM: 2, rollM: 2, shape: null, wobbleTolDeg: 1, ...over })
const by = (id: string, t: ReturnType<typeof labTiles>) => t.find((x) => x.id === id)!
const fault = (metric: Fault['metric']): Fault => ({ metric, sound: 'face', label: 'x', value: 'y', range: 'z' })

describe('labTiles', () => {
  it('gives the full set after the swing ends', () => {
    const ids = labTiles(run({ arcDeg: 12 }).end, ctx()).map((t) => t.id)
    expect(ids).toEqual(['roll', 'tempo', 'face', 'path', 'ftp', 'arc', 'attack', 'height', 'peak', 'closure', 'total', 'smooth'])
  })
  it('shows a dash for the tiles that need the whole swing, at impact', () => {
    const t = labTiles(run({}).impact, ctx())
    expect(by('closure', t).value).toBe('–')
    expect(t.some((x) => x.id === 'smooth' || x.id === 'peak')).toBe(false)
  })
  it('takes the traffic light from the faults', () => {
    const e = run({}).end
    expect(by('face', labTiles(e, ctx())).status).toBe('ok')
    expect(by('face', labTiles(e, ctx({ faults: [fault('face')] }))).status).toBe('out')
    expect(by('tempo', labTiles(e, ctx({ faults: [fault('tempo')] }))).status).toBe('out')
    expect(by('roll', labTiles(e, ctx({ faults: [fault('long')] }))).status).toBe('out')
  })
  it('has no light on the measures that have no target', () => {
    const t = labTiles(run({}).end, ctx())
    for (const id of ['path', 'ftp', 'attack', 'height', 'peak', 'closure']) expect(by(id, t).status).toBe('none')
  })
  it('judges the arc only when an arc is saved', () => {
    const e = run({ arcDeg: 12 }).end
    expect(by('arc', labTiles(e, ctx())).status).toBe('none')
    expect(by('arc', labTiles(e, ctx({ shape: { arcDeg: 12, spreadDeg: 1, n: 5 } }))).status).toBe('ok')
    expect(by('arc', labTiles(e, ctx({ shape: { arcDeg: 12, spreadDeg: 1, n: 5 }, faults: [fault('arc')] }))).status).toBe('out')
  })
  it('subtracts the path from the face for face to path', () => {
    const t = labTiles(run({ pathDeg: 2, twistDeg: 1 }).end, ctx())
    expect(by('ftp', t).value).toMatch(/^1\.\d° closed$/)
  })
  it('calls an uneven face turn out, and a clean one smooth', () => {
    expect(by('smooth', labTiles(run({ arcDeg: 12 }).end, ctx())).value).toBe('Smooth')
    const bad = by('smooth', labTiles(run({ arcDeg: 12, wobbleDeg: 3 }).end, ctx()))
    expect(bad.value).toBe('Uneven')
    expect(bad.status).toBe('out')
  })
})

import { faceStages } from './lab'
describe('faceStages', () => {
  it('reads the face at the start, impact and end', () => {
    const t = [{ t: 0, xCm: 0, zCm: 0, yawDeg: 0, ph: 0 }, { t: 1, xCm: 1, zCm: 0, yawDeg: 5, ph: 1 }, { t: 2, xCm: 2, zCm: 0, yawDeg: 1, ph: 2 }, { t: 3, xCm: 3, zCm: 0, yawDeg: -4, ph: 2 }] as never
    expect(faceStages(t)).toEqual({ startDeg: 5, impactDeg: 1, endDeg: -4, totalDeg: 9 })
    expect(faceStages([] as never)).toBeNull()
  })
})

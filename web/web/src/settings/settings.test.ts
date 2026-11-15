import { beforeEach, describe, expect, it } from 'vitest'
import { applyOverrides, defaultConfig } from '../local/config'
import { gripFlags } from '../local/coach'
import { sessionConsistency, scoreWord } from '../lib/consistency'
import { driftLine } from '../lib/drift'
import { styleOf } from '../lib/grip'
import { LIMITS } from '../ble/timingReport'
import fixture from '../fixtures/demo-session.json'
import { analysisOverrides, sessionParams, toSnake } from './apply'
import { BY_KEY, SETTINGS } from './schema'
import { useSettings, validate } from './store'
import { tv } from './tuning'

beforeEach(() => {
  window.localStorage.clear()
  useSettings.getState().resetAll()
})

describe('schema', () => {
  it('has unique keys', () => {
    expect(new Set(SETTINGS.map((s) => s.key)).size).toBe(SETTINGS.length)
  })
  it('keeps the default and the normal range inside the allowed range', () => {
    for (const s of SETTINGS) {
      expect(s.min, s.key).toBeLessThan(s.max)
      expect(s.default, s.key).toBeGreaterThanOrEqual(s.min)
      expect(s.default, s.key).toBeLessThanOrEqual(s.max)
      expect(s.normal[0], s.key).toBeLessThanOrEqual(s.normal[1])
      expect(s.normal[0], s.key).toBeGreaterThanOrEqual(s.min)
      expect(s.normal[1], s.key).toBeLessThanOrEqual(s.max)
      expect(s.default, `${s.key} default is outside its own normal range`).toBeGreaterThanOrEqual(s.normal[0])
      expect(s.default, `${s.key} default is outside its own normal range`).toBeLessThanOrEqual(s.normal[1])
      expect(s.explain.length, s.key).toBeGreaterThan(20)
    }
  })
  it('keeps ordered pairs in order at their defaults', () => {
    for (const s of SETTINGS) if (s.below) expect(s.default, s.key).toBeLessThan(BY_KEY[s.below].default)
  })
  it('maps every config path onto a real Config field', () => {
    const all: Record<string, number> = {}
    for (const s of SETTINGS) if (s.kind === 'number') all[s.key] = s.default === s.max ? s.min : s.max
    for (const s of SETTINGS) if (s.kind === 'bool') all[s.key] = 0
    const over = analysisOverrides(all)
    expect(() => applyOverrides(defaultConfig(), over)).not.toThrow()
  })
  it('defaults match the code defaults', () => {
    const cfg = defaultConfig()
    const def = (k: string) => BY_KEY[k].default
    expect(def('impactRatio')).toBe(cfg.shot.impactRatio)
    expect(def('faceWeight')).toBe(cfg.shot.faceWeight)
    expect(def('releaseSpeedMs')).toBe(cfg.green.releaseSpeedMs)
    expect(def('sensorX')).toBe(cfg.putter.sensorToFaceM[0])
    expect(def('tempoLo')).toBe(cfg.bands.tempo[0])
    expect(def('tempoHi')).toBe(cfg.bands.tempo[1])
    expect(def('loftLo')).toBe(cfg.bands.dynamicLoftDeg[0])
    expect(def('decelMs2')).toBe(cfg.bands.decelAtImpactMs2)
    expect(def('gripGapWarnDeg')).toBe(cfg.bands.gripGapWarnDeg)
    expect(def('handleLossWarnPct')).toBe(cfg.bands.handleLossWarnPct)
    expect(def('endAccMs2')).toBe(cfg.detect.endAccMs2)
    expect(def('rateHz')).toBe(cfg.rateHz)
    expect(def('useLeverArm')).toBe(cfg.useLeverArm ? 1 : 0)
  })
})

describe('overrides', () => {
  it('sends nothing when every value is the default', () => {
    expect(analysisOverrides({})).toEqual({})
    expect(sessionParams({})).toEqual({ distanceM: 2, stimpFt: 10 })
  })
  it('sends only what changed, nested, with whole arrays', () => {
    const o = analysisOverrides({ faceWeight: 0.9, tempoHi: 2.4, sensorX: 0.1, useLeverArm: 0 })
    expect(o).toEqual({ shot: { faceWeight: 0.9 }, bands: { tempo: [1.8, 2.4] }, putter: { sensorToFaceM: [0.1, 0, 0] }, useLeverArm: false })
  })
  it('keeps distance and stimp as parameters, not overrides', () => {
    const p = sessionParams({ distanceM: 4, stimpFt: 11, kp: 0.2 })
    expect(p).toEqual({ distanceM: 4, stimpFt: 11, config: { kp: 0.2 } })
  })
  it('converts names to snake_case for the service', () => {
    expect(toSnake({ shot: { faceWeight: 0.9 }, bands: { tempo: [1.8, 2.4], decelAtImpactMs2: -1 }, detect: { endAccMs2: 0.4 }, green: { releaseSpeedMs: 1.9 } }))
      .toEqual({ shot: { face_weight: 0.9 }, bands: { tempo: [1.8, 2.4], decel_at_impact_m_s2: -1 }, detect: { end_acc_m_s2: 0.4 }, green: { release_speed_m_s: 1.9 } })
  })
  it('applies to the local config and rejects unknown names', () => {
    const c = applyOverrides(defaultConfig(), { shot: { impactRatio: 1.7 } })
    expect(c.shot.impactRatio).toBe(1.7)
    expect(c.shot.faceWeight).toBe(0.83)
    expect(() => applyOverrides(defaultConfig(), { shot: { nope: 1 } })).toThrow(/Unknown setting: shot.nope/)
    expect(() => applyOverrides(defaultConfig(), { kp: 'x' })).toThrow()
  })
  it('does not change the default config object', () => {
    const base = defaultConfig()
    applyOverrides(base, { shot: { impactRatio: 1.7 } })
    expect(base.shot.impactRatio).toBe(1.65)
  })
})

describe('store', () => {
  it('accepts a value, records it and updates the live value', () => {
    expect(useSettings.getState().set('minStrokes', 7)).toBeNull()
    expect(tv('minStrokes')).toBe(7)
    expect(useSettings.getState().isChanged('minStrokes')).toBe(true)
  })
  it('rejects values outside the allowed range and keeps the old value', () => {
    expect(useSettings.getState().set('onTarget', 99)).toMatch(/Allowed range is 50 to 95/)
    expect(tv('onTarget')).toBe(80)
    expect(useSettings.getState().set('onTarget', Number.NaN)).toMatch(/Enter a number/)
  })
  it('keeps ordered pairs in order', () => {
    expect(useSettings.getState().set('tempoLo', 2.5)).toMatch(/Must be below/)
    expect(useSettings.getState().set('tempoHi', 1.5)).toMatch(/Must be above/)
    expect(validate({}, 'onTarget', 55)).toMatch(/Must be above/)
    expect(validate({}, 'closeBelow', 79)).toBeNull()
  })
  it('rounds counts to whole numbers', () => {
    useSettings.getState().set('minStrokes', 6.6)
    expect(tv('minStrokes')).toBe(7)
  })
  it('stores nothing when a value goes back to its default', () => {
    useSettings.getState().set('minStrokes', 7)
    useSettings.getState().set('minStrokes', 5)
    expect(useSettings.getState().isChanged('minStrokes')).toBe(false)
    expect(window.localStorage.getItem('putterlab.settings.v1')).toBeNull()
  })
  it('resets one value, one group and everything', () => {
    const s = useSettings.getState()
    s.set('minStrokes', 7); s.set('onTarget', 85); s.set('kp', 0.3)
    useSettings.getState().reset('minStrokes')
    expect(tv('minStrokes')).toBe(5)
    useSettings.getState().resetGroup('scoring')
    expect(tv('onTarget')).toBe(80)
    expect(tv('kp')).toBe(0.3)
    useSettings.getState().resetAll()
    expect(tv('kp')).toBe(0)
    expect(Object.keys(useSettings.getState().values)).toHaveLength(0)
  })
  it('saves only changed values', () => {
    useSettings.getState().set('faceWeight', 0.9)
    expect(JSON.parse(window.localStorage.getItem('putterlab.settings.v1') as string)).toEqual({ faceWeight: 0.9 })
  })
  it('bumps the version on each change', () => {
    const v = useSettings.getState().version
    useSettings.getState().set('kp', 0.2)
    expect(useSettings.getState().version).toBe(v + 1)
  })
  it('asks for a reload only when the session parameters changed', () => {
    useSettings.getState().markLoaded()
    expect(useSettings.getState().needsReload()).toBe(false)
    useSettings.getState().set('onTarget', 85)
    expect(useSettings.getState().needsReload()).toBe(false)
    useSettings.getState().set('faceWeight', 0.9)
    expect(useSettings.getState().needsReload()).toBe(true)
    useSettings.getState().markLoaded()
    expect(useSettings.getState().needsReload()).toBe(false)
  })
})

describe('library code reads the settings', () => {
  const data = fixture as never as { strokes: Parameters<typeof sessionConsistency>[0]; setup: Parameters<typeof sessionConsistency>[1] }
  it('moves the scores when the on-target score moves', () => {
    const a = sessionConsistency(data.strokes, data.setup).overall as number
    useSettings.getState().set('onTarget', 90)
    const b = sessionConsistency(data.strokes, data.setup).overall as number
    expect(b).toBeGreaterThan(a)
  })
  it('stops scoring when more strokes are needed', () => {
    expect(sessionConsistency(data.strokes, data.setup).axes[0].score).not.toBeNull()
    useSettings.getState().set('minStrokes', 20)
    expect(sessionConsistency(data.strokes, data.setup).axes[0].score).toBeNull()
    expect(scoreWord(null)).toBe('Needs 20 strokes')
  })
  it('changes the labels', () => {
    expect(scoreWord(70)).toBe('Close')
    useSettings.getState().set('closeBelow', 75)
    expect(scoreWord(70)).toBe('Loose')
  })
  it('changes drift and style wording', () => {
    expect(driftLine([1, 2, 3], '°')).toMatch(/Needs 8/)
    useSettings.getState().set('minForDrift', 4)
    expect(driftLine([1, 2, 3], '°')).toMatch(/Needs 4/)
    expect(styleOf(0.25)).toBe('rock')
    useSettings.getState().set('wristBelow', 0.3)
    expect(styleOf(0.25)).toBe('wrist')
  })
  it('reads Bluetooth limits at call time', () => {
    expect(LIMITS.maxGapMs.warn).toBe(60)
    useSettings.getState().set('bleGapWarn', 80)
    expect(LIMITS.maxGapMs.warn).toBe(80)
  })
  it('lets the config set the grip flag limits', () => {
    const m = { grip_head_angle_gap_deg: 2, handle_speed_loss_pct: 10 }
    expect(gripFlags(m, defaultConfig()).map((f) => f.code)).toEqual(['grip_rigid'])
    const loose = applyOverrides(defaultConfig(), { bands: { gripGapWarnDeg: 3, handleLossWarnPct: 5 } })
    expect(gripFlags(m, loose).map((f) => f.code)).toEqual(['handle_decel'])
  })
})

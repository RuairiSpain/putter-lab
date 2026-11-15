import { afterEach, describe, expect, it, vi } from 'vitest'
import raw from '../fixtures/raw-captures.json'
import { InlineAnalyser } from './analyser'
import { LocalEngine } from './LocalEngine'
import { ReplaySource, type RawBundle } from './ReplaySource'
import { createSessionStore } from '../state/sessionStore'

const bundle = raw as unknown as RawBundle
afterEach(() => vi.useRealTimers())

describe('LocalEngine', () => {
  it('loads a session with no server', async () => {
    const e = new LocalEngine(new ReplaySource(bundle), new InlineAnalyser())
    const s = await e.loadDemo({ n: 4 })
    expect(s.strokes).toHaveLength(4)
    expect(s.setup.distance_m).toBe(2)
    expect(Object.keys(s.units).length).toBeGreaterThan(20)
    expect(s.strokes.every((x) => x.series.t_ms.length > 100)).toBe(true)
  })

  it('streams strokes in order and ends', async () => {
    vi.useFakeTimers()
    const e = new LocalEngine(new ReplaySource(bundle, 100), new InlineAnalyser())
    const ids: string[] = []
    let ended = false
    e.stream({ n: 3 }, { onSetup: () => {}, onStroke: (s) => ids.push(s.id), onEnd: () => { ended = true }, onError: () => {} })
    await vi.advanceTimersByTimeAsync(1000)
    expect(ids).toEqual(['s1', 's2', 's3'])
    expect(ended).toBe(true)
  })

  it('skips a stroke it cannot analyse and carries on', async () => {
    vi.useFakeTimers()
    const flat = { hostT: Array.from({ length: 700 }, (_, i) => i * 0.005), acc: Array.from({ length: 700 }, () => [0, 0, 1]), gyro: Array.from({ length: 700 }, () => [0, 0, 0]) }
    const src = new ReplaySource({ ...bundle, captures: [bundle.captures[0], flat, bundle.captures[1]] }, 100)
    const e = new LocalEngine(src, new InlineAnalyser())
    const got: string[] = [], skipped: string[] = []
    e.stream({}, { onSetup: () => {}, onStroke: (s) => got.push(s.id), onSkip: (m) => skipped.push(m), onEnd: () => {}, onError: () => {} })
    await vi.advanceTimersByTimeAsync(1000)
    expect(got).toEqual(['s1', 's3'])
    expect(skipped[0]).toMatch(/No motion found/)
  })

  it('stops delivering after cancel', async () => {
    vi.useFakeTimers()
    const e = new LocalEngine(new ReplaySource(bundle, 100), new InlineAnalyser())
    let n = 0
    const cancel = e.stream({}, { onSetup: () => {}, onStroke: () => { n++ }, onEnd: () => {}, onError: () => {} })
    await vi.advanceTimersByTimeAsync(250)
    cancel()
    const at = n
    await vi.advanceTimersByTimeAsync(2000)
    expect(n).toBe(at)
  })

  it('works behind the store, including history', async () => {
    const hist = { list: async () => [] }
    const store = createSessionStore(new LocalEngine(new ReplaySource(bundle), new InlineAnalyser(), hist))
    await store.getState().loadDemo({ n: 5 })
    await store.getState().loadHistory()
    expect(store.getState().strokes).toHaveLength(5)
    expect(store.getState().status).toBe('ready')
  })

  it('rejects a bad capture on load', async () => {
    const flat = { hostT: Array.from({ length: 700 }, (_, i) => i * 0.005), acc: Array.from({ length: 700 }, () => [0, 0, 1]), gyro: Array.from({ length: 700 }, () => [0, 0, 0]) }
    const e = new LocalEngine(new ReplaySource({ ...bundle, captures: [flat] }), new InlineAnalyser())
    await expect(e.loadDemo()).rejects.toThrow(/No motion/)
  })
})

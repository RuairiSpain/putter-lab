import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

vi.mock('../lib/cue', async (orig) => ({
  ...(await orig<typeof import('../lib/cue')>()),
  playAlert: vi.fn(), buzz: vi.fn(), beep: vi.fn(), unlockAudio: vi.fn(), scheduleTick: vi.fn(), playClimb: vi.fn(), say: vi.fn(),
  audioNow: () => null,
}))
const motion = vi.hoisted(() => ({ calls: 0, removed: 0, resolvers: [] as (() => void)[] }))
vi.mock('../lib/phoneMotion', () => ({
  motionAvailable: () => true,
  startPhoneMotion: () => new Promise<() => void>((res) => { motion.calls++; motion.resolvers.push(() => res(() => { motion.removed++ })) }),
}))

import { playAlert } from '../lib/cue'
import { SwingTracker } from '../lib/swing'
import { simulateSwing } from '../lib/swingSim'
import { Baseline } from '../lib/practiceRules'
import { commonestFault, loadHistory, HISTORY_KEY } from '../lib/practiceHistory'
import { Metronome } from '../lib/metronome'
import { usePractice } from '../state/practiceStore'
import { useHead } from '../state/headStore'
import { useAlign, reference } from '../state/alignStore'
import { registerBleClient, type BleClientLike } from '../ble/links'
import { useSettings } from '../settings/store'
import { ladderStep, newLadder } from '../lib/ladder'
import { encodeSample } from '../ble/witmotion'

const DT = 1 / 200
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function fakeClient(over: Partial<BleClientLike> = {}, delay = 0) {
  const c = {
    initialize: vi.fn(async () => {}),
    requestDevice: vi.fn(async () => { await wait(delay); return { deviceId: 'd1', name: 'WT901' } }),
    connect: vi.fn(async () => {}),
    disconnect: vi.fn(async () => {}),
    startNotifications: vi.fn(async () => {}),
    stopNotifications: vi.fn(async () => {}),
    writeWithoutResponse: vi.fn(async () => {}),
    ...over,
  }
  registerBleClient(c as unknown as BleClientLike)
  return c
}
const unregister = () => registerBleClient(undefined as unknown as BleClientLike)

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks(); motion.calls = 0; motion.removed = 0; motion.resolvers = []
  useSettings.getState().resetAll(); usePractice.getState().stop(); usePractice.getState().clearSession(); useHead.getState().clear(); unregister()
})
afterEach(() => { usePractice.getState().stop(); unregister() })

describe('review: SwingTracker', () => {
  it('H1 reset() during a swing leaves the tracker able to become ready again', () => {
    const t = new SwingTracker()
    const sw = simulateSwing({})
    let i = 0
    for (; i < sw.length; i++) { t.push(sw[i].acc, sw[i].gyro, DT); if (t.state === 'swinging') break }
    expect(t.state).toBe('swinging')
    t.reset()
    const ev: string[] = []
    for (let k = 0; k < 600; k++) for (const e of t.push([0, 0, 1], [0, 0, 0], DT)) ev.push(e.type)
    expect(ev).toContain('ready')
  })
})

describe('review: Baseline', () => {
  it('M1 baselineSwings above 5 can never become ready', () => {
    useSettings.getState().set('baselineSwings', 8)
    const b = new Baseline()
    for (let i = 0; i < 20; i++) b.add({ impactMs: 1, backCm: 10, backPeakMs: 0.5 } as never)
    expect(b.ready).toBe(true)
  })
})

describe('review: history', () => {
  it('H2 an old-shape saved record must not crash commonestFault or the render maths', () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([{ id: 1, swings: 3 }]))
    const [r] = loadHistory()
    expect(r).toBeDefined()
    expect(() => commonestFault(r)).not.toThrow()
    expect(() => (r.meanImpactMs as number).toFixed(2)).not.toThrow()
  })
})

describe('review: Metronome', () => {
  it('M2 a long pause in the timer must not release a burst of catch-up ticks', () => {
    vi.useFakeTimers()
    let now = 0
    const ticks: number[] = []
    const m = new Metronome({ now: () => now, tick: (at) => ticks.push(at) })
    m.start(700)
    ticks.length = 0
    now = 60 // timers throttled for a minute while the audio clock ran on
    vi.advanceTimersByTime(25)
    m.stop(); vi.useRealTimers()
    expect(ticks.length).toBeLessThanOrEqual(1)
  })
  it('L1 a zero or NaN gap must not hang or go silent', () => {
    vi.useFakeTimers()
    const m = new Metronome({ now: () => 0, tick: () => {} })
    m.start(700)
    m.setInterval(Number.NaN)
    expect(() => vi.advanceTimersByTime(100)).not.toThrow()
    m.stop(); vi.useRealTimers()
    // after NaN the metronome should have rejected the value; gapS is private so probe by ticking
    const ticks: number[] = []
    vi.useFakeTimers(); let now = 0
    const m2 = new Metronome({ now: () => now, tick: (a) => ticks.push(a) })
    m2.start(700); m2.setInterval(Number.NaN); now = 5; vi.advanceTimersByTime(25); m2.stop(); vi.useRealTimers()
    expect(ticks.filter((x) => Number.isNaN(x)).length).toBe(0)
    expect(ticks.length).toBeGreaterThan(1)
  })
})

describe('review: practice store lifecycle', () => {
  it('H3 two quick Start presses with Bluetooth leave one subscription and one picker', async () => {
    const c = fakeClient({}, 20)
    const p = usePractice.getState()
    const a = p.start(); const b = p.start()
    await Promise.all([a, b])
    expect(c.requestDevice).toHaveBeenCalledTimes(1)
    // one listener only: a good swing must count once
    for (const s of simulateSwing({ backCm: 21, followCm: 20 })) useHead.getState().simFeed([s]) // ignored on ble source, so feed bytes instead
    const bytes = simulateSwing({ backCm: 21, followCm: 20, leadS: 1.2 }).map((s) => encodeSample(s))
    const onData = (c.startNotifications as unknown as Mock).mock.calls[0]?.[3] as ((v: DataView) => void) | undefined
    expect(onData).toBeDefined()
    for (const b of bytes) onData!(new DataView(b.buffer))
    await wait(0)
    expect(usePractice.getState().swings).toBeLessThanOrEqual(1)
  })

  it('H4 Stop pressed while Start is still connecting must win', async () => {
    fakeClient({}, 30)
    const p = usePractice.getState()
    const a = p.start()
    p.stop()
    await a
    expect(usePractice.getState().running).toBe(false)
  })

  it('H5 a failed BLE start must release the GATT connection', async () => {
    const c = fakeClient({ startNotifications: vi.fn(async () => { throw new Error('notify failed') }) })
    await useHead.getState().connect()
    expect(useHead.getState().source).toBe('none')
    expect(c.disconnect).toHaveBeenCalled()
  })

  it('H6 the BLE link reports an unexpected disconnect to the store', async () => {
    const c = fakeClient()
    await useHead.getState().connect()
    expect(useHead.getState().source).toBe('ble')
    expect(typeof (c.connect as unknown as Mock).mock.calls[0][1]).toBe('function')
  })

  it('M3 disconnect() while practising must stop or flag the session', async () => {
    fakeClient()
    await usePractice.getState().start()
    expect(usePractice.getState().running).toBe(true)
    await useHead.getState().disconnect()
    expect(usePractice.getState().running).toBe(false)
  })

  it('M4 the tap reference must not survive a head sensor disconnect', async () => {
    fakeClient()
    await useHead.getState().connect()
    reference.capture(12)
    await useHead.getState().disconnect()
    expect(reference.captured).toBe(false)
  })

  it('M5 wake lock requested just before Stop is released', async () => {
    const release = vi.fn(async () => {})
    let resolve!: (v: unknown) => void
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => new Promise((r) => { resolve = r }) } })
    await usePractice.getState().start()
    usePractice.getState().stop()
    resolve({ release })
    await wait(0)
    expect(release).toHaveBeenCalled()
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined })
  })
})

describe('review: scoring state machine', () => {
  const learn = () => { for (let i = 0; i < 3; i++) useHead.getState().simFeed(simulateSwing({ backCm: 21, followCm: 20 })) }
  it('M6 switching ball mode between impact and end must not count a swing twice', async () => {
    await usePractice.getState().start()
    usePractice.getState().setBall(true)
    const sw = simulateSwing({ backCm: 21, followCm: 20 })
    let i = 0
    for (; i < sw.length && usePractice.getState().swings === 0; i++) useHead.getState().simFeed([sw[i]])
    expect(usePractice.getState().swings).toBe(1)
    usePractice.getState().setBall(false)
    useHead.getState().simFeed(sw.slice(i))
    useHead.getState().simFeed(simulateSwing({ leadS: 0.8, backCm: 1 }).slice(0, 200))
    expect(usePractice.getState().swings).toBe(1)
  })
  it('M7 an audio failure while alerting must not lose the swing or throw into the BLE callback', async () => {
    await usePractice.getState().start()
    learn()
    ;(playAlert as unknown as ReturnType<typeof vi.fn>).mockImplementation(() => { throw new Error('InvalidStateError') })
    const before = usePractice.getState().swings
    expect(() => useHead.getState().simFeed(simulateSwing({ backCm: 21, followCm: 20, twistDeg: 3 }))).not.toThrow()
    expect(usePractice.getState().swings).toBe(before + 1)
  })
  it('L2 a throwing listener must not starve the head tracker', async () => {
    useHead.getState().simStill(0.5)
    const off = useHead.getState().subscribe(() => { throw new Error('boom') })
    expect(() => useHead.getState().simStill(0.1)).not.toThrow()
    off()
  })
})

describe('review: ladder after settings change', () => {
  it('L3 rung beyond the new rung count is clamped', () => {
    useSettings.getState().set('ladderRungs', 6)
    let st = newLadder(); st = { ...st, rung: 5 }
    useSettings.getState().set('ladderRungs', 3)
    const r = ladderStep(st, 99)
    expect(r.state.rung).toBeLessThan(3)
  })
})

describe('review: settings load', () => {
  it('L4 persisted values that break an ordering rule are repaired on load', async () => {
    localStorage.setItem('putterlab.settings.v1', JSON.stringify({ alignGoodDeg: 1.9, alignTolDeg: 0.2 }))
    vi.resetModules()
    const { useSettings: s } = await import('../settings/store')
    const g = s.getState().value('alignGoodDeg'), t = s.getState().value('alignTolDeg')
    expect(g).toBeLessThan(t)
  })
})

describe('review: align store', () => {
  it('H7 two Start presses leave one phone motion listener', async () => {
    const a = useAlign.getState().start(); const b = useAlign.getState().start()
    motion.resolvers.forEach((r) => r()); await Promise.all([a, b])
    useAlign.getState().stop()
    expect(motion.calls - motion.removed).toBe(0)
  })
  it('H8 Stop pressed while permission is pending removes the listener', async () => {
    const a = useAlign.getState().start()
    useAlign.getState().stop()
    motion.resolvers.forEach((r) => r()); await a
    expect(motion.removed).toBe(1)
    expect(useAlign.getState().listening).toBe(false)
  })
})

describe('review: parser', () => {
  it('L5 the parser carries no timing, so the head store measures the packet rate instead', () => {
    const st = useHead.getState()
    expect(st).toHaveProperty('rateHz')
    expect(st).toHaveProperty('lowRate')
  })
})

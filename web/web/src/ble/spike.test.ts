import { describe, expect, it } from 'vitest'
import raw from '../fixtures/raw-captures.json'
import type { Capture } from '../local/analyse'
import { SimLink, scheduleNotifications } from './SimLink'
import { WitMotionParser, encodeSample } from './witmotion'
import { runSpike } from './spike'

const cap = (raw.captures as unknown as Capture[])[2]
const instant = () => Promise.resolve()
function run(faults: Parameters<typeof scheduleNotifications>[1], seed = 1) {
  let now = 0
  const link = new SimLink('head', scheduleNotifications(cap, faults, seed), { onTick: (at) => { now = at } })
  return runSpike([link], { durationS: 4, clock: () => now, sleep: instant })
}

describe('WitMotion parser', () => {
  const s = { acc: [0.01, -0.02, 1.0] as [number, number, number], gyro: [10, -20, 30] as [number, number, number] }
  it('round-trips a packet to within quantisation', () => {
    const p = new WitMotionParser()
    const out = [...p.feed(encodeSample(s)), ...p.feed(encodeSample(s)), ...p.flush()]
    expect(out).toHaveLength(2)
    expect(out[0].acc[2]).toBeCloseTo(1.0, 3)
    expect(out[0].gyro[1]).toBeCloseTo(-20, 1)
  })
  it('reassembles a packet split across notifications', () => {
    const p = new WitMotionParser()
    const b = new Uint8Array([...encodeSample(s), ...encodeSample(s), ...encodeSample(s)])
    const out = [...p.feed(b.slice(0, 13)), ...p.feed(b.slice(13, 41)), ...p.feed(b.slice(41)), ...p.flush()]
    expect(out).toHaveLength(3)
    expect(p.stats.skippedBytes).toBe(0)
  })
  it('skips junk and counts it', () => {
    const p = new WitMotionParser()
    const out = [...p.feed(new Uint8Array([1, 2, 3, ...encodeSample(s), ...encodeSample(s)])), ...p.flush()]
    expect(out).toHaveLength(2)
    expect(p.stats.skippedBytes).toBe(3)
  })
  it('ignores a false header inside data', () => {
    const p = new WitMotionParser()
    const bad = encodeSample(s)
    bad[9] = 0x55; bad[10] = 0x61
    const out = [...p.feed(new Uint8Array([...bad, ...encodeSample(s), ...encodeSample(s)])), ...p.flush()]
    expect(out).toHaveLength(3)
  })
})

describe('BLE timing spike on simulated sensors', () => {
  it('a clean link passes and the recorded stroke analyses', async () => {
    const r = await run({})
    expect(r.reports[0]!.verdict).toBe('pass')
    expect(r.reports[0]!.measuredRateHz).toBeGreaterThan(195)
    expect(r.reports[0]!.measuredRateHz).toBeLessThan(205)
    expect(r.reports[0]!.samplesPerNotification.max).toBeGreaterThan(1)
    expect(r.stroke).toBeDefined()
    expect(r.stroke!.quality.valid).toBe(true)
  })

  it('stalls show up as long gaps and a failing verdict', async () => {
    const r = await run({ stallProb: 0.15, stallEvents: [6, 14] }, 5)
    const rep = r.reports[0]!
    expect(rep.gapMs.max).toBeGreaterThan(60)
    expect(rep.verdict).not.toBe('pass')
  })

  it('lost samples are counted', async () => {
    const r = await run({ lossProb: 0.02 }, 3)
    const lost = r.reports[0]!.checks.find((c) => c.name === 'Lost samples')!
    expect(lost.value).toBeGreaterThan(0)
  })

  it('packets split across notifications are reassembled with no loss', async () => {
    const r = await run({ splitPackets: true })
    expect(r.reports[0]!.samples).toBeGreaterThan(600)
    expect(r.reports[0]!.checks.find((c) => c.name === 'Bytes skipped by the parser')!.verdict).toBe('pass')
  })

  it('reports nothing useful for a link that sends nothing', async () => {
    const r = await runSpike([new SimLink('head', [], { onTick: () => {} })], { durationS: 0.5, clock: () => 0, sleep: instant })
    expect(r.reports[0]).toBeNull()
    expect(r.verdict).toBe('pass')
  })
})

describe('two sensors timed together', () => {
  const gcap = (raw.captures as unknown as (Capture & { grip: Capture })[])[2].grip
  async function run2(o: { gripFaults?: Parameters<typeof scheduleNotifications>[1]; grip?: Capture; head?: Capture } = {}) {
    let now = 0
    const tick = (at: number) => { now = at }
    const head = new SimLink('head', scheduleNotifications(o.head ?? cap, {}, 1), { onTick: tick })
    const grip = new SimLink('grip', scheduleNotifications(o.grip ?? gcap, o.gripFaults ?? {}, 2), { onTick: tick })
    return runSpike([head, grip], { durationS: 4, clock: () => now, sleep: instant })
  }

  it('a clean pair aligns, passes and gives the hands metrics', async () => {
    const r = await run2()
    expect(r.pair!.aligned).toBe(true)
    expect(Math.abs(r.pair!.lagMs!)).toBeLessThan(4)
    expect(r.pair!.verdict).toBe('pass')
    expect(r.stroke!.metrics.handle_head_ratio).toBeGreaterThan(0.2)
    expect(r.stroke!.metrics.handle_head_ratio).toBeLessThan(0.6)
    expect(r.stroke!.flags.map((f) => f.code)).not.toContain('grip_sync')
  })

  it('measures a late grip sensor, fails it, and still analyses correctly', async () => {
    const clean = await run2()
    const late = await run2({ gripFaults: { delayS: 0.025 } })
    expect(late.pair!.lagMs!).toBeGreaterThan(21)
    expect(late.pair!.lagMs!).toBeLessThan(29)
    expect(late.pair!.verdict).toBe('fail')
    expect(late.verdict).toBe('fail')
    expect(Math.abs(late.stroke!.metrics.handle_head_ratio - clean.stroke!.metrics.handle_head_ratio)).toBeLessThan(0.05)
  })

  it('warns on a small offset', async () => {
    const r = await run2({ gripFaults: { delayS: 0.008 } })
    expect(r.pair!.lagMs!).toBeGreaterThan(5)
    expect(r.pair!.verdict).toBe('warn')
  })

  it('flags sensors running at different rates', async () => {
    const stretched = { ...gcap, hostT: gcap.hostT.map((t) => t * 1.02) }
    const r = await run2({ grip: stretched })
    expect(r.pair!.rateDiffPct).toBeGreaterThan(1)
    expect(r.pair!.checks.find((c) => c.name.startsWith('Sample rate difference'))!.verdict).toBe('fail')
    expect(r.pair!.verdict).toBe('fail')
  })

  it('tells you to record longer to see small rate differences', async () => {
    const r = await run2()
    expect(r.pair!.notes.join(' ')).toMatch(/Record at least 10 s/)
  })

  it('says so when there is no stroke to align on', async () => {
    const still = (c: Capture): Capture => ({ ...c, hostT: c.hostT.slice(0, 220), acc: c.acc.slice(0, 220), gyro: c.gyro.slice(0, 220) })
    const r = await run2({ head: still(cap), grip: still(gcap) })
    expect(r.pair!.aligned).toBe(false)
    expect(r.pair!.lagMs).toBeNull()
    expect(r.pair!.notes.join(' ')).toMatch(/No stroke to align on/)
    expect(r.pair!.checks).toHaveLength(1)
  })

  it('has no pair report for one sensor, or when one sends nothing', async () => {
    expect((await run({})).pair).toBeNull()
    let now = 0
    const r = await runSpike([new SimLink('head', scheduleNotifications(cap, {}, 1), { onTick: (a) => { now = a } }), new SimLink('grip', [], { onTick: () => {} })], { durationS: 4, clock: () => now, sleep: instant })
    expect(r.pair).toBeNull()
  })
})

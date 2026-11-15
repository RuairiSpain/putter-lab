/** The head sensor as a live face angle. Source is a real BLE link or a simulated putter. */
import { create } from 'zustand'
import { HeadTracker } from '../lib/headYaw'
import { reference, setHeadYaw } from './alignStore'
import { WitMotionParser } from '../ble/witmotion'
import { nativeBleAvailable, pickNative, pickWebBluetooth, webBluetoothAvailable } from '../ble/links'
import type { BleLink } from '../ble/transport'
import type { Band } from '../lib/alignRef'
import { RateMeter } from '../lib/rateMeter'
import { log } from '../lib/log'

export type HeadSource = 'none' | 'ble' | 'sim'
const SIM_RATE_HZ = 200
const SIM_DT = 1 / SIM_RATE_HZ
/** Below this packet rate the integration is too coarse to trust. */
export const MIN_RATE_HZ = 150

type V3 = [number, number, number]
export type SampleListener = (acc: V3, gyro: V3, dt: number) => void

interface HeadStoreState {
  source: HeadSource
  status: string
  connecting: boolean
  ready: boolean
  yawDeg: number
  still: boolean
  delta: number | null
  band: Band
  /** Measured packet rate of a Bluetooth sensor, or null until known. */
  rateHz: number | null
  /** True when the measured rate is below the minimum. Scoring is refused. */
  lowRate: boolean
  connect(): Promise<void>
  disconnect(): Promise<void>
  /** Simulated putter: sits still for `stillS`. */
  simStill(stillS: number): void
  /** Simulated putter: turns by `deg` (positive left) over `turnS`, then sits still for `stillS`. */
  simTurn(deg: number, turnS?: number, stillS?: number): void
  clear(): void
  /** Receive every sample, from Bluetooth or the simulator. Returns the way to stop. */
  subscribe(fn: SampleListener): () => void
  /** Simulated putter: feed ready-made samples. */
  simFeed(samples: { acc: V3; gyro: V3 }[]): void
}

const tracker = new HeadTracker()
let parser = new WitMotionParser()
let link: BleLink | null = null
let clock = 0
let gen = 0
const meter = new RateMeter()
let dt = SIM_DT
let lastRateSet = 0
let lastRateLog = 0
const UP: V3 = [0, 0, 1]
const listeners = new Set<SampleListener>()

export const useHead = create<HeadStoreState>((set, get) => {
  const step = (acc: V3, gyro: V3) => {
    for (const fn of listeners) {
      // One failing listener must not starve the others or the tracker, or the error escape into the Bluetooth callback.
      try { fn(acc, gyro, dt) } catch (e) { log.error('head', 'listener failed', { err: e instanceof Error ? e : String(e) }) }
    }
    const s = tracker.push(acc, gyro, dt)
    clock += dt
    const r = s.ready ? reference.check(s.yawDeg, clock, s.still) : { delta: null, band: 'out' as Band }
    set({ ready: s.ready, yawDeg: s.yawDeg, still: s.still, delta: r.delta, band: r.band })
  }
  const simSteps = (rateDps: number, seconds: number) => {
    const n = Math.round(seconds * SIM_RATE_HZ)
    for (let i = 0; i < n; i++) step(UP, [0, 0, rateDps])
  }
  const reset = () => { tracker.reset(); clock = 0; dt = SIM_DT; meter.reset(); reference.clear() }
  const drop = async () => {
    const l = link
    link = null
    try { await l?.stop() } catch (e) { log.debug('head', 'link stop failed', { err: e instanceof Error ? e : String(e) }) }
  }
  const idle = { source: 'none' as HeadSource, ready: false, yawDeg: 0, still: false, delta: null, band: 'out' as Band, rateHz: null, lowRate: false, connecting: false }

  return {
    ...idle, status: 'No head sensor connected.',
    async connect() {
      if (get().connecting) return
      const mine = ++gen
      set({ connecting: true })
      let started: BleLink | null = null
      try {
        if (get().source === 'sim') get().clear()
        const pick = nativeBleAvailable() ? pickNative : webBluetoothAvailable() ? pickWebBluetooth : null
        if (!pick) { set({ connecting: false, status: 'Bluetooth is not available here. Use the simulated putter.' }); log.info('head', 'no bluetooth'); return }
        set({ status: 'Choose the head sensor.' })
        const t0 = performance.now()
        started = await pick('Head', true)
        if (mine !== gen) { await started.stop().catch(() => {}); return }
        link = started
        parser = new WitMotionParser()
        reset()
        await started.start((bytes) => {
          if (link !== started) return
          const samples = parser.feed(bytes)
          const now = performance.now()
          meter.add(samples.length, now)
          const hz = meter.rateHz()
          if (hz !== null) {
            dt = 1 / Math.min(400, Math.max(20, hz))
            if (now - lastRateSet > 1000) { lastRateSet = now; const low = hz < MIN_RATE_HZ; if (low !== get().lowRate || get().rateHz === null) set({ rateHz: Math.round(hz), lowRate: low }) }
            if (now - lastRateLog > 5000) { lastRateLog = now; log.info('ble', 'rate', { hz, ...parser.stats }) }
          }
          for (const s of samples) step(s.acc, s.gyro)
        }, (why) => {
          if (link !== started) return
          link = null
          reset()
          log.warn('head', 'sensor lost', { why })
          set({ ...idle, status: 'Sensor lost. Move the putter close and connect again.' })
        })
        if (mine !== gen) { await drop(); return }
        log.info('head', 'connected', { label: started.label, ms: Math.round(performance.now() - t0) })
        set({ source: 'ble', connecting: false, status: 'Connected. Rest the putter still to start.' })
      } catch (e) {
        log.error('head', 'connect failed', { err: e instanceof Error ? e : String(e) })
        if (started) { link = started; await drop() }
        else link = null
        set({ ...idle, status: e instanceof Error ? `Could not connect: ${e.message}` : 'Could not connect.' })
      } finally {
        if (mine === gen) set({ connecting: false })
      }
    },
    async disconnect() {
      gen++
      await drop()
      reset()
      log.info('head', 'disconnected')
      set({ ...idle, status: 'No head sensor connected.' })
    },
    simStill(stillS) {
      if (get().source === 'ble') return
      if (get().source === 'none') { reset(); set({ source: 'sim', status: 'Simulated putter.' }) }
      simSteps(0, stillS)
    },
    simTurn(deg, turnS = 0.4, stillS = 0.8) {
      get().simStill(0)
      if (get().source !== 'sim') return
      simSteps(deg / turnS, turnS)
      simSteps(0, stillS)
    },
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn) } },
    simFeed(samples) {
      if (get().source === 'ble') return
      if (get().source === 'none') { reset(); set({ source: 'sim', status: 'Simulated putter.' }) }
      for (const x of samples) step(x.acc, x.gyro)
    },
    clear() {
      reset()
      set({ ...idle, status: 'No head sensor connected.' })
    },
  }
})
setHeadYaw(() => { const h = useHead.getState(); return h.source === 'none' ? 0 : h.ready ? h.yawDeg : null })

/** Replays a Capture as BLE notifications with connection-event batching and faults. For tests and the desktop demo. */
import type { Capture } from '../local/analyse'
import type { BleLink } from './transport'
import { encodeSample } from './witmotion'

export interface SimFaults { stallProb?: number; stallEvents?: [number, number]; lossProb?: number; splitPackets?: boolean; /** Seconds this sensor's data arrives later than it was measured. Models a second sensor started late. */ delayS?: number }

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface SimNotification { at: number; bytes: Uint8Array }

/**
 * Build the notification schedule. Packets are delivered at connection events. A stalled event delays itself and
 * everything behind it, so packets arrive in a late burst. Several packets share each notification up to the MTU.
 */
export function scheduleNotifications(cap: Capture, faults: SimFaults = {}, seed = 1, connIntervalS = 0.015, mtu = 244): SimNotification[] {
  const rnd = mulberry32(seed)
  const t0 = cap.hostT[0]
  const phase = rnd() * connIntervalS
  const events = new Map<number, number[]>()
  const shift = new Map<number, number>()
  const perPacket = Math.max(1, Math.floor((mtu - 3) / 20))
  for (let i = 0; i < cap.hostT.length; i++) {
    if (faults.lossProb && rnd() < faults.lossProb) continue
    const ev0 = Math.ceil((cap.hostT[i] - t0 + 0.002 + 0.002 * rnd() - phase) / connIntervalS)
    if (!shift.has(ev0)) shift.set(ev0, faults.stallProb && rnd() < faults.stallProb ? Math.floor((faults.stallEvents?.[0] ?? 3) + rnd() * ((faults.stallEvents?.[1] ?? 12) - (faults.stallEvents?.[0] ?? 3))) : 0)
    const ev = ev0 + (shift.get(ev0) ?? 0)
    events.set(ev, [...(events.get(ev) ?? []), i])
  }
  const out: SimNotification[] = []
  let last = -Infinity
  for (const ev of [...events.keys()].sort((a, b) => a - b)) {
    const idx = events.get(ev)!
    const at = Math.max(last, ev * connIntervalS + phase + (faults.delayS ?? 0))
    last = at
    for (let k = 0; k < idx.length; k += perPacket) {
      const bytes = new Uint8Array(Math.min(perPacket, idx.length - k) * 20)
      idx.slice(k, k + perPacket).forEach((i, j) => bytes.set(encodeSample({ acc: cap.acc[i] as [number, number, number], gyro: cap.gyro[i] as [number, number, number] }), j * 20))
      out.push({ at, bytes })
    }
  }
  if (faults.splitPackets) {
    // Cut every other notification in two inside a packet, as a small MTU would.
    return out.flatMap((n, i) => (i % 2 ? [{ at: n.at, bytes: n.bytes.slice(0, 7) }, { at: n.at, bytes: n.bytes.slice(7) }] : [n]))
  }
  return out
}

/**
 * Delivers the schedule. By default it uses timers, `speed` 1 being real time. With `onTick` it delivers everything
 * at once, calling onTick(at) before each notification so a virtual clock can follow. Tests use that.
 */
export class SimLink implements BleLink {
  readonly label: string
  private timers: ReturnType<typeof setTimeout>[] = []
  private schedule: SimNotification[]
  private speed: number
  private onTick?: (at: number) => void
  constructor(label: string, schedule: SimNotification[], opts: { speed?: number; onTick?: (at: number) => void } = {}) {
    this.label = label
    this.schedule = schedule
    this.speed = opts.speed ?? 1
    this.onTick = opts.onTick
  }
  async start(onData: (b: Uint8Array) => void): Promise<void> {
    if (this.onTick) {
      for (const n of this.schedule) { this.onTick(n.at); onData(n.bytes) }
      return
    }
    for (const n of this.schedule) this.timers.push(setTimeout(() => onData(n.bytes), (1000 * n.at) / this.speed))
  }
  async stop(): Promise<void> {
    this.timers.forEach(clearTimeout)
    this.timers = []
  }
}

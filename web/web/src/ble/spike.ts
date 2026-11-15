import { analyseCapture, type Capture, type StrokeResult } from '../local/analyse'
import { defaultConfig } from '../local/config'
import { pairReport, type PairReport } from './pairSync'
import { LagMonitor, SensorRecorder } from './recorder'
import { overallVerdict, sensorReport, type SensorReport, type Verdict } from './timingReport'
import type { BleLink, Clock } from './transport'

export interface SpikeResult {
  reports: (SensorReport | null)[]
  verdict: Verdict
  /** Head and grip against each other. Null unless two sensors recorded enough samples. */
  pair: PairReport | null
  captures: Capture[]
  uiLagMs: number[]
  stroke?: StrokeResult
  strokeError?: string
  /** Everything needed to re-analyse offline. */
  log: unknown
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * Connect, record for a fixed time, then report. On a device leave `sleep` alone. Tests pass a virtual clock and
 * an instant sleep together with a SimLink that has onTick.
 */
export async function runSpike(links: BleLink[], o: { durationS: number; clock: Clock; sleep?: (ms: number) => Promise<void>; nominalHz?: number; distanceM?: number }): Promise<SpikeResult> {
  const recs = links.map((l) => new SensorRecorder(l, o.clock))
  const lag = new LagMonitor()
  recs.forEach((r) => r.start()) // recording is on before subscribing, so no early notification is dropped
  await Promise.all(recs.map((r) => r.open()))
  lag.start()
  await (o.sleep ?? realSleep)(1000 * o.durationS)
  lag.stop()
  recs.forEach((r) => r.stop())
  await Promise.all(recs.map((r) => r.close()))
  const reports = recs.map((r) => sensorReport({ label: r.label, hostT: r.hostT, notifications: r.notifications, nominalHz: o.nominalHz ?? 200, skippedBytes: r.stats.skippedBytes, uiLagMs: lag.lags }))
  const captures = recs.map((r) => r.toCapture())
  const pair = recs.length >= 2 ? pairReport({ hostT: recs[0].hostT, gyro: recs[0].samples.map((s) => s.gyro) }, { hostT: recs[1].hostT, gyro: recs[1].samples.map((s) => s.gyro) }, o.nominalHz ?? 200) : null
  let stroke: StrokeResult | undefined, strokeError: string | undefined
  try {
    const grip = captures[1]?.hostT.length > 160 ? captures[1] : undefined
    if (captures[0]?.hostT.length > 160) stroke = analyseCapture({ ...captures[0], grip }, defaultConfig({ distanceM: o.distanceM ?? 2 }))
  } catch (e) {
    strokeError = e instanceof Error ? e.message : String(e)
  }
  return {
    reports, pair, verdict: overallVerdict([...reports, ...(pair ? [{ verdict: pair.verdict } as SensorReport] : [])]), captures, uiLagMs: lag.lags, stroke, strokeError,
    log: { when: new Date().toISOString(), userAgent: typeof navigator === 'undefined' ? '' : navigator.userAgent, reports, pair, sensors: recs.map((r) => ({ label: r.label, notifications: r.notifications, parser: r.stats, hostT: r.hostT.map((t) => +t.toFixed(5)), acc: r.samples.map((x) => x.acc), gyro: r.samples.map((x) => x.gyro) })) },
  }
}

/** Turns a recording into the numbers that decide whether BLE timing is good enough. */
import { percentile } from '../local/numeric'
import { reconstructTimes } from '../local/timebase'
import { tv } from '../settings/tuning'
import type { NotificationLog } from './recorder'

export type Verdict = 'pass' | 'warn' | 'fail'

/** Pass limits. Chosen so that a stroke (about 1 s) is analysed with under 2 ms of timing error and no gaps. */
const pair = (warn: string, fail: string) => ({ get warn() { return tv(warn) }, get fail() { return tv(fail) } })

/** Read from the settings each time, so a change applies to the next report. Defaults are in settings/schema.ts. */
export const LIMITS = {
  rateErrorPct: pair('bleRateWarn', 'bleRateFail'),
  maxGapMs: pair('bleGapWarn', 'bleGapFail'),
  // Delay up to one connection interval (7.5 to 30 ms) is normal. The envelope fit removes it. Larger values mean stalls.
  jitterP95Ms: pair('bleJitterWarn', 'bleJitterFail'),
  lostSamples: pair('bleLostWarn', 'bleLostFail'),
  uiLagP99Ms: pair('bleLagWarn', 'bleLagFail'),
  skippedBytes: pair('bleSkipWarn', 'bleSkipFail'),
}

export interface Check { name: string; value: number; unit: string; verdict: Verdict; limit: string }

export interface SensorReport {
  label: string
  durationS: number
  samples: number
  notifications: number
  measuredRateHz: number
  samplesPerNotification: { p50: number; p95: number; max: number }
  gapMs: { p50: number; p95: number; max: number }
  jitterP95Ms: number
  maxDelayMs: number
  lostSamples: number
  notes: string[]
  checks: Check[]
  verdict: Verdict
}

const rank: Record<Verdict, number> = { pass: 0, warn: 1, fail: 2 }
const worst = (v: Verdict[]): Verdict => v.reduce((a, b) => (rank[b] > rank[a] ? b : a), 'pass' as Verdict)
const judge = (value: number, lim: { warn: number; fail: number }): Verdict => (value >= lim.fail ? 'fail' : value >= lim.warn ? 'warn' : 'pass')

export function sensorReport(args: {
  label: string
  hostT: number[]
  notifications: NotificationLog[]
  nominalHz: number
  skippedBytes: number
  uiLagMs?: number[]
}): SensorReport | null {
  const { hostT, notifications, nominalHz } = args
  if (hostT.length < 160) return null // the envelope fit needs at least 8 blocks of 20
  const fit = reconstructTimes(hostT, nominalHz)
  const durationS = hostT[hostT.length - 1] - hostT[0]
  const gaps = notifications.slice(1).map((n, i) => 1e3 * (n.t - notifications[i].t))
  const per = notifications.map((n) => n.samples)
  const rateErr = (100 * Math.abs(fit.rateHz - nominalHz)) / nominalHz
  const maxGap = gaps.length ? Math.max(...gaps) : 0
  const lag99 = args.uiLagMs?.length ? percentile(args.uiLagMs, 99) : 0
  const checks: Check[] = [
    { name: 'Sample rate error', value: rateErr, unit: '%', verdict: judge(rateErr, LIMITS.rateErrorPct), limit: `warn ${LIMITS.rateErrorPct.warn}, fail ${LIMITS.rateErrorPct.fail}` },
    { name: 'Longest gap between notifications', value: maxGap, unit: 'ms', verdict: judge(maxGap, LIMITS.maxGapMs), limit: `warn ${LIMITS.maxGapMs.warn}, fail ${LIMITS.maxGapMs.fail}` },
    { name: 'Arrival jitter, 95th percentile', value: fit.jitterP95Ms, unit: 'ms', verdict: judge(fit.jitterP95Ms, LIMITS.jitterP95Ms), limit: `warn ${LIMITS.jitterP95Ms.warn}, fail ${LIMITS.jitterP95Ms.fail}` },
    { name: 'Lost samples', value: fit.nLost, unit: '', verdict: judge(fit.nLost, LIMITS.lostSamples), limit: `warn ${LIMITS.lostSamples.warn}, fail ${LIMITS.lostSamples.fail}` },
    { name: 'Bytes skipped by the parser', value: args.skippedBytes, unit: 'B', verdict: judge(args.skippedBytes, LIMITS.skippedBytes), limit: `warn ${LIMITS.skippedBytes.warn}, fail ${LIMITS.skippedBytes.fail}` },
  ]
  if (args.uiLagMs?.length) checks.push({ name: 'UI thread lag, 99th percentile', value: lag99, unit: 'ms', verdict: judge(lag99, LIMITS.uiLagP99Ms), limit: `warn ${LIMITS.uiLagP99Ms.warn}, fail ${LIMITS.uiLagP99Ms.fail}` })
  return {
    label: args.label, durationS, samples: hostT.length, notifications: notifications.length,
    measuredRateHz: fit.rateHz,
    samplesPerNotification: { p50: percentile(per, 50), p95: percentile(per, 95), max: Math.max(...per) },
    gapMs: { p50: gaps.length ? percentile(gaps, 50) : 0, p95: gaps.length ? percentile(gaps, 95) : 0, max: maxGap },
    jitterP95Ms: fit.jitterP95Ms, maxDelayMs: fit.maxDelayMs, lostSamples: fit.nLost, notes: fit.notes,
    checks, verdict: worst(checks.map((c) => c.verdict)),
  }
}

export const overallVerdict = (r: (SensorReport | null)[]): Verdict => worst(r.filter((x): x is SensorReport => !!x).map((x) => x.verdict))

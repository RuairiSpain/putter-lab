/**
 * Timing of two sensors against each other. Each sensor has its own clock, so the only shared clock is the phone's
 * arrival time. The putter is rigid, so both gyros see the same rotation speed. Lining up the two rotation-speed
 * curves measures how far apart the two time bases really are.
 */
import { estimateLag, reconstructTimes } from '../local/timebase'
import { tv } from '../settings/tuning'
import type { Check, Verdict } from './timingReport'

/** Design choices. A 1 s stroke at 2 m/s moves the head 2 mm per millisecond, so 5 ms is about 1 cm of grip position error. */
export const PAIR_LIMITS = {
  rateDiffPct: { get warn() { return tv('pairRateWarn') }, get fail() { return tv('pairRateFail') } },
  lagMs: { get warn() { return tv('pairLagWarn') }, get fail() { return tv('pairLagFail') } },
}
/** Below this correlation the stroke has too little rotation to align on. Same threshold as the Python pipeline. */
export const MIN_CORRELATION_DEFAULT = 0.6
export const MIN_SAMPLES = 160
/** Worst-case connection interval. Arrival times are quantised to it, so a rate difference needs a long record to show. */
const CONN_INTERVAL_S = 0.03

export interface PairReport {
  rateDiffPct: number
  /** Measured sample rates of the two sensors, Hz. */
  rateHz: [number, number]
  /** Positive means the grip reads late against the head. Null when there was no stroke to align on. */
  lagMs: number | null
  correlation: number
  aligned: boolean
  notes: string[]
  checks: Check[]
  verdict: Verdict
}

const rank: Record<Verdict, number> = { pass: 0, warn: 1, fail: 2 }
const judge = (v: number, l: { warn: number; fail: number }): Verdict => (v >= l.fail ? 'fail' : v >= l.warn ? 'warn' : 'pass')

export function pairReport(a: { hostT: number[]; gyro: number[][] }, b: { hostT: number[]; gyro: number[][] }, nominalHz = 200): PairReport | null {
  if (a.hostT.length < MIN_SAMPLES || b.hostT.length < MIN_SAMPLES) return null
  const fa = reconstructTimes(a.hostT, nominalHz), fb = reconstructTimes(b.hostT, nominalHz)
  const rateDiffPct = (100 * Math.abs(fa.rateHz - fb.rateHz)) / nominalHz
  const { lagS, score } = estimateLag(fa.t, a.gyro, fb.t, b.gyro)
  const aligned = score >= tv('pairMinCorr')
  const checks: Check[] = [
    { name: 'Sample rate difference between sensors', value: rateDiffPct, unit: '%', verdict: judge(rateDiffPct, PAIR_LIMITS.rateDiffPct), limit: `warn ${PAIR_LIMITS.rateDiffPct.warn}, fail ${PAIR_LIMITS.rateDiffPct.fail}` },
  ]
  const notes: string[] = []
  const spanS = Math.max(a.hostT[a.hostT.length - 1] - a.hostT[0], b.hostT[b.hostT.length - 1] - b.hostT[0])
  const needS = Math.ceil(CONN_INTERVAL_S / (PAIR_LIMITS.rateDiffPct.warn / 100))
  if (spanS < needS) notes.push(`Record at least ${needS} s to resolve a rate difference of ${PAIR_LIMITS.rateDiffPct.warn}%. This run was ${spanS.toFixed(1)} s, so smaller differences may not show.`)
  if (aligned) {
    const lagMs = 1e3 * lagS
    checks.push({ name: 'Time offset between sensors', value: Math.abs(lagMs), unit: 'ms', verdict: judge(Math.abs(lagMs), PAIR_LIMITS.lagMs), limit: `warn ${PAIR_LIMITS.lagMs.warn}, fail ${PAIR_LIMITS.lagMs.fail}` })
    notes.push(`Grip reads ${Math.abs(lagMs).toFixed(1)} ms ${lagMs >= 0 ? 'late' : 'early'} against the head. Analysis removes this offset.`)
  } else {
    notes.push(`No stroke to align on (correlation ${score.toFixed(2)}, needs ${tv('pairMinCorr')}). Record again with a few strokes to measure the offset.`)
  }
  const verdict = checks.reduce<Verdict>((w, c) => (rank[c.verdict] > rank[w] ? c.verdict : w), 'pass')
  return { rateDiffPct, rateHz: [fa.rateHz, fb.rateHz], lagMs: aligned ? 1e3 * lagS : null, correlation: score, aligned, notes, checks, verdict }
}

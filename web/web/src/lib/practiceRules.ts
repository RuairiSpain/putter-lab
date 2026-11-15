/** Judges a practice swing against the tolerances and against the golfer's own recent swings. */
import { analyseFace } from './strokePath'
import { judgeArc, type SwingShape } from './arc'
import { deg } from '../local/numeric'
import { tv } from '../settings/tuning'
import { rollDistanceM } from './puttPlan'
import type { ImpactMetrics, SwingMetrics } from './swing'

/** Which sound plays. Three for the swing itself, one for the shape of the stroke. */
export type AlertSound = 'face' | 'tempo' | 'speed' | 'long' | 'short' | 'path'

export interface Fault {
  metric: 'face' | 'arc' | 'wobble' | 'tempo' | 'time' | 'speed' | 'long' | 'short' | 'backSpeed' | 'back' | 'follow' | 'height'
  sound: AlertSound
  /** What is wrong, in a few words. */
  label: string
  value: string
  range: string
}

const median = (a: number[]) => {
  if (!a.length) return 0
  const s = [...a].sort((x, y) => x - y)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** The golfer's own recent good swings. Targets exist once enough swings are in. */
export class Baseline {
  private rows: { impact: number; back: number; backSpeed: number }[] = []
  /** Enough rows to reach the target count, but never fewer than five. */
  private get keep(): number { return Math.max(5, Math.round(tv('baselineSwings'))) }

  get count(): number { return this.rows.length }
  get ready(): boolean { return this.rows.length >= tv('baselineSwings') }
  add(m: ImpactMetrics): void {
    this.rows.push({ impact: m.impactMs, back: m.backCm, backSpeed: m.backPeakMs })
    if (this.rows.length > this.keep) this.rows.shift()
  }
  reset(): void { this.rows = [] }
  target(k: 'impact' | 'back' | 'backSpeed'): number | null {
    return this.ready ? median(this.rows.map((r) => r[k])) : null
  }
}

/** A start-line error of this angle moves the ball this far off line at the hole. The limit keeps it inside the window. */
export function faceLimitDeg(distanceM: number): number {
  return deg(Math.atan(tv('faceWindowCm') / 100 / Math.max(distanceM, 0.1)))
}

const f1 = (x: number) => x.toFixed(1)
const f2 = (x: number) => x.toFixed(2)

export interface JudgeOptions { distanceM: number; metronomeMs: number | null; baseline: Baseline; /** The golfer's saved arc. No arc alert without it. */ shape?: SwingShape | null }

/** Speed, tempo and face twist. The only three judged with a ball in position. */
export function judgeImpact(m: ImpactMetrics, o: JudgeOptions): Fault[] {
  const out: Fault[] = []
  const lim = faceLimitDeg(o.distanceM)
  if (Math.abs(m.twistDeg) > lim) {
    out.push({ metric: 'face', sound: 'face', label: `Face turned ${m.twistDeg > 0 ? 'left' : 'right'}`, value: `${f1(Math.abs(m.twistDeg))}°`, range: `within ${f1(lim)}°` })
  }
  if (o.shape) {
    const v = judgeArc(m.topTwistDeg, o.shape, tv('arcTolDeg'))
    if (!v.ok) {
      out.push({ metric: 'arc', sound: 'path', label: v.flatter ? 'Arc flatter than yours' : 'Arc rounder than yours', value: `${f1(v.arcDeg)}°`, range: `${f1(o.shape.arcDeg)}° ± ${f1(tv('arcTolDeg'))}°` })
    }
  }
  const rt = tv('tempoRatio')
  const rtol = tv('tempoRatioTol')
  if (Math.abs(m.tempo - rt) > rtol) {
    out.push({ metric: 'tempo', sound: 'tempo', label: m.tempo > rt ? 'Forward swing too quick' : 'Forward swing too slow', value: `${f1(m.tempo)} : 1`, range: `${f1(rt)} ± ${f2(rtol)} : 1` })
  }
  if (o.metronomeMs) {
    const want = o.metronomeMs / 1000
    const tol = tv('tempoTimeTolPct') / 100
    if (Math.abs(m.backS - want) / want > tol) {
      out.push({ metric: 'time', sound: 'tempo', label: m.backS > want ? 'Backswing too slow' : 'Backswing too quick', value: `${f2(m.backS)} s`, range: `${f2(want)} s ± ${tv('tempoTimeTolPct')}%` })
    }
  }
  if (tv('distanceCheck') >= 0.5) {
    const roll = rollDistanceM(m.impactMs)
    const err = roll - o.distanceM
    const tol = tv('distanceTolM')
    // Half a millimetre of slack keeps an error of exactly the tolerance from being lost to rounding.
    if (Math.abs(err) >= tol - 0.0005) {
      out.push({ metric: err > 0 ? 'long' : 'short', sound: err > 0 ? 'long' : 'short', label: err > 0 ? 'Ball would finish long' : 'Ball would finish short', value: `${f1(roll)} m (${err > 0 ? '+' : ''}${f1(err)})`, range: `${f1(o.distanceM)} m ± ${f1(tol)}` })
    }
  }
  const t = tv('distanceCheck') >= 0.5 ? null : o.baseline.target('impact')
  if (t != null) {
    const tol = tv('speedTolPct') / 100
    if (Math.abs(m.impactMs - t) / t > tol) {
      out.push({ metric: 'speed', sound: 'speed', label: m.impactMs > t ? 'Too fast' : 'Too slow', value: `${f2(m.impactMs)} m/s`, range: `${f2(t)} m/s ± ${tv('speedTolPct')}%` })
    }
  }
  return out
}

/** The rest of the swing. Judged only with no ball. */
export function judgeStroke(m: SwingMetrics, o: JudgeOptions): Fault[] {
  const out: Fault[] = []
  const wob = analyseFace(m.trace ?? [], tv('faceWobbleDeg'))
  if (!wob.ok) {
    out.push({ metric: 'wobble', sound: 'face', label: `Face turned unevenly in the ${wob.phase === 'back' ? 'backswing' : 'forward swing'}`, value: `${f1(wob.maxDeg)}° off a smooth turn`, range: `within ${f1(tv('faceWobbleDeg'))}°` })
  }
  const tol = tv('backLenTolPct') / 100
  const tb = o.baseline.target('back')
  if (tb != null && Math.abs(m.backCm - tb) / tb > tol) {
    out.push({ metric: 'back', sound: 'path', label: m.backCm > tb ? 'Backswing too long' : 'Backswing too short', value: `${f1(m.backCm)} cm`, range: `${f1(tb)} cm ± ${tv('backLenTolPct')}%` })
  }
  const ts = o.baseline.target('backSpeed')
  if (ts != null && Math.abs(m.backPeakMs - ts) / ts > tv('speedTolPct') / 100) {
    out.push({ metric: 'backSpeed', sound: 'speed', label: m.backPeakMs > ts ? 'Backswing too fast' : 'Backswing too slow', value: `${f2(m.backPeakMs)} m/s`, range: `${f2(ts)} m/s ± ${tv('speedTolPct')}%` })
  }
  const r = m.backCm > 0 ? m.followCm / m.backCm : 0
  if (r < tv('followRatioMin') || r > tv('followRatioMax')) {
    out.push({ metric: 'follow', sound: 'path', label: r < tv('followRatioMin') ? 'Follow-through too short' : 'Follow-through too long', value: `${f1(m.followCm)} cm (${f2(r)} × back)`, range: `${f2(tv('followRatioMin'))} to ${f2(tv('followRatioMax'))} × back` })
  }
  if (m.vertCm > tv('vertMaxCm')) {
    out.push({ metric: 'height', sound: 'path', label: 'Head moved up and down', value: `${f1(m.vertCm)} cm`, range: `under ${f1(tv('vertMaxCm'))} cm` })
  }
  return out
}

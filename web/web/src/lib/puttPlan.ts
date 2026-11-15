/**
 * Aim and pace from the slope, as an estimate. The ball is rolled forward in time on a plane with the slope under
 * the phone. The model has a constant rolling resistance taken from the Stimp reading and the slope pull scaled by
 * the rolling factor (5/7 for a solid ball). Real greens vary along the putt, so treat the result as a starting point.
 */
import { FT, G } from '../local/config'
import { deg, rad } from '../local/numeric'
import { tv } from '../settings/tuning'

/** A slope measured at a distance from the ball along the line. */
export interface SlopePoint { xM: number; alongPct: number; crossPct: number }
export interface PlanIn {
  distanceM: number
  stimpFt: number
  alongPct: number
  crossPct: number
  /** Slopes measured along the line. The slope between points is interpolated and held flat beyond the ends. */
  profile?: SlopePoint[]
}
export interface Plan {
  feasible: boolean
  /** Positive means aim to the right of the hole. */
  aimRightDeg: number
  /** Where to aim, across the line at the hole. Positive is right. */
  offsetCm: number
  /** Ball speed at the start. */
  ballSpeedMs: number
  /** Flat-green distance that needs the same speed. */
  playsLikeM: number
  note: string
}

const DT = 0.003

interface Roll { yAtHole: number; xStop: number }

/** Pull along and across, in m/s², at a distance along the line. */
type PullAt = (x: number) => [number, number]

function roll(v: number, aim: number, dist: number, a: number, pull: PullAt): Roll {
  let x = 0, y = 0
  let vx = v * Math.cos(aim), vy = v * Math.sin(aim)
  let yAtHole = Number.NaN
  for (let i = 0; i < 6000; i++) {
    const sp = Math.hypot(vx, vy)
    if (sp < 0.01) return { yAtHole, xStop: x }
    const [gAlong, gCross] = pull(x)
    vx += (-a * vx / sp - gAlong) * DT
    vy += (-a * vy / sp + gCross) * DT
    const px = x
    x += vx * DT
    y += vy * DT
    if (Number.isNaN(yAtHole) && x >= dist) yAtHole = y - (vy * DT) * ((x - dist) / Math.max(1e-9, x - px))
  }
  return { yAtHole, xStop: Number.POSITIVE_INFINITY }
}

export function puttPlan(p: PlanIn): Plan {
  const fail = (note: string): Plan => ({ feasible: false, aimRightDeg: 0, offsetCm: 0, ballSpeedMs: 0, playsLikeM: 0, note })
  const a = tv('releaseSpeedMs') ** 2 / (2 * p.stimpFt * FT)
  const grav = (pctv: number) => tv('rollFactor') * G * (pctv / 100) / Math.sqrt(1 + (pctv / 100) ** 2)
  // Uphill slows the ball. Ground rising to the right pulls the ball left.
  const pts = (p.profile?.length ? [...p.profile] : [{ xM: 0, alongPct: p.alongPct, crossPct: p.crossPct }])
    .sort((u, w) => u.xM - w.xM)
    .map((q) => ({ x: q.xM, al: grav(q.alongPct), cr: grav(q.crossPct) }))
  if (pts.some((q) => Math.hypot(q.al, q.cr) > a * 0.9)) return fail('The slope is too steep for this estimate.')
  const pull: PullAt = (x) => {
    if (x <= pts[0].x) return [pts[0].al, pts[0].cr]
    const last = pts[pts.length - 1]
    if (x >= last.x) return [last.al, last.cr]
    let i = 1
    while (pts[i].x < x) i++
    const f = (x - pts[i - 1].x) / Math.max(1e-9, pts[i].x - pts[i - 1].x)
    return [pts[i - 1].al + f * (pts[i].al - pts[i - 1].al), pts[i - 1].cr + f * (pts[i].cr - pts[i - 1].cr)]
  }
  const target = p.distanceM + tv('finishPastM')

  const speedFor = (aim: number): number | null => {
    let lo = 0.2, hi = 6
    if (roll(lo, aim, p.distanceM, a, pull).xStop > target) return null
    for (let i = 0; i < 26; i++) {
      const v = (lo + hi) / 2
      if (roll(v, aim, p.distanceM, a, pull).xStop < target) lo = v
      else hi = v
    }
    return (lo + hi) / 2
  }
  const missAt = (aim: number): { y: number; v: number } | null => {
    const v = speedFor(aim)
    if (v == null) return null
    return { y: roll(v, aim, p.distanceM, a, pull).yAtHole, v }
  }
  let lo = rad(-15), hi = rad(15)
  const mLo = missAt(lo), mHi = missAt(hi)
  if (!mLo || !mHi || !(mLo.y < 0 && mHi.y > 0)) return fail('No aim line reaches the hole on this slope.')
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2
    const m = missAt(mid)
    if (!m) return fail('No aim line reaches the hole on this slope.')
    if (m.y < 0) lo = mid
    else hi = mid
  }
  const aim = (lo + hi) / 2
  const m = missAt(aim) as { y: number; v: number }
  // The simulation has y positive to the left. Report right as positive.
  return {
    feasible: true,
    aimRightDeg: -deg(aim),
    offsetCm: -100 * p.distanceM * Math.tan(aim),
    ballSpeedMs: m.v,
    playsLikeM: Math.max(0, m.v ** 2 / (2 * a) - tv('finishPastM')),
    note: 'An estimate from the slope under the phone. Real greens vary along the putt.',
  }
}

export function planWords(p: Plan): string[] {
  if (!p.feasible) return [p.note]
  const side = Math.abs(p.aimRightDeg) < 0.2 ? '' : p.aimRightDeg > 0 ? 'right' : 'left'
  return [
    side ? `Aim ${Math.abs(p.aimRightDeg).toFixed(1)}° ${side} of the hole, about ${Math.abs(p.offsetCm).toFixed(0)} cm ${side} at the hole.` : 'Aim at the hole. No break.',
    `Plays like ${p.playsLikeM.toFixed(1)} m on a flat green.`,
  ]
}

/**
 * How far a ball rolls on a flat green after a stroke with this putter head speed at impact.
 * Ball speed is head speed times the impact ratio. The green slows it by the Stimp deceleration, so distance is v² / 2a.
 * It ignores the first few centimetres of skid, so it reads a little long for a slow roll-out.
 */
export function rollDistanceM(headSpeedMs: number, stimpFt: number = tv('stimpFt')): number {
  const a = tv('releaseSpeedMs') ** 2 / (2 * stimpFt * FT)
  const v = headSpeedMs * tv('impactRatio')
  return (v * v) / (2 * a)
}

/** The head speed at impact that rolls a ball this far on a flat green. The reverse of rollDistanceM. */
export function headSpeedForRollM(rollM: number, stimpFt: number = tv('stimpFt')): number {
  const a = tv('releaseSpeedMs') ** 2 / (2 * stimpFt * FT)
  return Math.sqrt(2 * a * Math.max(rollM, 0)) / tv('impactRatio')
}

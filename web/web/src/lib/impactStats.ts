import type { TracePoint } from './strokePath'

const rad = (d: number) => (d * Math.PI) / 180

/**
 * How fast the face is turning as it arrives at the ball, in degrees a second. Positive is turning left.
 * It is the slope of the face angle over the last 0.1 s before impact, so one noisy sample cannot swing it.
 */
export function closureRateDps(trace: TracePoint[], impactS: number): number {
  const pts = trace.filter((p) => p.t >= impactS - 0.1 && p.t <= impactS + 1e-6 && Number.isFinite(p.yawDeg))
  if (pts.length < 3) return 0
  const n = pts.length
  const mt = pts.reduce((a, p) => a + p.t, 0) / n
  const my = pts.reduce((a, p) => a + p.yawDeg, 0) / n
  let num = 0
  let den = 0
  for (const p of pts) { num += (p.t - mt) * (p.yawDeg - my); den += (p.t - mt) ** 2 }
  return den > 0 ? num / den : 0
}

/** How far to the left (positive) of the hole a ball sent along the face angle would finish, cm. The face alone sets the line here. */
export const offlineAtHoleCm = (faceDeg: number, distanceM: number): number => distanceM * 100 * Math.tan(rad(faceDeg))

/** Words for a signed angle: "1.2° left", or "square" when it is under 0.05°. */
export const sideWords = (deg: number): string => (Math.abs(deg) < 0.05 ? 'square' : `${Math.abs(deg).toFixed(1)}° ${deg > 0 ? 'left' : 'right'}`)

/** Words for a head height or angle that is above or below address. */
export const upDownWords = (v: number, unit: string): string => (Math.abs(v) < 0.05 ? `level` : `${Math.abs(v).toFixed(1)}${unit} ${v > 0 ? 'up' : 'down'}`)

/**
 * Open or closed, as a golfer says it. A face turned left of the target (or of the path) is closed for a right-hander
 * and open for a left-hander. Square when under 0.05°.
 */
export const faceWords = (deg: number, leftHanded = false): string => {
  if (Math.abs(deg) < 0.05) return 'square'
  const closed = leftHanded ? deg < 0 : deg > 0
  return `${Math.abs(deg).toFixed(1)}° ${closed ? 'closed' : 'open'}`
}

/** The same idea for a turning face: "closing" when it turns toward closed, "opening" when it turns toward open. Blank under 1°/s. */
export const rotationWords = (dps: number, leftHanded = false): string => {
  if (Math.abs(dps) < 1) return ''
  const closing = leftHanded ? dps < 0 : dps > 0
  return closing ? 'closing' : 'opening'
}

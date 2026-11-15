/**
 * Green slope from a phone lying face down, read twice with a turn between.
 *
 * In the phone's frame each reading is the ground slope, turned by the phone's heading, plus a fixed offset c
 * (sensor bias and any body tilt). Turning the phone by psi gives r2 = R(-psi) s + c, so
 * s = (I - R(-psi))^-1 (r1 - r2) and c = r1 - s. Any offset fixed in the phone frame cancels.
 *
 * Phone axes: x to the right of the screen, y to the top (the camera end), z out of the screen. Readings are the
 * sines of the tilt of each axis. Face down, the camera end points at the hole.
 */
import { deg, rad } from '../local/numeric'

export interface Tilt { x: number; y: number }

/** Tilt of the phone axes from one accelerometer sample (any units). Positive y means the top edge is higher. */
export function tiltOf(ax: number, ay: number, az: number): Tilt {
  const n = Math.hypot(ax, ay, az) || 1
  return { x: ax / n, y: ay / n }
}

export interface SlopeSolution {
  /** Slope along the line to the hole, in percent. Positive is uphill towards the hole. */
  alongPct: number
  /** Slope across the line, in percent. Positive means the ground rises to the right, looking at the hole. */
  crossPct: number
  /** Size of the fixed offset, in degrees. */
  offsetDeg: number
  /** Total slope, in percent. */
  totalPct: number
}

const pct = (sine: number) => (100 * sine) / Math.sqrt(Math.max(1e-12, 1 - sine * sine))

/** Throws if the turn is too small to separate slope from offset. */
export function solveSlope(r1: Tilt, r2: Tilt, turnDeg: number, faceDown = true): SlopeSolution {
  const c = Math.cos(rad(turnDeg))
  const s = Math.sin(rad(turnDeg))
  const det = 2 - 2 * c
  if (det < 0.25) throw new Error('The turn between readings is too small.')
  const dx = r1.x - r2.x
  const dy = r1.y - r2.y
  const sx = ((1 - c) * dx + s * dy) / det
  const sy = (-s * dx + (1 - c) * dy) / det
  const cx = r1.x - sx
  const cy = r1.y - sy
  const cross = faceDown ? -sx : sx
  return {
    alongPct: pct(sy), crossPct: pct(cross),
    offsetDeg: deg(Math.asin(Math.min(1, Math.hypot(cx, cy)))),
    totalPct: pct(Math.min(1, Math.hypot(sx, sy))),
  }
}

/** Wording for the screen. */
export function slopeWords(sol: Pick<SlopeSolution, 'alongPct' | 'crossPct'>): string[] {
  const a = Math.abs(sol.alongPct)
  const c = Math.abs(sol.crossPct)
  const along = a < 0.1 ? 'Level along the line' : `${a.toFixed(1)}% ${sol.alongPct > 0 ? 'uphill' : 'downhill'}`
  const cross = c < 0.1 ? 'Level across the line' : `${c.toFixed(1)}% across, higher on the ${sol.crossPct > 0 ? 'right' : 'left'}`
  return [along, cross]
}

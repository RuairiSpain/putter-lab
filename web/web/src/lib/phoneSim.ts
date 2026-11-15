/** Synthetic phone motion for the demo and the tests. Face down, read, turn, read. */
import { rad } from '../local/numeric'
import type { MotionSample } from './alignFlow'

export interface PhoneSimOptions {
  alongPct: number
  /** Ground rising to the right, in percent. */
  crossPct: number
  /** Fixed offset in the phone frame (sensor bias or bump tilt), in degrees. */
  offsetDeg?: [number, number]
  turnDeg?: number
  holdS?: number
  rateHz?: number
  /** Accelerometer noise, m/s². */
  noise?: number
  /** Rocking during the second reading, in degrees. */
  rockDeg?: number
  seed?: number
}

const G = 9.80665

function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}
function gauss(r: () => number) { return Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r()) }

export function simulatePhone(o: PhoneSimOptions): MotionSample[] {
  const hz = o.rateHz ?? 60
  const hold = o.holdS ?? 2.2
  const turn = o.turnDeg ?? 180
  const noise = o.noise ?? 0.004
  const r = rng(o.seed ?? 7)
  // World slope in the starting phone frame. Face down, x points left, so rising to the right is negative x.
  const sx = -Math.sin(Math.atan(o.crossPct / 100))
  const sy = Math.sin(Math.atan(o.alongPct / 100))
  const cx = Math.sin(rad(o.offsetDeg?.[0] ?? 0))
  const cy = Math.sin(rad(o.offsetDeg?.[1] ?? 0))
  const out: MotionSample[] = []
  let t = 0
  let psi = 0
  const frame = (rate: number, rock = 0) => {
    const c = Math.cos(rad(psi)), s = Math.sin(rad(psi))
    // R(-psi) s + c
    let x = c * sx + s * sy + cx
    let y = -s * sx + c * sy + cy
    if (rock) { x += Math.sin(rad(rock)) * Math.sin(t * 40); y += Math.sin(rad(rock)) * Math.cos(t * 37) }
    const z = -Math.sqrt(Math.max(0, 1 - x * x - y * y))
    out.push({ t, acc: [G * x + noise * gauss(r), G * y + noise * gauss(r), G * z + noise * gauss(r)], gyro: [0.05 * gauss(r), 0.05 * gauss(r), rate + 0.05 * gauss(r)] })
    t += 1 / hz
  }
  for (let i = 0; i < hold * hz; i++) frame(0)
  const turnS = 1.2
  const nTurn = Math.round(turnS * hz)
  for (let i = 0; i < nTurn; i++) { frame(turn / turnS); psi += turn / nTurn }
  psi = turn
  for (let i = 0; i < hold * hz; i++) frame(0, o.rockDeg ?? 0)
  return out
}

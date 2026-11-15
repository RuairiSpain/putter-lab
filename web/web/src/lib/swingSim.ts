/** A simulated putting swing on a level head sensor at 200 Hz. For tests and the demo. Sensor X is the face normal, Z is up. */
export interface SwingSimOptions {
  backCm?: number
  /** Backswing time, s. */
  backS?: number
  /** Time from the top of the backswing to the address position, s. */
  fwdS?: number
  followCm?: number
  /** Face angle at impact against address, degrees. Positive is left. */
  twistDeg?: number
  /** Face turn at the top of the backswing, degrees. Positive is left. 0 is a straight stroke. */
  arcDeg?: number
  /** A one-off flick of the face during the forward swing, peak size in degrees. For testing the uneven-twist check. */
  wobbleDeg?: number
  /** Direction the head moves at impact against the address line, degrees. Positive is left. The face angle at impact is this plus `twistDeg`. */
  pathDeg?: number
  /** Rise and fall of the head over the swing, lowest to highest, cm. */
  bounceCm?: number
  /** Still time before and after, s. */
  leadS?: number
  tailS?: number
  noise?: boolean
  gyroBiasDps?: number
  seed?: number
}
export interface SimSample { acc: [number, number, number]; gyro: [number, number, number] }

export const SIM_RATE_HZ = 200
const G = 9.80665

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r())

export function simulateSwing(o: SwingSimOptions = {}): SimSample[] {
  const B = (o.backCm ?? 15) / 100
  const tb = o.backS ?? 0.7
  const tf = o.fwdS ?? 0.35
  const Ft = (o.followCm ?? o.backCm ?? 15) / 100
  const twist = o.twistDeg ?? 0
  const arc = o.arcDeg ?? 0
  const wobble = o.wobbleDeg ?? 0
  const pathImp = o.pathDeg ?? 0
  const bounce = (o.bounceCm ?? 0.5) / 100
  const dt = 1 / SIM_RATE_HZ
  const rand = rng(o.seed ?? 1)
  const nz = (s: number) => (o.noise ? gauss(rand) * s : 0)
  const bias = o.gyroBiasDps ?? 0

  // Velocity profiles are half sine bells, so speed is zero at the top and at the end of the follow-through.
  const vp = (B * Math.PI) / (2 * tb)
  const vi = (B * Math.PI) / (2 * tf)
  const tft = (Ft * Math.PI) / (2 * vi)
  const total = tb + tf + tft
  const accAlong = (t: number): number => {
    if (t < tb) return -vp * (Math.PI / tb) * Math.cos((Math.PI * t) / tb)
    if (t < tb + tf) return vi * (Math.PI / (2 * tf)) * Math.cos((Math.PI / 2) * ((t - tb) / tf))
    const w = t - tb - tf
    return -vi * (Math.PI / (2 * tft)) * Math.sin((Math.PI / 2) * (w / tft))
  }
  // Signed speed along the path, the integral of accAlong.
  const speed = (t: number): number => {
    if (t < tb) return -vp * Math.sin((Math.PI * t) / tb)
    if (t < tb + tf) return vi * Math.sin((Math.PI / 2) * ((t - tb) / tf))
    return vi * Math.cos((Math.PI / 2) * ((t - tb - tf) / tft))
  }
  const smooth = (u: number) => u * u * (3 - 2 * u)
  // The head moves on an arc, and the face stays square to the path. The path turns by `arc` at the top and is back on the address line at impact.
  const pathAt = (t: number): number => (t <= tb ? arc * smooth(t / tb) : t < tb + tf ? arc + (pathImp - arc) * smooth((t - tb) / tf) : pathImp)
  // Extra face turn against the path, the twist error. It builds up between the top and impact.
  const twistAt = (t: number): number => {
    if (t <= tb) return 0
    const u = Math.min(1, (t - tb) / tf)
    // The flick is a short bump in the middle of the forward swing.
    const bump = u > 0.35 && u < 0.65 ? wobble * Math.sin(((u - 0.35) / 0.3) * Math.PI) : 0
    return twist * smooth(u) + bump
  }
  const yawAt = (t: number): number => pathAt(t) + twistAt(t)
  const out: SimSample[] = []
  const still = (s: number) => { for (let i = 0; i < Math.round(s * SIM_RATE_HZ); i++) out.push({ acc: [nz(0.002), nz(0.002), 1 + nz(0.002)], gyro: [nz(0.1), nz(0.1), bias + nz(0.1)] }) }
  still(o.leadS ?? 1.2)
  const n = Math.round(total * SIM_RATE_HZ)
  let prevYaw = 0
  for (let i = 0; i < n; i++) {
    const t = i * dt
    const a = accAlong(t)
    // On a curved path the acceleration has a part across the path, speed times turn rate.
    const phiRate = ((pathAt(t + dt) - pathAt(t)) / dt) * (Math.PI / 180)
    const across = speed(t) * phiRate
    const eps = (twistAt(t) * Math.PI) / 180
    // Height rises and falls once, starting and ending at rest, by `bounce` from lowest to highest.
    const w = (2 * Math.PI) / total
    const az = (bounce / 2) * w * w * Math.cos(w * t)
    const y = yawAt(t)
    const rate = (y - prevYaw) / dt
    prevYaw = y
    out.push({
      acc: [(a * Math.cos(eps) + across * Math.sin(eps)) / G + nz(0.002), (-a * Math.sin(eps) + across * Math.cos(eps)) / G + nz(0.002), 1 + az / G + nz(0.002)],
      gyro: [nz(0.1), nz(0.1), rate + bias + nz(0.1)],
    })
  }
  still(o.tailS ?? 1)
  return out
}

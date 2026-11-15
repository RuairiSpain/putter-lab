import { SwingTracker, type SwingEvent } from '../lib/swing'
type M = number[][]
const G = 9.80665
const rad = (d: number) => (d * Math.PI) / 180
const mm = (a: M, b: M): M => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]))
const tr = (a: M): M => [[a[0][0], a[1][0], a[2][0]], [a[0][1], a[1][1], a[2][1]], [a[0][2], a[1][2], a[2][2]]]
const mv = (a: M, v: number[]) => a.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2])
const Rz = (t: number): M => [[Math.cos(t), -Math.sin(t), 0], [Math.sin(t), Math.cos(t), 0], [0, 0, 1]]
const Ry = (t: number): M => [[Math.cos(t), 0, Math.sin(t)], [0, 1, 0], [-Math.sin(t), 0, Math.cos(t)]]
const Rx = (t: number): M => [[1, 0, 0], [0, Math.cos(t), -Math.sin(t)], [0, Math.sin(t), Math.cos(t)]]
function logv(R: M): number[] {
  const c = Math.max(-1, Math.min(1, (R[0][0] + R[1][1] + R[2][2] - 1) / 2))
  const a = Math.acos(c)
  const v = [R[2][1] - R[1][2], R[0][2] - R[2][0], R[1][0] - R[0][1]]
  const s = Math.sin(a)
  if (a < 1e-9) return [v[0] / 2, v[1] / 2, v[2] / 2]
  return v.map((x) => (x / (2 * s)) * a)
}
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r())

export interface Opt {
  B?: number; tb?: number; T?: number; F?: number; twist?: number
  accNoiseG?: number; gyroNoiseDps?: number; gyroBias?: number[]
  mount?: { pitch?: number; roll?: number; yaw?: number }
  pitchDegAtBack?: number // pitch angle at full backswing
  dropP?: number; burst?: { at: number; n: number }
  rateErr?: number // sensor sample rate error fraction
  seed?: number; lead?: number; tail?: number; smooth?: boolean
  accBiasG?: number[]
  shm?: boolean; tf?: number; heading?: number
}
export interface Truth { B: number; impactMs: number; backS: number; fwdS: number; twist: number; tImpact: number }

export function gen(o: Opt) {
  const B = o.B ?? 0.15, tb = o.tb ?? 0.7, T = o.T ?? 0.7, F = o.F ?? B
  const dtS = 1 / (200 * (1 + (o.rateErr ?? 0)))
  const rand = rng(o.seed ?? 1)
  // velocity profiles: sin^2 pulses (zero accel at ends)
  const Vb = (2 * B) / tb
  const Vf = (2 * (B + F)) / T
  const tf = o.tf ?? tb / 2
  const vi = (B * Math.PI) / (2 * tf)
  const tft = (F * Math.PI) / (2 * vi)
  const Tshm = tf + tft
  const velS = (t: number) => (t < tb ? -Vb * Math.sin((Math.PI * t) / tb) ** 2 : t < tb + T ? Vf * Math.sin((Math.PI * (t - tb)) / T) ** 2 : 0)
  const velH = (t: number) => (t < tb ? -((B * Math.PI) / (2 * tb)) * 2 * Math.sin((Math.PI * t) / tb) * 0.5 * 2 / 2 * 1 : 0)
  const vel0 = (t: number) => (t < tb ? -(B * Math.PI) / (2 * tb) * Math.sin((Math.PI * t) / tb) : t < tb + tf ? vi * Math.sin((Math.PI * (t - tb)) / (2 * tf)) : t < tb + Tshm ? vi * Math.cos((Math.PI * (t - tb - tf)) / (2 * tft)) : 0)
  void velH
  const vel = o.shm ? vel0 : velS
  const TT = o.shm ? Tshm : T
  // truth by fine integration
  const fine = 1e-4
  const xs: number[] = []; const ts: number[] = []
  let x = 0; let tImpact = -1; let impactMs = 0
  const total = tb + TT
  for (let t = 0; t < total; t += fine) {
    const x0 = x; x += vel(t) * fine; xs.push(x); ts.push(t)
    if (t > tb && x0 < 0 && x >= 0 && tImpact < 0) { tImpact = t; impactMs = vel(t) }
  }
  const xAt = (t: number) => xs[Math.min(xs.length - 1, Math.max(0, Math.round(t / fine)))]
  const L = o.pitchDegAtBack ? B / rad(o.pitchDegAtBack) : Infinity
  const twistAt = (t: number) => { if (t <= tb) return 0; const u = Math.min(1, (t - tb) / (tImpact - tb)); return (o.twist ?? 0) * (u * u * (3 - 2 * u)) }
  const mnt = mm(mm(Ry(rad(o.mount?.pitch ?? 0)), Rx(rad(o.mount?.roll ?? 0))), Rz(rad(o.mount?.yaw ?? 0)))
  const att = (t: number): M => {
    const th = isFinite(L) ? -xAt(t) / L : 0 // toe-up on backswing
    return mm(mm(Rz(rad(o.heading ?? 0)), mm(Rz(rad(twistAt(t))), Ry(th))), mnt)
  }
  const posz = (t: number) => (isFinite(L) ? xAt(t) ** 2 / (2 * L) : 0)
  const out: { acc: [number, number, number]; gyro: [number, number, number] }[] = []
  const lead = o.lead ?? 1.2, tail = o.tail ?? 1.0
  const tTot = lead + total + tail
  const nS = Math.round(tTot / dtS)
  const bias = o.gyroBias ?? [0, 0, 0]
  const ab = o.accBiasG ?? [0, 0, 0]
  const pos = (t: number) => [xAt(t), 0, posz(t)]
  const h = 0.002
  for (let k = 0; k < nS; k++) {
    const t = k * dtS - lead
    const tt = Math.min(Math.max(t, 0), total - 1e-4)
    // world accel by central difference of position
    const p0 = pos(Math.max(0, tt - h)), p1 = pos(tt), p2 = pos(Math.min(total - 1e-4, tt + h))
    const aw = [0, 1, 2].map((i) => (p2[i] - 2 * p1[i] + p0[i]) / (h * h))
    const inMotion = t > 0 && t < total
    const a = inMotion ? aw : [0, 0, 0]
    const R = att(tt)
    const aw0 = mv(Rz(rad(o.heading ?? 0)), [a[0], a[1], 0])
    const f = mv(tr(R), [aw0[0], aw0[1], a[2] + G]).map((v) => v / G)
    const R2 = att(Math.min(total - 1e-4, tt + dtS))
    const w = inMotion ? logv(mm(tr(R), R2)).map((v) => (v / dtS) * (180 / Math.PI)) : [0, 0, 0]
    out.push({
      acc: [f[0] + ab[0] + gauss(rand) * (o.accNoiseG ?? 0), f[1] + ab[1] + gauss(rand) * (o.accNoiseG ?? 0), f[2] + ab[2] + gauss(rand) * (o.accNoiseG ?? 0)],
      gyro: [w[0] + bias[0] + gauss(rand) * (o.gyroNoiseDps ?? 0), w[1] + bias[1] + gauss(rand) * (o.gyroNoiseDps ?? 0), w[2] + bias[2] + gauss(rand) * (o.gyroNoiseDps ?? 0)],
    })
  }
  // truth twist: yaw of rotation about vertical (Rz angle)
  const truth: Truth = { B, impactMs, backS: tb, fwdS: tImpact - tb, twist: o.twist ?? 0, tImpact }
  // drops
  let samples = out
  const r2 = rng((o.seed ?? 1) + 99)
  if (o.dropP) samples = samples.filter(() => r2() >= o.dropP!)
  if (o.burst) { const s0 = Math.round((lead + o.burst.at) / dtS); samples = samples.filter((_, i) => !(i >= s0 && i < s0 + o.burst!.n)) }
  return { samples, truth }
}

export function track(samples: { acc: [number, number, number]; gyro: [number, number, number] }[]) {
  const t = new SwingTracker(); const ev: SwingEvent[] = []
  for (const s of samples) ev.push(...t.push(s.acc, s.gyro, 1 / 200))
  return ev
}
export function measure(o: Opt) {
  const { samples, truth } = gen(o)
  const ev = track(samples)
  const imp = ev.find((e) => e.type === 'impact') as any
  const end = ev.find((e) => e.type === 'end') as any
  const ign = ev.filter((e) => e.type === 'ignored').map((e: any) => e.why)
  return { truth, imp: imp?.m, end: end?.m, ign, n: ev.length }
}

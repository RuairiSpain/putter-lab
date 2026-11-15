/** Raw head-sensor capture to Stroke. Mirrors putterlab/pipeline.py for one sensor. */
import { defaultConfig, type Config } from './config'
import { derive, gripFlags, makeToleranceDeg, type FlagOut } from './coach'
import { cumtrapz, facePoint, initialRotation, integrateOrientation, pitchDeg, rollDeg, worldAccel, yawDeg, zuptIntegrate } from './kinematics'
import * as metrics from './metrics'
import { colMean, deg, diff, median, norm3, rad } from './numeric'
import { detectPhases, findAddress, type Phases } from './phases'
import { pathDerivs } from './smoothness'
import { estimateLag, gapMask, interpColumns, reconstructTimes, resampleUniform, sampleTimesLs } from './timebase'
import type { Track } from './track'
import type { SessionOut, Setup, Stroke } from '../contract/types'
import { BALL_DIAMETER_M, CUP_DIAMETER_M } from './config'

export interface Capture {
  /** Host arrival times in seconds. */
  hostT: number[]
  /** Accelerometer in g, one [x, y, z] per sample. */
  acc: number[][]
  /** Gyroscope in deg/s. */
  gyro: number[][]
  sensorToFaceM?: [number, number, number]
  /** Optional second sensor on the shaft. Gives the grip metrics. */
  grip?: { hostT: number[]; acc: number[][]; gyro: number[][] }
}

export interface TrackOptions {
  /** Use the head sensor's phases, as the grip sensor does. */
  phases?: Phases
  /** Move the track to the face point. Head sensor only. Defaults to cfg.useLeverArm. */
  leverArm?: boolean
}

export function analyseTrack(t: number[], acc: number[][], gyro: number[][], cfg: Config, opt: TrackOptions = {}): Track {
  const [iA0, iA1] = opt.phases ? [opt.phases.iA0, opt.phases.iA1] : findAddress(t, acc, gyro, cfg.detect)
  const gbias = colMean(gyro, iA0, iA1)
  const a0 = colMean(acc, iA0, iA1)
  const gMag = norm3(a0)
  const gc = gyro.map((g) => [g[0] - gbias[0], g[1] - gbias[1], g[2] - gbias[2]])
  const R = integrateOrientation(t, gc, acc, gMag, initialRotation(a0), iA1, cfg.kp)
  const aw = worldAccel(R, acc, gMag)
  for (let i = 0; i < iA1; i++) aw[i] = [0, 0, 0]
  const vRaw = cumtrapz(aw.slice(iA1), t.slice(iA1))
  const phases: Phases = opt.phases ?? detectPhases(t, gyro, gbias, aw, vRaw, iA0, iA1, cfg.detect)
  let { vel, pos, bias, resid } = zuptIntegrate(t, aw, phases.iS, phases.iTop, phases.iImp, phases.iEnd)
  if (opt.leverArm ?? cfg.useLeverArm) {
    const om = gc.map((g) => [rad(g[0]), rad(g[1]), rad(g[2])])
    ;({ pos, vel } = facePoint(R, pos, vel, om, cfg.putter.sensorToFaceM, phases.iS))
  }
  const fs = 1 / median(diff(t))
  const absMax = (m: number[][]) => Math.max(...m.flatMap((r) => r.map(Math.abs)))
  return {
    t, pos, vel, yaw: yawDeg(R), pitch: pitchDeg(R), roll: rollDeg(R), aWorld: aw, phases,
    quality: {
      address_still_s: (iA1 - iA0) / fs, gravity_g: gMag, accel_bias_m_s2: norm3(bias), end_residual_speed_m_s: norm3(resid),
      acc_clipped: absMax(acc) > 15.9, gyro_clipped: absMax(gyro) > 1990,
    },
  }
}

export interface StrokeResult { head: Track; grip?: Track; timing?: { gripLagMs: number; gripCorr: number }; metrics: Record<string, number>; derived: Record<string, number>; flags: FlagOut[]; quality: Record<string, number | boolean> }

export function analyseCapture(cap: Capture, cfg: Config): StrokeResult {
  const fit = cfg.robustTime ? reconstructTimes(cap.hostT, cfg.rateHz) : sampleTimesLs(cap.hostT)
  const { grid: th, out: [accH, gyrH], gapStrict } = resampleUniform(fit.t, [cap.acc, cap.gyro], cfg.rateHz)
  const gapH = gapMask(fit.t, th, cfg.rateHz, 2)
  const trk = analyseTrack(th, accH, gyrH, cfg)
  const ph = trk.phases
  const m = metrics.computeAll(trk, cfg)
  const { derived, flags } = derive(m, cfg)
  const quality: Record<string, number | boolean> = { ...trk.quality, valid: true }
  let gap = false
  for (let i = ph.iS; i <= ph.iEnd; i++) if (gapH[i]) gap = true
  for (let i = ph.iImp - 3; i < ph.iImp + 4; i++) if (gapStrict[i]) gap = true
  if (gap) {
    quality.valid = false
    flags.push({ code: 'lost_in_stroke', level: 'error', text: 'Samples were lost during the stroke. Discard this stroke.' })
  } else if (fit.nLost) flags.push({ code: 'lost_outside', level: 'info', text: `${fit.nLost} samples lost outside the stroke` })
  if (!(m.tempo_ratio > 0.5 && m.tempo_ratio < 6) || !(ph.iTop < ph.iImp && ph.iImp < ph.iEnd)) {
    quality.valid = false
    flags.push({ code: 'phase', level: 'error', text: 'Phase detection looks implausible' })
  }
  if (quality.acc_clipped) flags.push({ code: 'clipped', level: 'warn', text: 'Accelerometer clipped at 16 g' })
  if ((quality.end_residual_speed_m_s as number) > 0.15) flags.push({ code: 'residual_speed', level: 'warn', text: 'Large end-of-stroke residual speed. Post-impact data is unreliable' })
  for (const n of fit.notes) flags.push({ code: 'note', level: 'info', text: n })
  let grip: Track | undefined, timing: StrokeResult['timing']
  if (cap.grip) {
    const fitG = cfg.robustTime ? reconstructTimes(cap.grip.hostT, cfg.rateHz) : sampleTimesLs(cap.grip.hostT)
    const { lagS, score } = estimateLag(fit.t, cap.gyro, fitG.t, cap.grip.gyro)
    timing = { gripLagMs: 1e3 * lagS, gripCorr: score }
    if (score < 0.6) flags.push({ code: 'grip_sync', level: 'warn', text: `Grip sync correlation ${score.toFixed(2)} is low. Grip track skipped.` })
    else {
      const tg = fitG.t.map((v) => v - lagS)
      const [accG, gyrG] = [interpColumns(th, tg, cap.grip.acc), interpColumns(th, tg, cap.grip.gyro)]
      grip = analyseTrack(th, accG, gyrG, cfg, { phases: ph, leverArm: false })
      Object.assign(m, metrics.computeGrip(trk, grip))
      flags.push(...gripFlags(m, cfg))
    }
  }
  return { head: trk, grip, timing, metrics: m, derived, flags, quality }
}

const r = (v: number, d: number) => { const f = 10 ** d; return Math.round(v * f) / f }
const num = (v: number) => (Number.isFinite(v) ? v : 0)

export function toStroke(res: StrokeResult, id: string, preMs = 150, postMs = 120): Stroke {
  const trk = res.head, ph = trk.phases
  const tImp = trk.t[ph.iImp]
  const lowerBound = (x: number) => { let i = 0; while (i < trk.t.length && trk.t[i] < x) i++; return i }
  const i0 = Math.max(0, lowerBound(trk.t[ph.iS] - preMs * 1e-3))
  const i1 = Math.min(trk.t.length - 1, lowerBound(trk.t[ph.iEnd] + postMs * 1e-3))
  const { acc, jerk } = pathDerivs(trk)
  const sl = <T,>(a: T[]) => a.slice(i0, i1 + 1)
  const rel = (i: number) => 1e3 * (trk.t[i] - tImp)
  const a = ph.iS
  return {
    id,
    valid: Boolean(res.quality.valid),
    metrics: Object.fromEntries(Object.entries(res.metrics).map(([k, v]) => [k, num(v)])),
    derived: Object.fromEntries(Object.entries(res.derived).map(([k, v]) => [k, num(v)])),
    flags: res.flags,
    phases: { start_ms: rel(ph.iS), top_ms: rel(ph.iTop), impact_ms: 0, end_ms: rel(ph.iEnd) },
    series: {
      t_ms: sl(trk.t).map((t) => r(1e3 * (t - tImp), 2)),
      speed_m_s: sl(trk.vel).map((v) => r(Math.hypot(v[0], v[1]), 4)),
      accel_m_s2: sl(acc).map((v) => r(v, 3)),
      jerk_m_s3: sl(jerk).map((v) => r(v, 2)),
      face_yaw_deg: sl(trk.yaw).map((v) => r(v - trk.yaw[a], 3)),
      face_pitch_deg: sl(trk.pitch).map((v) => r(v - trk.pitch[a], 3)),
      face_roll_deg: sl(trk.roll).map((v) => r(v - trk.roll[a], 3)),
      x_mm: sl(trk.pos).map((p) => r(1e3 * p[0], 2)),
      y_mm: sl(trk.pos).map((p) => r(1e3 * p[1], 2)),
      z_mm: sl(trk.pos).map((p) => r(1e3 * p[2], 2)),
      ...(res.grip ? { grip_x_mm: sl(res.grip.pos).map((p) => r(1e3 * p[0], 2)), grip_y_mm: sl(res.grip.pos).map((p) => r(1e3 * p[1], 2)) } : {}),
    },
    quality: Object.fromEntries(Object.entries(res.quality).map(([k, v]) => [k, typeof v === 'boolean' ? v : num(v)])),
  } as unknown as Stroke
}

export function setupFor(cfg: Config): Setup {
  const d = cfg.shot.distanceM
  return {
    distance_m: d, stimp_ft: cfg.green.stimpFt, face_weight: cfg.shot.faceWeight, make_tolerance_deg: makeToleranceDeg(d),
    pace_tolerance_m: cfg.bands.paceToleranceM, cup_diameter_mm: 1e3 * CUP_DIAMETER_M, ball_diameter_mm: 1e3 * BALL_DIAMETER_M,
    tempo_band: [...cfg.bands.tempo], dynamic_loft_band_deg: [...cfg.bands.dynamicLoftDeg],
  } as Setup
}

export function analyseToSession(caps: Capture[], cfg: Config): SessionOut {
  const results = caps.map((c) => {
    const cc = c.sensorToFaceM ? { ...cfg, putter: { ...cfg.putter, sensorToFaceM: c.sensorToFaceM } } : cfg
    return analyseCapture(c, cc)
  })
  const strokes = results.map((res, i) => toStroke(res, `s${i + 1}`))
  const units = results.some((r) => r.grip) ? { ...metrics.units(), ...metrics.GRIP_UNITS } : metrics.units()
  return { setup: setupFor(cfg), units, strokes } as SessionOut
}

export { defaultConfig, deg }

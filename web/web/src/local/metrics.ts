/** Stroke metrics. Same names and units as putterlab/metrics.py. */
import type { Config } from './config'
import { deg, diff, median, norm2, savgol } from './numeric'
import * as sm from './smoothness'
import type { Track } from './track'

type Fn = (t: Track, c: Config) => number
const REG: [string, string, Fn][] = []
const metric = (name: string, unit: string, fn: Fn) => REG.push([name, unit, fn])

const vPre = (t: Track) => t.vel[t.phases.iImp - 1]
const tStart = (t: Track) => {
  const { iS, iTop } = t.phases
  for (let i = iS; i < iTop; i++) if (norm2(t.vel[i][0], t.vel[i][1]) > 0.02) return t.t[i]
  return t.t[iS]
}
const speed = (t: Track) => t.vel.map((v) => norm2(v[0], v[1]))
const dtOf = (t: Track) => median(diff(t.t))
const slicedMax = (a: number[], i: number, j: number) => Math.max(...a.slice(i, j))

metric('backswing_time_ms', 'ms', (t) => 1e3 * (t.t[t.phases.iTop] - tStart(t)))
metric('forward_time_ms', 'ms', (t) => 1e3 * (t.t[t.phases.iImp] - t.t[t.phases.iTop]))
metric('tempo_ratio', '', (t) => (t.t[t.phases.iTop] - tStart(t)) / (t.t[t.phases.iImp] - t.t[t.phases.iTop]))
metric('backswing_length_mm', 'mm', (t) => 1e3 * (t.pos[t.phases.iS][0] - t.pos[t.phases.iTop][0]))
metric('forward_length_mm', 'mm', (t) => 1e3 * (t.pos[t.phases.iImp][0] - t.pos[t.phases.iTop][0]))
metric('impact_speed_m_s', 'm/s', (t) => norm2(vPre(t)[0], vPre(t)[1]))
metric('peak_speed_m_s', 'm/s', (t) => slicedMax(speed(t), t.phases.iS, t.phases.iImp + 1))
metric('impact_to_peak_speed', '', (t) => norm2(vPre(t)[0], vPre(t)[1]) / slicedMax(speed(t), t.phases.iS, t.phases.iImp + 1))
metric('accel_at_impact_m_s2', 'm/s2', (t) => {
  const a = t.aWorld.slice(t.phases.iImp - 8, t.phases.iImp - 2).map((v) => v[0])
  return a.reduce((s, v) => s + v, 0) / a.length
})
metric('face_yaw_top_deg', 'deg', (t) => t.yaw[t.phases.iTop])
metric('face_yaw_impact_deg', 'deg', (t) => t.yaw[t.phases.iImp])
metric('face_rotation_deg', 'deg', (t) => t.yaw[t.phases.iImp] - t.yaw[t.phases.iTop])
metric('loft_change_deg', 'deg', (t) => t.pitch[t.phases.iImp] - t.pitch[t.phases.iS])
metric('dynamic_loft_deg', 'deg', (t, c) => c.putter.staticLoftDeg + t.pitch[t.phases.iImp] - t.pitch[t.phases.iS])
metric('path_angle_impact_deg', 'deg', (t) => deg(Math.atan2(vPre(t)[1], vPre(t)[0])))
metric('face_to_path_deg', 'deg', (t) => t.yaw[t.phases.iImp] - deg(Math.atan2(vPre(t)[1], vPre(t)[0])))
metric('impact_offset_x_mm', 'mm', (t) => 1e3 * t.pos[t.phases.iImp][0])
metric('impact_offset_y_mm', 'mm', (t) => 1e3 * t.pos[t.phases.iImp][1])
metric('path_lateral_range_mm', 'mm', (t) => {
  const y = t.pos.slice(t.phases.iS, t.phases.iImp + 1).map((p) => p[1])
  return 1e3 * (Math.max(...y) - Math.min(...y))
})
metric('lie_change_deg', 'deg', (t) => t.roll[t.phases.iImp] - t.roll[t.phases.iS])
metric('face_rotation_rate_impact_dps', 'deg/s', (t) => {
  const i = t.phases.iImp
  return (t.yaw[i - 1] - t.yaw[i - 6]) / (5 * dtOf(t))
})
metric('yaw_accel_range_impact_dps2', 'deg/s2', (t) => {
  const i = t.phases.iImp, dt = dtOf(t)
  const n = Math.round(0.1 / dt)
  const seg = t.yaw.slice(Math.max(0, i - n - 8), i)
  if (seg.length < 9) return 0
  const a = savgol(seg, 9, 3, 2, dt).slice(-n)
  return Math.max(...a) - Math.min(...a)
})
metric('jerk_norm_forward', '', (t) => {
  const { jerk } = sm.pathDerivs(t)
  const [a, b] = sm.forwardSlice(t)
  return sm.normalisedJerk(jerk.slice(a, b), dtOf(t), Math.abs(t.pos[b - 1][0] - t.pos[a][0]))
})
metric('speed_peaks_forward', '', (t) => {
  const [a, b] = sm.forwardSlice(t)
  return sm.speedPeaks(sm.pathDerivs(t).speed.slice(a, b))
})
metric('accel_sign_changes_forward', '', (t) => {
  const [a, b] = sm.forwardSlice(t)
  return sm.accelSignChanges(sm.pathDerivs(t).acc.slice(a, b))
})

export const units = (): Record<string, string> => Object.fromEntries(REG.map(([k, u]) => [k, u]))

export function computeAll(t: Track, c: Config): Record<string, number> {
  return Object.fromEntries(REG.map(([k, , fn]) => [k, fn(t, c)]))
}


// ---------------------------------------------------------------- vertical path
metric('lift_top_mm', 'mm', (t) => 1e3 * t.pos[t.phases.iTop][2])

// ---------------------------------------------------------------- grip sensor
export const GRIP_UNITS: Record<string, string> = {
  handle_head_ratio: '', handle_speed_impact_m_s: 'm/s', handle_speed_loss_pct: '%', shaft_swing_deg: 'deg', grip_head_angle_gap_deg: 'deg',
}

const travel = (t: Track, i0: number, i1: number): number => {
  let s = 0
  for (let i = i0; i < i1; i++) s += Math.hypot(t.pos[i + 1][0] - t.pos[i][0], t.pos[i + 1][1] - t.pos[i][1])
  return s
}
const xySpeed = (t: Track, i: number): number => Math.hypot(t.vel[i][0], t.vel[i][1])

/** Mirrors metrics.compute_grip in Python. */
export function computeGrip(h: Track, g: Track): Record<string, number> {
  const { iA1, iS, iTop, iImp } = h.phases
  let peak = 0
  for (let i = iTop; i < iImp; i++) peak = Math.max(peak, xySpeed(g, i))
  const swing = (() => { let lo = Infinity, hi = -Infinity; for (let i = iS; i <= iImp; i++) { lo = Math.min(lo, g.pitch[i]); hi = Math.max(hi, g.pitch[i]) } return hi - lo })()
  let gap = 0
  for (let i = iS; i <= iImp; i++) gap = Math.max(gap, Math.hypot((g.yaw[i] - g.yaw[iA1]) - (h.yaw[i] - h.yaw[iA1]), (g.pitch[i] - g.pitch[iA1]) - (h.pitch[i] - h.pitch[iA1])))
  const out: Record<string, number> = {
    handle_head_ratio: travel(g, iTop, iImp) / Math.max(travel(h, iTop, iImp), 1e-6),
    handle_speed_impact_m_s: xySpeed(g, iImp - 1),
    handle_speed_loss_pct: peak > 1e-6 ? (100 * (peak - xySpeed(g, iImp - 1))) / peak : 0,
    shaft_swing_deg: swing,
    grip_head_angle_gap_deg: gap,
  }
  for (const k of Object.keys(out)) if (!Number.isFinite(out[k])) delete out[k]
  return out
}

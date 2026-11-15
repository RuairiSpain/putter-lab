import { BALL_DIAMETER_M, CUP_DIAMETER_M, FT, type Config } from './config'
import { deg } from './numeric'

export interface FlagOut { code: string; level: 'info' | 'warn' | 'error'; text: string }

export function makeToleranceDeg(distanceM: number): number {
  return deg(Math.atan(((CUP_DIAMETER_M - BALL_DIAMETER_M) / 2) / distanceM))
}

export const greenDeceleration = (c: Config): number => c.green.releaseSpeedMs ** 2 / (2 * c.green.stimpFt * FT)

const sign = (v: number, d = 2) => (v >= 0 ? '+' : '-') + Math.abs(v).toFixed(d)

export function derive(m: Record<string, number>, c: Config): { derived: Record<string, number>; flags: FlagOut[] } {
  const d = c.shot.distanceM
  const start = c.shot.faceWeight * m.face_yaw_impact_deg + (1 - c.shot.faceWeight) * m.path_angle_impact_deg
  const tol = makeToleranceDeg(d)
  const a = greenDeceleration(c)
  const ballV = c.shot.impactRatio * m.impact_speed_m_s
  const roll = ballV ** 2 / (2 * a)
  const derived = {
    start_line_deg: start,
    start_line_miss_mm: 1e3 * d * Math.tan((start * Math.PI) / 180),
    start_line_tolerance_deg: tol,
    ball_speed_m_s: ballV,
    roll_distance_m: roll,
    pace_error_m: roll - d,
    head_speed_needed_m_s: Math.sqrt(2 * a * d) / c.shot.impactRatio,
    green_deceleration_m_s2: a,
  }
  const b = c.bands
  const flags: FlagOut[] = []
  if (Math.abs(start) > tol) flags.push({ code: 'start_line', level: 'warn', text: `Start line ${sign(start)} deg is outside the ${tol.toFixed(2)} deg window for ${d.toFixed(1)} m` })
  if (!(b.tempo[0] <= m.tempo_ratio && m.tempo_ratio <= b.tempo[1])) flags.push({ code: 'tempo', level: 'info', text: `Tempo ${m.tempo_ratio.toFixed(2)}:1 is outside the ${b.tempo[0]}-${b.tempo[1]} range` })
  if (!(b.dynamicLoftDeg[0] <= m.dynamic_loft_deg && m.dynamic_loft_deg <= b.dynamicLoftDeg[1])) flags.push({ code: 'loft', level: 'info', text: `Dynamic loft ${m.dynamic_loft_deg.toFixed(1)} deg is outside ${b.dynamicLoftDeg[0]}-${b.dynamicLoftDeg[1]}` })
  if (m.accel_at_impact_m_s2 < b.decelAtImpactMs2) flags.push({ code: 'decel', level: 'warn', text: `Head is decelerating at impact (${m.accel_at_impact_m_s2.toFixed(1)} m/s2)` })
  if (Math.abs(derived.pace_error_m) > b.paceToleranceM) flags.push({ code: 'pace', level: 'info', text: `Predicted roll ${roll.toFixed(1)} m vs target ${d.toFixed(1)} m (model is approximate)` })
  return { derived, flags }
}



/** Flags from the grip metrics. Mirrors coach.grip_flags in Python. */
export function gripFlags(m: Record<string, number>, cfg: Config): FlagOut[] {
  const out: FlagOut[] = []
  if (!('grip_head_angle_gap_deg' in m)) return out
  if (m.grip_head_angle_gap_deg > cfg.bands.gripGapWarnDeg) out.push({ code: 'grip_rigid', level: 'warn', text: `Head and grip angles disagree by ${m.grip_head_angle_gap_deg.toFixed(1)}\u00b0. Check the grip sensor is tight on the shaft.` })
  if (m.handle_speed_loss_pct > cfg.bands.handleLossWarnPct) out.push({ code: 'handle_decel', level: 'warn', text: `Hands slowed by ${m.handle_speed_loss_pct.toFixed(0)}% before impact. Keep them moving through the ball.` })
  return out
}

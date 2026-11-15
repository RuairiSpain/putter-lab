/** Checks on the first strokes of a real session, to catch setup problems before trusting the numbers. */
import type { Stroke } from '../contract/types'
import { tv } from '../settings/tuning'

export type CheckLevel = 'pending' | 'pass' | 'warn' | 'fail'
export interface ReadyCheck { id: string; label: string; level: CheckLevel; detail: string }

const frac = (n: number, d: number) => (d ? n / d : 0)

export function strokeChecks(strokes: Pick<Stroke, 'valid' | 'flags' | 'metrics'>[]): ReadyCheck[] {
  const n = strokes.length
  const need = tv('minStrokes')
  if (n === 0) return [{ id: 'strokes', label: 'Practice strokes', level: 'pending', detail: `Hit ${need} or more putts at one target. Nothing recorded yet.` }]
  const valid = strokes.filter((s) => s.valid).length
  const out: ReadyCheck[] = []
  out.push({ id: 'strokes', label: 'Practice strokes', level: n >= need ? 'pass' : 'pending', detail: n >= need ? `${n} strokes recorded.` : `${n} of ${need} strokes. Keep going.` })
  const vf = frac(valid, n)
  out.push({
    id: 'valid', label: 'Strokes accepted', level: vf >= 0.8 ? 'pass' : vf >= 0.5 ? 'warn' : 'fail',
    detail: `${valid} of ${n} strokes were accepted. ${vf >= 0.8 ? '' : 'Rejected strokes point to address detection or sensor noise. See the Detection tab.'}`.trim(),
  })
  const grip = strokes.filter((s) => Number.isFinite(s.metrics.handle_head_ratio))
  if (grip.length) {
    const loose = grip.filter((s) => s.flags.some((f) => f.code === 'grip_rigid')).length
    out.push({ id: 'grip', label: 'Grip sensor tight', level: loose === 0 ? 'pass' : frac(loose, grip.length) > 0.3 ? 'fail' : 'warn', detail: loose === 0 ? 'Head and grip angles agree on every stroke.' : `${loose} of ${grip.length} strokes show the sensors disagreeing. Tighten the grip sensor.` })
  }
  const errors = strokes.filter((s) => s.flags.some((f) => f.level === 'error')).length
  if (errors) out.push({ id: 'errors', label: 'Errors in strokes', level: 'fail', detail: `${errors} strokes carry an error flag.` })
  return out
}

export const overall = (checks: Pick<ReadyCheck, 'level'>[]): CheckLevel =>
  checks.some((c) => c.level === 'fail') ? 'fail' : checks.some((c) => c.level === 'warn') ? 'warn' : checks.some((c) => c.level === 'pending') ? 'pending' : 'pass'

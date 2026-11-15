/** Words and scale for the side view. Height is estimated from the accelerometer, so claims stay small. */
import { defaultOf } from '../settings/tuning'
export const HEIGHT_ERROR_MM = defaultOf('heightErrorMm')

export function liftLine(liftMm: number): string {
  const a = Math.abs(liftMm)
  if (a < 1) return 'The head stays level at the top of the backswing.'
  if (liftMm < 0) return `The estimate puts the head ${a.toFixed(0)} mm below set-up height at the top. Treat it as level.`
  return `The head lifts ${a.toFixed(0)} mm at the top of the backswing.`
}

/** Height magnification so a few millimetres of lift reads against a path hundreds of millimetres long. */
export function heightScale(zAbsMm: number, spanMm: number): number {
  return Math.round(Math.min(40, Math.max(1, (0.12 * spanMm) / Math.max(zAbsMm, 1))))
}

/**
 * Putting arc. The arc angle is how far the putter face turns between address and the top of the backswing.
 * A straight-back, straight-through stroke is 0°. Arc templates for practice run from 12° to 24° in steps of 3°.
 * The template makers do not state how their angle is defined, so this definition is ours. Check it against your own template.
 */

export const ARC_MAX = 24
export const ARC_STEP = 3
/** 0, 3, 6, ... 24. */
export const ARC_STEPS: number[] = Array.from({ length: ARC_MAX / ARC_STEP + 1 }, (_, i) => i * ARC_STEP)
/** Practice swings needed before an arc can be saved. */
export const MIN_ARC_SWINGS = 5

export interface SwingShape {
  /** The golfer's usual arc angle, degrees. */
  arcDeg: number
  /** Swing to swing spread of the arc when it was measured, degrees. Null when set by hand. */
  spreadDeg: number | null
  /** Swings it was measured from. 0 when set by hand. */
  n: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** The size of the arc for one swing, from the face turn at the top of the backswing. */
export const arcOf = (topTwistDeg: number): number => Math.abs(topTwistDeg)

/** The nearest template angle, 0 to 24 in steps of 3. */
export const nearestTemplate = (arcDeg: number): number => clamp(Math.round(arcDeg / ARC_STEP) * ARC_STEP, 0, ARC_MAX)

const median = (a: number[]): number => {
  const s = [...a].sort((x, y) => x - y)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** The median arc of the swings, and how much they vary. Needs MIN_ARC_SWINGS. Bad values are ignored. */
export function fitArc(arcs: number[]): SwingShape | null {
  const ok = arcs.filter((a) => Number.isFinite(a) && a >= 0 && a <= 60)
  if (ok.length < MIN_ARC_SWINGS) return null
  const m = median(ok)
  // 1.4826 times the median absolute deviation is a spread that one wild swing cannot inflate.
  const spread = 1.4826 * median(ok.map((a) => Math.abs(a - m)))
  return { arcDeg: Math.round(m * 10) / 10, spreadDeg: Math.round(spread * 10) / 10, n: ok.length }
}

/** A saved shape from storage, or null if it is not usable. */
export function normaliseShape(v: unknown): SwingShape | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (typeof o.arcDeg !== 'number' || !Number.isFinite(o.arcDeg) || o.arcDeg < 0 || o.arcDeg > 60) return null
  return {
    arcDeg: o.arcDeg,
    spreadDeg: typeof o.spreadDeg === 'number' && Number.isFinite(o.spreadDeg) && o.spreadDeg >= 0 ? o.spreadDeg : null,
    n: typeof o.n === 'number' && Number.isFinite(o.n) && o.n >= 0 ? Math.round(o.n) : 0,
  }
}

export type ArcVerdict = { ok: true; arcDeg: number } | { ok: false; arcDeg: number; flatter: boolean }

/** Compares one swing with the saved arc. `flatter` is true when the arc was smaller than usual. */
export function judgeArc(topTwistDeg: number, shape: SwingShape, tolDeg: number): ArcVerdict {
  const a = arcOf(topTwistDeg)
  return Math.abs(a - shape.arcDeg) > tolDeg ? { ok: false, arcDeg: a, flatter: a < shape.arcDeg } : { ok: true, arcDeg: a }
}

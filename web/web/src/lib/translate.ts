/**
 * Translation layer: abstract numbers to plain-English lines.
 * Sign convention in the data: positive means left of the target line.
 */
export type Side = 'left' | 'right' | 'centre'

export function sideOf(v: number, eps = 0.05): Side {
  if (Math.abs(v) < eps) return 'centre'
  return v > 0 ? 'left' : 'right'
}

const word = (s: Side) => (s === 'left' ? 'left' : s === 'right' ? 'right' : '')

export function faceLine(deg: number): string {
  const s = sideOf(deg, 0.05)
  return s === 'centre' ? 'Face square' : `Face ${Math.abs(deg).toFixed(1)}° ${word(s)}`
}

export function startLine(missMm: number, distanceM: number): string {
  const s = sideOf(missMm, 1)
  if (s === 'centre') return `Starts on line at ${distanceM.toFixed(1)} m`
  return `Starts ${Math.round(Math.abs(missMm))} mm ${word(s)} at ${distanceM.toFixed(1)} m`
}

export function cupLine(missMm: number, windowMm: number): string {
  const a = Math.abs(missMm)
  if (a <= windowMm * 0.5) return 'Dead centre'
  if (a <= windowMm) return 'Inside the cup edge'
  if (a <= windowMm * 1.5) return 'Just outside the edge'
  return 'Misses the cup'
}

export function tempoLine(ratio: number, band: [number, number]): string {
  const [lo, hi] = band
  const r = ratio.toFixed(1)
  if (ratio < lo) return `Tempo ${r} to 1. Backswing is short for the forward stroke`
  if (ratio > hi) return `Tempo ${r} to 1. Backswing is long for the forward stroke`
  return `Tempo ${r} to 1. In the ${lo} to ${hi} range`
}

export function paceLine(errorM: number): string {
  const a = Math.abs(errorM)
  if (a < 0.05) return 'Pace on target'
  const amount = a < 1 ? `${Math.round(a * 100)} cm` : `${a.toFixed(1)} m`
  return `Would finish ${amount} ${errorM > 0 ? 'long' : 'short'}`
}

/** Face turned since set-up. Positive is left. */
export function turnLine(deg: number): string {
  const s = sideOf(deg, 0.05)
  return s === 'centre' ? 'Back to the set-up angle' : `Turned ${Math.abs(deg).toFixed(1)}° ${word(s)} since set-up`
}

export function loftLine(deltaDeg: number, dynamicLoftDeg: number): string {
  const d = Math.abs(deltaDeg) < 0.05 ? 'No loft change' : `${deltaDeg > 0 ? 'Added' : 'Removed'} ${Math.abs(deltaDeg).toFixed(1)}° of loft`
  return `${d}. Dynamic loft ${dynamicLoftDeg.toFixed(1)}°`
}

/** Lie change. Positive raises the left side as seen from behind the putter. */
export function twistLine(deg: number): string {
  if (Math.abs(deg) < 0.05) return 'No twist'
  return `${deg > 0 ? 'Left' : 'Right'} side ${Math.abs(deg).toFixed(1)}° higher than at set-up`
}

/**
 * Smoothness against the player's own session median. The 15 percent neutral band is a design choice,
 * not a published threshold.
 */
export function smoothLine(jerkNorm: number, medianJerk: number, speedPeaks: number): string {
  if (speedPeaks > 1) return `Stutter: ${speedPeaks} speed peaks in the forward stroke`
  if (!(medianJerk > 0)) return 'Smoothness needs more strokes to compare'
  const pct = Math.round((100 * (jerkNorm - medianJerk)) / medianJerk)
  if (Math.abs(pct) <= 15) return 'Smooth. About your usual'
  return pct < 0 ? `Smoother than usual (${-pct}% less jerk)` : `Jerkier than usual (${pct}% more jerk)`
}

export interface Cov2 {
  sxx: number
  syy: number
  sxy: number
}

export function covariance(xs: number[], ys: number[]): Cov2 {
  const n = xs.length
  if (n < 2) return { sxx: 0, syy: 0, sxy: 0 }
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let sxx = 0, syy = 0, sxy = 0
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2
    syy += (ys[i] - my) ** 2
    sxy += (xs[i] - mx) * (ys[i] - my)
  }
  return { sxx: sxx / (n - 1), syy: syy / (n - 1), sxy: sxy / (n - 1) }
}

/** Chi-square 95th percentile for 2 degrees of freedom, square-rooted. The ellipse holds about 95 percent of a normal cloud. */
export const K95 = Math.sqrt(5.991)

/** Points of the covariance ellipse around a centre. */
export function ellipsePoints(cx: number, cy: number, c: Cov2, k = K95, n = 48): [number, number][] {
  const tr = c.sxx + c.syy
  const det = c.sxx * c.syy - c.sxy ** 2
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det))
  const l1 = Math.max(0, tr / 2 + disc)
  const l2 = Math.max(0, tr / 2 - disc)
  const theta = 0.5 * Math.atan2(2 * c.sxy, c.sxx - c.syy)
  const a = k * Math.sqrt(l1), b = k * Math.sqrt(l2)
  return Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n
    const x = a * Math.cos(t), y = b * Math.sin(t)
    return [cx + x * Math.cos(theta) - y * Math.sin(theta), cy + x * Math.sin(theta) + y * Math.cos(theta)]
  })
}

/**
 * Share of start-line spread that comes from the face, ignoring covariance.
 * Start line = w * face + (1 - w) * path.
 */
export function faceShareOfSpread(sdFace: number, sdPath: number, weight: number): number {
  const a = (weight * sdFace) ** 2
  const b = ((1 - weight) * sdPath) ** 2
  return a + b > 0 ? a / (a + b) : 0.5
}

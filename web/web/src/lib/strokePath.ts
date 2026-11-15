/**
 * The top-down picture of a stroke. The head sensor gives the face direction and the distance travelled along it.
 * Placing each step along the face direction rebuilds the path on the green, the way a dead-reckoned track is drawn.
 * The sideways distance is therefore only as good as the assumption that the face stays square to the path.
 */

export interface TracePoint {
  /** Seconds from the start of the swing. */
  t: number
  /** Distance along the path from address, cm. Negative is back. */
  xCm: number
  /** Head height against address, cm. */
  zCm: number
  /** Face angle against address, degrees. Positive is left. */
  yawDeg: number
  /** 0 backswing, 1 forward swing, 2 follow-through. */
  ph: 0 | 1 | 2
}

export interface PathPoint { t: number; px: number; py: number; yawDeg: number; ph: 0 | 1 | 2 }

const rad = (d: number) => (d * Math.PI) / 180

/** Head position in cm. px runs along the target line, positive towards the hole. py is positive to the left of it. */
export function buildPath(trace: TracePoint[]): PathPoint[] {
  const out: PathPoint[] = []
  let px = 0
  let py = 0
  let prev: TracePoint | null = null
  for (const p of trace) {
    if (!Number.isFinite(p.t) || !Number.isFinite(p.xCm) || !Number.isFinite(p.yawDeg)) continue
    if (prev) {
      const dx = p.xCm - prev.xCm
      const h = rad((p.yawDeg + prev.yawDeg) / 2)
      px += dx * Math.cos(h)
      py += dx * Math.sin(h)
    }
    out.push({ t: p.t, px, py, yawDeg: p.yawDeg, ph: p.ph })
    prev = p
  }
  return out
}

/** Least squares cubic through (u, y). Returns the four coefficients, or null if the points are too few or degenerate. */
function cubicFit(u: number[], y: number[]): number[] | null {
  const n = 4
  const A: number[][] = Array.from({ length: n }, () => new Array(n + 1).fill(0))
  for (let k = 0; k < u.length; k++) {
    const pw = [1, u[k], u[k] ** 2, u[k] ** 3]
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) A[i][j] += pw[i] * pw[j]
      A[i][n] += pw[i] * y[k]
    }
  }
  for (let c = 0; c < n; c++) {
    let piv = c
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r
    if (Math.abs(A[piv][c]) < 1e-12) return null
    ;[A[c], A[piv]] = [A[piv], A[c]]
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c]
      for (let j = c; j <= n; j++) A[r][j] -= f * A[c][j]
    }
  }
  const x = new Array(n).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    let s = A[i][n]
    for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j]
    x[i] = s / A[i][i]
  }
  return x
}

export interface FaceCheck {
  /** Largest gap between the face angle and a smooth curve through its phase, degrees. */
  maxDeg: number
  /** Time of that largest gap, seconds from the start. */
  atS: number
  phase: 'back' | 'forward' | null
  /** One flag per trace point: true where the face was off the smooth curve by more than the tolerance. */
  flagged: boolean[]
  /** Gap from the smooth curve at every point, degrees. 0 where the phase had too few points to fit. */
  residuals: number[]
  ok: boolean
}

const MIN_PHASE_POINTS = 8

/**
 * Finds uneven face turning. In each of the back and forward swings the face angle should move smoothly.
 * A cubic fits a clean turn closely, so what is left over is a kink, a flick or a stall.
 */
export function analyseFace(trace: TracePoint[], tolDeg: number): FaceCheck {
  const flagged = new Array<boolean>(trace.length).fill(false)
  const residuals = new Array<number>(trace.length).fill(0)
  let maxDeg = 0
  let atS = 0
  let phase: 'back' | 'forward' | null = null
  for (const ph of [0, 1] as const) {
    const idx: number[] = []
    trace.forEach((p, i) => { if (p.ph === ph && Number.isFinite(p.yawDeg) && Number.isFinite(p.t)) idx.push(i) })
    if (idx.length < MIN_PHASE_POINTS) continue
    const t0 = trace[idx[0]].t
    const span = trace[idx[idx.length - 1]].t - t0
    if (!(span > 0)) continue
    const u = idx.map((i) => (trace[i].t - t0) / span)
    const c = cubicFit(u, idx.map((i) => trace[i].yawDeg))
    if (!c) continue
    idx.forEach((i, k) => {
      const fit = c[0] + c[1] * u[k] + c[2] * u[k] ** 2 + c[3] * u[k] ** 3
      const r = Math.abs(trace[i].yawDeg - fit)
      residuals[i] = r
      if (r > tolDeg) flagged[i] = true
      if (r > maxDeg) { maxDeg = r; atS = trace[i].t; phase = ph === 0 ? 'back' : 'forward' }
    })
  }
  return { maxDeg, atS, phase, flagged, residuals, ok: !flagged.some(Boolean) }
}

import { useMemo } from 'react'
import { analyseFace, buildPath, type PathPoint, type TracePoint } from '../lib/strokePath'
import { tv } from '../settings/tuning'
import { isLeftHanded, topLayout } from '../lib/handedness'
import { faceWords } from '../lib/impactStats'

const W = 340
const H = 205
const PAD = 22
/** Sideways distances are small, so the path is stretched this much to make the arc visible. Face lines keep their true angles. */
const STRETCH = 2.5
const FACE_LEN = 6

const f1 = (x: number) => x.toFixed(1)
const rad = (d: number) => (d * Math.PI) / 180

interface Props {
  trace: TracePoint[]
  /** Face turn at the top of the backswing, degrees. */
  topTwistDeg: number
  /** Face angle at impact, degrees. Positive is left. */
  twistDeg: number
  backS: number
  fwdS: number
}

/** The stroke seen from above, with the face angle along the arc, and the face angle against time underneath. */
export function StrokeView({ trace, topTwistDeg, twistDeg, backS, fwdS }: Props) {
  const tol = tv('faceWobbleDeg')
  const flipY = topLayout(isLeftHanded()).flipY
  const view = useMemo(() => {
    const path = buildPath(trace)
    const face = analyseFace(trace, tol)
    if (path.length < 2) return null
    const xs = path.map((p) => p.px)
    const ys = path.map((p) => p.py * STRETCH)
    const minX = Math.min(...xs, 0), maxX = Math.max(...xs, 0)
    const minY = Math.min(...ys, 0), maxY = Math.max(...ys, 0)
    const k = Math.min((W - 2 * PAD) / Math.max(1, maxX - minX), (H - 2 * PAD - 30) / Math.max(1, maxY - minY + 2 * FACE_LEN))
    const cx = (W - k * (maxX + minX)) / 2
    const cy = H / 2 - (k * (maxY + minY)) / 2
    const sx = (px: number) => W - (cx + k * px)
    const sy = (py: number) => (flipY ? H - (cy - k * py * STRETCH) : cy - k * py * STRETCH)
    return { path, face, sx, sy, k }
  }, [trace, tol, flipY])
  if (!view) return null
  const { path, face, sx, sy, k } = view

  const line = (pts: PathPoint[]) => pts.map((p) => `${sx(p.px).toFixed(1)},${sy(p.py).toFixed(1)}`).join(' ')
  const phase = (ph: 0 | 1 | 2) => {
    const idx = path.map((p, i) => (p.ph === ph ? i : -1)).filter((i) => i >= 0)
    if (!idx.length) return []
    // Include the point before, so the lines join up.
    const from = Math.max(0, idx[0] - 1)
    return path.slice(from, idx[idx.length - 1] + 1)
  }
  const flagAt = (t: number) => {
    const i = path.reduce((best, p, j) => (Math.abs(p.t - t) < Math.abs(path[best].t - t) ? j : best), 0)
    return { i, p: path[i] }
  }
  // Face lines and time labels every 0.1 s within each of the back and forward swings.
  const marks: { p: PathPoint; label: string; bad: boolean }[] = []
  for (const [lo, hi, ph] of [[0, backS, 0], [backS, backS + fwdS, 1]] as const) {
    for (let t = lo + (ph === 0 ? 0 : 0.1); t <= hi + 1e-6; t += 0.1) {
      const { i, p } = flagAt(t)
      if (Math.abs(p.t - t) > 0.06) continue
      // Back labels every 0.2 s, because the stroke is slow at the start and the labels would pile up. Face lines stay at 0.1 s.
      const label = ph === 0 ? (Math.round(t * 10) % 2 === 0 ? f1(t) : '') : f1(t - backS)
      marks.push({ p, label, bad: face.flagged[i] })
    }
  }
  // Flagged points that fall between the marks still get a red face line.
  const extraBad = path.filter((_, i) => face.flagged[i] && !marks.some((m) => m.p === path[i])).filter((_, n) => n % 3 === 0)

  const faceLine = (p: PathPoint, len: number) => {
    const h = rad(p.yawDeg)
    // The face is square to the direction of the head. On screen the y axis points down.
    const dx = Math.sin(h) * len * k / 2 * (flipY ? -1 : 1)
    const dy = -Math.cos(h) * len * k / 2
    return { x1: sx(p.px) - dx, y1: sy(p.py) - dy, x2: sx(p.px) + dx, y2: sy(p.py) + dy }
  }

  const arc = Math.abs(topTwistDeg)
  const side = (d: number) => faceWords(d, isLeftHanded())
  const unevenText = face.ok ? 'Face turned smoothly.' : `Face turned unevenly in the ${face.phase === 'back' ? 'backswing' : 'forward swing'}, up to ${f1(face.maxDeg)}° off a smooth turn.`
  const desc = `Stroke from above. Arc ${f1(arc)} degrees. Backswing ${backS.toFixed(2)} seconds, forward swing ${fwdS.toFixed(2)} seconds. Face at impact ${side(twistDeg)}. ${unevenText}`

  // Face angle against time.
  const ang = trace.filter((p) => Number.isFinite(p.yawDeg))
  const tMax = Math.max(0.1, ang[ang.length - 1]?.t ?? 0.1)
  const yMax = Math.max(3, ...ang.map((p) => Math.abs(p.yawDeg))) * 1.15
  const SH = 84
  const gx = (t: number) => 28 + ((W - 40) * t) / tMax
  const gy = (a: number) => SH / 2 - (a / yMax) * (SH / 2 - 8)
  const seg = (ph: 0 | 1 | 2) => ang.filter((p) => p.ph === ph).map((p) => `${gx(p.t).toFixed(1)},${gy(p.yawDeg).toFixed(1)}`).join(' ')
  const joinPrev = (ph: 1 | 2) => { const p = ang.filter((q) => q.ph === ph - 1).pop(); return p ? `${gx(p.t).toFixed(1)},${gy(p.yawDeg).toFixed(1)} ` : '' }

  return (
    <figure className="pl-stroke" aria-label="Stroke from above">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={desc}>
        <line x1={PAD / 2} x2={W - PAD / 2} y1={sy(0)} y2={sy(0)} className="pl-st-target" />
        <text x={PAD / 2} y={sy(0) + (flipY ? 14 : -6)} className="pl-st-small">← hole · target line</text>
        <polyline points={line(phase(0))} className="pl-st-back" fill="none" />
        <polyline points={line(phase(1))} className="pl-st-fwd" fill="none" />
        <polyline points={line(phase(2))} className="pl-st-follow" fill="none" />
        <circle cx={sx(0)} cy={sy(0)} r={4.5} className="pl-st-ball" />
        {extraBad.map((p) => { const l = faceLine(p, FACE_LEN); return <line key={p.t} {...l} className="pl-st-face" data-bad /> })}
        {marks.map((m) => {
          const l = faceLine(m.p, FACE_LEN)
          const above = m.p.ph === 0
          return (
            <g key={`${m.p.ph}-${m.p.t}`}>
              <line {...l} className="pl-st-face" data-ph={m.p.ph} data-bad={m.bad || undefined} />
              <circle cx={sx(m.p.px)} cy={sy(m.p.py)} r={2.2} className="pl-st-dot" data-ph={m.p.ph} />
              {m.label && <text x={sx(m.p.px)} y={sy(m.p.py) + (flipY ? -1 : 1) * (above ? -(FACE_LEN * k) / 2 - 4 : (FACE_LEN * k) / 2 + 11)} textAnchor="middle" className="pl-st-small" data-ph={m.p.ph}>{m.label}</text>}
            </g>
          )
        })}
        <text x={W - PAD / 2} y={14} textAnchor="end" className="pl-st-key" data-ph="0">Back {backS.toFixed(2)} s</text>
        <text x={PAD / 2} y={14} textAnchor="start" className="pl-st-key" data-ph="1">Forward {fwdS.toFixed(2)} s</text>
      </svg>
      <svg viewBox={`0 0 ${W} ${SH}`} role="img" aria-label="Face angle against time" className="pl-st-graph">
        <line x1={28} x2={W - 12} y1={gy(0)} y2={gy(0)} className="pl-st-target" />
        <text x={2} y={gy(0) + 3} className="pl-st-small">0°</text>
        <text x={2} y={12} className="pl-st-small">{isLeftHanded() ? 'open' : 'closed'}</text>
        <text x={2} y={SH - 3} className="pl-st-small">{isLeftHanded() ? 'closed' : 'open'}</text>
        <polyline points={seg(0)} className="pl-st-back" fill="none" />
        <polyline points={joinPrev(1) + seg(1)} className="pl-st-fwd" fill="none" />
        <polyline points={joinPrev(2) + seg(2)} className="pl-st-follow" fill="none" />
        {ang.map((p, i) => (face.flagged[i] ? <circle key={p.t} cx={gx(p.t)} cy={gy(p.yawDeg)} r={3} className="pl-st-badpt" /> : null))}
      </svg>
      <figcaption>
        <strong>Arc {f1(arc)}°</strong> · face at impact {side(twistDeg)}. <span data-bad={!face.ok || undefined}>{unevenText}</span>
        <br /><span className="pl-set-meta">Drawn from the face direction and distance. Sideways is stretched ×{STRETCH}. Face lines show the true angle.</span>
      </figcaption>
    </figure>
  )
}

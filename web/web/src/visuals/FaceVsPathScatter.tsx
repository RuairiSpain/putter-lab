import { useMemo } from 'react'
import { covariance, ellipsePoints, faceShareOfSpread } from '../lib/ellipse'
import { mean, sd } from '../lib/stats'
import './plots.css'

export interface ScatterPoint {
  id: string
  /** Path angle at impact, degrees. Positive is left. */
  pathDeg: number
  /** Face angle at impact, degrees. Positive is left. */
  faceDeg: number
}

export interface FaceVsPathScatterProps {
  points: ScatterPoint[]
  selectedId?: string
  /** Weight of the face in the start line. */
  faceWeight: number
  /** Start line error that still drops, in degrees. */
  toleranceDeg: number
  onSelect?: (id: string) => void
}

const W = 300, H = 300, M = 36

export function faceVsPathLine(points: ScatterPoint[], w: number): string {
  if (points.length < 5) return 'Needs 5 strokes to compare face and path.'
  const sf = sd(points.map((p) => p.faceDeg)), sp = sd(points.map((p) => p.pathDeg))
  const share = Math.round(100 * faceShareOfSpread(sf, sp, w))
  return `Face causes about ${share}% of your start line spread, path ${100 - share}%. Covariance is ignored.`
}

/** Face against path at impact. The diagonal band is where the start line still drops. */
export function FaceVsPathScatter({ points, selectedId, faceWeight: w, toleranceDeg: tol, onSelect }: FaceVsPathScatterProps) {
  const R = useMemo(() => {
    const m = Math.max(2, tol * 2.5, ...points.flatMap((p) => [Math.abs(p.pathDeg), Math.abs(p.faceDeg)]))
    return Math.ceil(m * 1.1)
  }, [points, tol])
  const x = (v: number) => M + ((Math.max(-R, Math.min(R, v)) + R) / (2 * R)) * (W - 2 * M)
  const y = (v: number) => H - M - ((Math.max(-R, Math.min(R, v)) + R) / (2 * R)) * (H - 2 * M)
  // Start line = w*F + (1-w)*P. Band edges are F = (+-tol - (1-w)*P) / w.
  const edge = (sign: number, p: number) => (sign * tol - (1 - w) * p) / w
  const band = [[-R, edge(1, -R)], [R, edge(1, R)], [R, edge(-1, R)], [-R, edge(-1, -R)]]
    .map(([px, py]) => `${x(px)},${y(py)}`).join(' ')
  const ell = useMemo(() => {
    if (points.length < 3) return null
    const xs = points.map((p) => p.pathDeg), ys = points.map((p) => p.faceDeg)
    return ellipsePoints(mean(xs), mean(ys), covariance(xs, ys)).map(([a, b]) => `${x(a)},${y(b)}`).join(' ')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, R])
  const mx = points.length ? mean(points.map((p) => p.pathDeg)) : 0
  const my = points.length ? mean(points.map((p) => p.faceDeg)) : 0
  const inBand = (p: ScatterPoint) => Math.abs(w * p.faceDeg + (1 - w) * p.pathDeg) <= tol
  const nIn = points.filter(inBand).length
  const ticks = [-R, 0, R]
  return (
    <figure className="pl-scatter" aria-label={`Face against path, ${nIn} of ${points.length} start lines inside the band`}>
      <svg viewBox={`0 0 ${W} ${H}`} className="pl-plot" role="img">
        <title>Face angle against path angle at impact</title>
        <defs><clipPath id="pl-sc-clip"><rect x={M} y={M} width={W - 2 * M} height={H - 2 * M} /></clipPath></defs>
        <rect x={M} y={M} width={W - 2 * M} height={H - 2 * M} className="pl-sc-frame" />
        <polygon points={band} className="pl-sc-band" clipPath="url(#pl-sc-clip)" />
        <line x1={x(0)} y1={M} x2={x(0)} y2={H - M} className="pl-zero" />
        <line x1={M} y1={y(0)} x2={W - M} y2={y(0)} className="pl-zero" />
        {ell && <polygon points={ell} className="pl-sc-ellipse" clipPath="url(#pl-sc-clip)" />}
        {points.length > 0 && (
          <g className="pl-sc-mean">
            <line x1={x(mx) - 6} y1={y(my)} x2={x(mx) + 6} y2={y(my)} />
            <line x1={x(mx)} y1={y(my) - 6} x2={x(mx)} y2={y(my) + 6} />
          </g>
        )}
        {points.map((p) => {
          const sel = p.id === selectedId, ok = inBand(p)
          const cx = x(p.pathDeg), cy = y(p.faceDeg)
          return (
            <g key={p.id} className={`pl-sc-pt ${ok ? 'pl-t-good' : 'pl-t-miss'}${sel ? ' pl-sc-sel' : ''}`} transform={`translate(${cx} ${cy})`}
               role="button" tabIndex={0} aria-label={`Stroke ${p.id}, face ${p.faceDeg.toFixed(1)}°, path ${p.pathDeg.toFixed(1)}°, ${ok ? 'inside' : 'outside'} band`}
               onClick={() => onSelect?.(p.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect?.(p.id)}>
              <circle r={14} className="pl-hit" />
              {ok ? <circle r={sel ? 6 : 4.5} /> : <rect x={-4.5} y={-4.5} width={9} height={9} transform="rotate(45)" />}
            </g>
          )
        })}
        {ticks.map((t) => (
          <g key={t}>
            <text x={x(t)} y={H - M + 14} textAnchor="middle" className="pl-axis-text">{t}°</text>
            <text x={M - 6} y={y(t) + 3} textAnchor="end" className="pl-axis-text">{t}°</text>
          </g>
        ))}
        <text x={W / 2} y={H - 6} textAnchor="middle" className="pl-axis-title">Path, left is positive</text>
        <text transform={`translate(10 ${H / 2}) rotate(-90)`} textAnchor="middle" className="pl-axis-title">Face</text>
      </svg>
      <figcaption className="pl-caption">{faceVsPathLine(points, w)}</figcaption>
      <div className="pl-legend">
        <span><span className="pl-swatch pl-sw-band" />Start line drops</span>
        <span>● inside band</span><span>◆ outside band</span>
        <span>Ring: 95% of strokes. +: mean</span>
      </div>
    </figure>
  )
}

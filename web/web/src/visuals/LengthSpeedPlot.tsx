import { useMemo } from 'react'
import { lengthForSpeed, linearFit } from '../lib/drift'
import { niceTicks } from '../lib/series'
import { tv } from '../settings/tuning'
import './plots.css'

export interface LenSpeedPoint { id: string; lengthMm: number; speedMs: number }

export interface LengthSpeedPlotProps {
  points: LenSpeedPoint[]
  /** Head speed that rolls the ball to the target. */
  neededMs: number
  /** Speeds that still roll within the pace tolerance. */
  band: [number, number]
  distanceM: number
  selectedId?: string
  onSelect?: (id: string) => void
}

const W = 300, H = 220, ML = 42, MR = 10, MT = 10, MB = 34

/** Forward stroke length against impact speed. The green band is the speed range that finishes at the target. */
export function LengthSpeedPlot({ points, neededMs, band, distanceM, selectedId, onSelect }: LengthSpeedPlotProps) {
  const g = useMemo(() => {
    const L = points.map((p) => p.lengthMm), S = points.map((p) => p.speedMs)
    const xlo = Math.min(...L, 60) * 0.9, xhi = Math.max(...L, 120) * 1.05
    const ylo = Math.min(...S, band[0]) * 0.9, yhi = Math.max(...S, band[1]) * 1.1
    return { xlo, xhi, ylo, yhi, fit: linearFit(L, S), xt: niceTicks(xlo, xhi, 5), yt: niceTicks(ylo, yhi, 5) }
  }, [points, band])
  const x = (v: number) => ML + ((v - g.xlo) / (g.xhi - g.xlo)) * (W - ML - MR)
  const y = (v: number) => MT + (1 - (v - g.ylo) / (g.yhi - g.ylo)) * (H - MT - MB)
  const need = g.fit && g.fit.r2 >= tv('lengthFitR2') ? lengthForSpeed(g.fit, neededMs) : null
  const caption = points.length < tv('lengthFitMin') ? `Needs ${tv('lengthFitMin')} strokes to fit length against speed.`
    : !g.fit || g.fit.slope <= 0 || g.fit.r2 < tv('lengthFitR2') ? 'Your stroke length barely changes your speed here, so a length cannot be recommended.'
    : need == null ? '' : `About ${Math.round(need)} mm of forward stroke gives ${neededMs.toFixed(2)} m/s for ${distanceM.toFixed(1)} m. Fit explains ${Math.round(100 * g.fit.r2)}% of the speed.`
  const inBand = (s: number) => s >= band[0] && s <= band[1]
  return (
    <figure className="pl-ls" aria-label="Forward stroke length against impact speed">
      <svg viewBox={`0 0 ${W} ${H}`} className="pl-plot" role="img">
        <title>Stroke length against impact speed</title>
        {g.yt.map((t) => <g key={`y${t}`}><line x1={ML} x2={W - MR} y1={y(t)} y2={y(t)} className="pl-grid" /><text x={ML - 5} y={y(t) + 3} textAnchor="end" className="pl-axis-text">{+t.toFixed(2)}</text></g>)}
        {g.xt.map((t) => <text key={`x${t}`} x={x(t)} y={H - MB + 14} textAnchor="middle" className="pl-axis-text">{t}</text>)}
        <rect x={ML} width={W - ML - MR} y={y(band[1])} height={Math.max(1, y(band[0]) - y(band[1]))} className="pl-sc-band" />
        <line x1={ML} x2={W - MR} y1={y(neededMs)} y2={y(neededMs)} className="pl-rd-target" />
        {g.fit && points.length >= tv('lengthFitMin') && <line x1={x(g.xlo)} y1={y(g.fit.slope * g.xlo + g.fit.intercept)} x2={x(g.xhi)} y2={y(g.fit.slope * g.xhi + g.fit.intercept)} className="pl-sc-ellipse" />}
        {points.map((p) => {
          const ok = inBand(p.speedMs), sel = p.id === selectedId
          return (
            <g key={p.id} transform={`translate(${x(p.lengthMm)} ${y(p.speedMs)})`} role="button" tabIndex={0} aria-label={`Stroke ${p.id}, ${Math.round(p.lengthMm)} mm, ${p.speedMs.toFixed(2)} m/s, ${ok ? 'right pace' : 'off pace'}`}
               className={`pl-sc-pt ${ok ? 'pl-t-good' : 'pl-t-miss'}${sel ? ' pl-sc-sel' : ''}`} onClick={() => onSelect?.(p.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect?.(p.id)}>
              <circle r={14} className="pl-hit" />
              {ok ? <circle r={sel ? 6 : 4.5} /> : <rect x={-4.5} y={-4.5} width={9} height={9} transform="rotate(45)" />}
            </g>
          )
        })}
        <text x={W / 2} y={H - 4} textAnchor="middle" className="pl-axis-title">Forward stroke length, mm</text>
        <text transform={`translate(10 ${H / 2 - 10}) rotate(-90)`} textAnchor="middle" className="pl-axis-title">Impact speed, m/s</text>
      </svg>
      <figcaption className="pl-caption">{caption}</figcaption>
      <div className="pl-legend"><span><span className="pl-swatch pl-sw-band" />Right pace band</span><span>● in band</span><span>◆ outside</span><span>Dashed: fit</span></div>
    </figure>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import type { PhaseTimes } from '../contract/types'
import { sideOf } from '../lib/translate'
import { advance, frameAt, phaseAt, sidewaysScale, type ReplaySeries } from '../lib/replay'
import { extent } from '../lib/series'
import { tv } from '../settings/tuning'
import './plots.css'

export interface StrokeReplayProps {
  series: ReplaySeries
  phases: PhaseTimes
  ballDiameterMm?: number
  /** Handle path from the grip sensor, on the same time base as the series. */
  hands?: { x_mm: number[]; y_mm: number[] } | null
}

const rad = (d: number) => (d * Math.PI) / 180
const SPEEDS = [0.25, 0.5, 1]
const faceMagnify = () => tv('faceMagnify')

/** Top-down replay. Play it, or drag the slider to a moment. The red line is the face direction, shown ×8. */
export function StrokeReplay({ series, phases, ballDiameterMm = 42.67, hands }: StrokeReplayProps) {
  const t0 = phases.start_ms - 40, t1 = phases.end_ms
  const [t, setT] = useState(t0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(0.5)
  const tRef = useRef(t)
  tRef.current = t

  useEffect(() => { setT(t0); setPlaying(false) }, [series, t0])

  useEffect(() => {
    if (!playing) return
    let raf = 0, last = performance.now()
    const tick = (now: number) => {
      const r = advance(tRef.current, now - last, speed, t1)
      last = now
      setT(r.t)
      if (r.done) setPlaying(false)
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, t1])

  const g = useMemo(() => {
    const i0 = series.t_ms.findIndex((v) => v >= t0)
    const ie = series.t_ms.findIndex((v) => v >= t1)
    const a = Math.max(0, i0), b = ie < 0 ? series.t_ms.length - 1 : ie
    const [xa, xb] = extent(series.x_mm.slice(a, b + 1))
    const yAbs = Math.max(...series.y_mm.slice(a, b + 1).map(Math.abs), 1)
    const span = Math.max(xb - Math.min(xa, 0), 50)
    const scale = sidewaysScale(yAbs, span)
    return { a, b, xa, xb, scale, half: Math.max(yAbs * scale, 18) + 12, vmax: Math.max(...series.speed_m_s.slice(a, b + 1), 1e-6) }
  }, [series, t0, t1])

  const f = frameAt(series, t)
  const sy = (y: number) => -y * g.scale
  const vx0 = Math.min(g.xa, 0) - 20, vx1 = Math.max(g.xb, ballDiameterMm) + 20
  const unit = (vx1 - vx0) / 42
  const L = Math.min(60, (vx1 - vx0) * 0.25)
  const ang = Math.atan(Math.tan(rad(f.yawDeg * faceMagnify())) * 1)
  const trail = (() => { let d = ''; for (let i = g.a; i <= Math.min(f.i, g.b); i++) d += `${i === g.a ? 'M' : 'L'}${series.x_mm[i].toFixed(1)} ${sy(series.y_mm[i]).toFixed(1)}`; return d })()
  const full = (() => { let d = ''; for (let i = g.a; i <= g.b; i++) d += `${i === g.a ? 'M' : 'L'}${series.x_mm[i].toFixed(1)} ${sy(series.y_mm[i]).toFixed(1)}`; return d })()
  const phase = phaseAt(phases, t)
  const hasHands = !!hands && hands.x_mm.length === series.t_ms.length
  const hx = hasHands ? hands!.x_mm[f.i] : 0, hy = hasHands ? sy(hands!.y_mm[f.i]) : 0
  const handTrail = hasHands ? (() => { let d = ''; for (let i = g.a; i <= g.b; i++) d += `${i === g.a ? 'M' : 'L'}${hands!.x_mm[i].toFixed(1)} ${sy(hands!.y_mm[i]).toFixed(1)}`; return d })() : ''
  const side = sideOf(f.yawDeg)
  const faceText = side === 'centre' ? 'face square' : `face ${Math.abs(f.yawDeg).toFixed(1)}° ${side}`

  return (
    <figure className="pl-replay" aria-label="Stroke replay from above">
      <svg viewBox={`${vx0} ${-g.half} ${vx1 - vx0} ${2 * g.half}`} className="pl-overhead" role="img">
        <title>Stroke replay</title>
        <line className="pl-oh-target" vectorEffect="non-scaling-stroke" x1={vx0} x2={vx1} y1={0} y2={0} />
        <path className="pl-oh-ghost" vectorEffect="non-scaling-stroke" d={full} />
        <path className="pl-oh-seg" vectorEffect="non-scaling-stroke" d={trail} style={{ stroke: 'var(--pl-accent)' }} />
        <circle className="pl-oh-ball" vectorEffect="non-scaling-stroke" cx={ballDiameterMm / 2} cy={0} r={ballDiameterMm / 2} />
        <line className="pl-oh-face" vectorEffect="non-scaling-stroke" x1={f.x} y1={sy(f.y)} x2={f.x + Math.cos(ang) * L} y2={sy(f.y) - Math.sin(ang) * L} />
        {hasHands && <><path className="pl-oh-ghost" vectorEffect="non-scaling-stroke" d={handTrail} /><line className="pl-rp-shaft" vectorEffect="non-scaling-stroke" x1={f.x} y1={sy(f.y)} x2={hx} y2={hy} /><rect className="pl-rp-hand" vectorEffect="non-scaling-stroke" x={hx - unit * 1.3} y={hy - unit * 1.3} width={unit * 2.6} height={unit * 2.6} /></>}
        <circle className="pl-rp-head" vectorEffect="non-scaling-stroke" cx={f.x} cy={sy(f.y)} r={unit * 1.4} />
      </svg>
      <div className="pl-rp-bar" aria-hidden="true"><span style={{ width: `${Math.round((100 * f.speed) / g.vmax)}%` }} /></div>
      <div className="pl-rp-controls">
        <button type="button" onClick={() => { if (!playing && t >= t1) setT(t0); setPlaying((p) => !p) }} aria-label={playing ? 'Pause replay' : 'Play replay'}>{playing ? 'Pause' : 'Play'}</button>
        <input type="range" min={t0} max={t1} step={1} value={Math.round(t)} aria-label="Stroke time" onChange={(e) => { setPlaying(false); setT(Number(e.target.value)) }} />
        <select value={speed} aria-label="Replay speed" onChange={(e) => setSpeed(Number(e.target.value))}>{SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}</select>
      </div>
      <figcaption className="pl-caption">{phase}. {Math.round(t)} ms from impact, {f.speed.toFixed(2)} m/s, {faceText}. Sideways ×{g.scale}, face angle ×{faceMagnify()}.{hasHands ? ' Square is the handle.' : ''}</figcaption>
    </figure>
  )
}

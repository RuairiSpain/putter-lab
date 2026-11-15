import { useState } from 'react'
import { analyseFace, type TracePoint } from '../lib/strokePath'
import { faceStages } from '../lib/lab'
import { closureRateDps, faceWords, offlineAtHoleCm, rotationWords, sideWords, upDownWords } from '../lib/impactStats'
import type { SwingMetrics } from '../lib/swing'
import { tv } from '../settings/tuning'
import { isLeftHanded, topLayout } from '../lib/handedness'
import { StrokeView } from './StrokeView'

const W = 340
const ANGLE_X = 4
/** Largest angle drawn, so a wild reading stays inside the picture. */
const DRAW_MAX = 25
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const f1 = (x: number) => x.toFixed(1)
const rad = (d: number) => (d * Math.PI) / 180

/** The putter seen from above at the moment of impact, with the target line, the path and the face. Angles are drawn ×4. */
export function ImpactView({ m, distanceM }: { m: SwingMetrics; distanceM: number }) {
  const face = clamp(m.twistDeg * ANGLE_X, -DRAW_MAX, DRAW_MAX)
  const path = clamp(m.pathDeg * ANGLE_X, -DRAW_MAX, DRAW_MAX)
  const rate = closureRateDps(m.trace, m.backS + m.fwdS)
  const cx = 215
  const cy = 98
  const x0 = 30
  const y0 = cy + (cx - x0) * Math.tan(rad(path))
  const ftp = m.twistDeg - m.pathDeg
  const off = offlineAtHoleCm(m.twistDeg, distanceM)
  const lh = isLeftHanded()
  const flipY = topLayout(lh).flipY
  const desc = `Impact from above. Face to target ${faceWords(m.twistDeg, lh)}. Path ${sideWords(m.pathDeg)}. Face to path ${faceWords(ftp, lh)}. Face rotation ${Math.round(Math.abs(rate))} degrees a second.`
  return (
    <figure className="pl-stroke">
      <svg viewBox={`0 0 ${W} 190`} role="img" aria-label={desc}>
        <g transform={flipY ? `rotate(180 ${W / 2} ${cy})` : `translate(${W} 0) scale(-1 1)`} data-hand={flipY ? 'left' : 'right'}>
          <line x1="12" x2={W - 12} y1={cy} y2={cy} className="pl-st-target" />
          <line x1={x0} y1={y0} x2={cx} y2={cy} className="pl-im-path" />
          <circle cx={cx + 52} cy={cy} r="10" className="pl-st-ball" />
          <g transform={`rotate(${-face} ${cx} ${cy})`}>
            <rect x={cx - 9} y={cy - 32} width="14" height="64" rx="3" className="pl-im-head" />
            <line x1={cx + 5} x2={cx + 5} y1={cy - 46} y2={cy + 46} className="pl-im-face" />
          </g>
        </g>
        <text x="12" y="20" className="pl-st-key" data-ph="1">Path {sideWords(m.pathDeg)}</text>
        <text x={W - 12} y="20" textAnchor="end" className="pl-st-key" data-ph="0">Face {faceWords(m.twistDeg, lh)}</text>
        <text x="12" y="182" className="pl-st-small">Face to path {faceWords(ftp, lh)}</text>
        <text x={W - 12} y="182" textAnchor="end" className="pl-st-small">Face {Math.round(Math.abs(rate))}°/s {rotationWords(rate, lh)}</text>
      </svg>
      <figcaption>
        <strong>Face {faceWords(m.twistDeg, lh)}</strong> {Math.abs(off) < 0.5 ? `sends the ball on line from ${f1(distanceM)} m.` : `sends the ball about ${f1(Math.abs(off))} cm ${off >= 0 ? 'left' : 'right'} of the hole from ${f1(distanceM)} m.`}
        <br /><span className="pl-set-meta">Angles are drawn ×{ANGLE_X}. Path is an estimate from the movement of the head.</span>
      </figcaption>
    </figure>
  )
}

const H = 186
const PAD = 26
/** The stroke from the side: head height along the stroke, with the impact height and the follow-through peak marked. */
export function SideView({ m }: { m: SwingMetrics }) {
  const tr = m.trace.filter((p) => Number.isFinite(p.xCm) && Number.isFinite(p.zCm))
  if (tr.length < 3) return null
  const xs = tr.map((p) => p.xCm)
  const zs = [...tr.map((p) => p.zCm), 0]
  const minX = Math.min(...xs), maxX = Math.max(...xs)
  const minZ = Math.min(...zs), maxZ = Math.max(...zs)
  const k = (W - 2 * PAD) / Math.max(1, maxX - minX)
  // Height changes are a centimetre or two, so the vertical scale is much larger than the horizontal one.
  const kz = (H - 2 * PAD - 18) / Math.max(1, maxZ - minZ)
  const stretch = kz / k
  const sx = (x: number) => W - PAD - k * (x - minX)
  const sy = (z: number) => H - PAD - kz * (z - minZ)
  const pts = (ph: 0 | 1 | 2, join = false) => {
    const idx = tr.map((p, i) => (p.ph === ph ? i : -1)).filter((i) => i >= 0)
    if (!idx.length) return ''
    const from = join ? Math.max(0, idx[0] - 1) : idx[0]
    return tr.slice(from, idx[idx.length - 1] + 1).map((p) => `${sx(p.xCm).toFixed(1)},${sy(p.zCm).toFixed(1)}`).join(' ')
  }
  const follow = tr.filter((p) => p.ph === 2)
  const peak = follow.reduce((b, p) => (p.zCm > b.zCm ? p : b), { xCm: 0, zCm: m.zImpactCm, t: 0, yawDeg: 0, ph: 2 as const })
  const iImp = tr.findIndex((p) => p.ph === 2)
  const a = tr[Math.max(0, iImp - 2)], b = tr[Math.min(tr.length - 1, iImp + 1)]
  const dx = sx(b.xCm) - sx(a.xCm), dy = sy(b.zCm) - sy(a.zCm)
  const len = Math.hypot(dx, dy) || 1
  const ix = sx(0), iy = sy(m.zImpactCm)
  const desc = `Stroke from the side. Head height at impact ${upDownWords(m.zImpactCm, ' centimetres')} of address. Follow-through peak ${upDownWords(m.followPeakCm, ' centimetres')}. Attack angle ${upDownWords(m.attackDeg, ' degrees')}.`
  return (
    <figure className="pl-stroke">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={desc}>
        <line x1="10" x2={W - 10} y1={sy(0)} y2={sy(0)} className="pl-st-target" />
        <text x={W - 10} y={sy(0) + 12} textAnchor="end" className="pl-st-small">Address height</text>
        <polyline points={pts(0)} className="pl-st-back" fill="none" />
        <polyline points={pts(1, true)} className="pl-st-fwd" fill="none" />
        <polyline points={pts(2, true)} className="pl-st-follow" fill="none" />
        <line x1={ix} x2={ix} y1={sy(minZ)} y2={sy(maxZ)} className="pl-st-target" />
        <circle cx={ix} cy={iy} r="5" className="pl-st-ball" />
        {(() => {
          const ux = dx / len, uy = dy / len
          const ex = ix + ux * 30, ey = iy + uy * 30
          return (
            <g className="pl-st-attack" aria-hidden="true">
              <line x1={ix} y1={iy} x2={ex} y2={ey} />
              <polygon points={`${ex + ux * 7},${ey + uy * 7} ${ex - uy * 4},${ey + ux * 4} ${ex + uy * 4},${ey - ux * 4}`} />
            </g>
          )
        })()}
        <circle cx={sx(peak.xCm)} cy={sy(peak.zCm)} r="4" className="pl-st-dot" data-ph="1" />
        <text x={W / 2} y={H - 6} textAnchor="middle" className="pl-st-small">Impact {upDownWords(m.zImpactCm, ' cm')} · follow-through peak {upDownWords(m.followPeakCm, ' cm')}</text>
        <text x={W - 12} y="14" textAnchor="end" className="pl-st-key" data-ph="0">Back</text>
        <text x="12" y="14" textAnchor="start" className="pl-st-key" data-ph="1">Forward</text>
      </svg>
      <figcaption>
        <strong>Attack {upDownWords(m.attackDeg, "°")}</strong> at impact (amber arrow). Head {upDownWords(m.zImpactCm, ' cm')} of address at impact, {upDownWords(m.followPeakCm, ' cm')} at the follow-through peak.
        <br /><span className="pl-set-meta">Height is stretched ×{Math.round(stretch)} and is good to about a centimetre at best.</span>
      </figcaption>
    </figure>
  )
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)

/** The face angle at every sample, one tick each, for the back and for the forward swing. Colour is the gap from a smooth turn. */
export function FaceStrips({ trace, tol }: { trace: TracePoint[]; tol: number }) {
  const face = analyseFace(trace, tol)
  const lh = isLeftHanded()
  const st = faceStages(trace)
  const maxAbs = Math.max(2, ...trace.map((p) => Math.abs(p.yawDeg)))
  const rows: { ph: 0 | 1; label: string }[] = [{ ph: 0, label: 'Back' }, { ph: 1, label: 'Forward' }]
  const RH = 64
  return (
    <figure className="pl-stroke">
      <svg viewBox={`0 0 ${W} ${RH * 2 + 14}`} role="img" aria-label={`Face angle at each moment. ${face.ok ? 'Smooth.' : `Uneven, up to ${f1(face.maxDeg)} degrees off a smooth turn.`}`}>
        {rows.map((r, ri) => {
          const idx = trace.map((p, i) => (p.ph === r.ph ? i : -1)).filter((i) => i >= 0)
          const t0 = idx.length ? trace[idx[0]].t : 0
          const span = idx.length ? Math.max(0.05, trace[idx[idx.length - 1]].t - t0) : 1
          const base = ri * (RH + 8) + RH / 2 + 6
          const avg = mean(idx.map((i) => trace[i].yawDeg))
          return (
            <g key={r.label}>
              <line x1="48" x2={W - 8} y1={base} y2={base} className="pl-st-target" />
              <text x="4" y={base - 4} className="pl-st-key" data-ph={r.ph}>{r.label}</text>
              <text x="4" y={base + 10} className="pl-st-small">{faceWords(avg, lh)}</text>
              {idx.map((i) => {
                const p = trace[i]
                const x = 48 + ((W - 60) * (p.t - t0)) / span
                const h = (p.yawDeg / maxAbs) * (RH / 2 - 4)
                const res = face.residuals[i]
                const band = res > tol ? 'out' : res > tol / 2 ? 'warn' : 'ok'
                return <line key={i} x1={x} x2={x} y1={base} y2={base - h} className="pl-fs-tick" data-band={band} />
              })}
            </g>
          )
        })}
      </svg>
      <figcaption>
        {st && <><strong>Start {faceWords(st.startDeg, lh)} · Impact {faceWords(st.impactDeg, lh)} · End {faceWords(st.endDeg, lh)}</strong><br /></>}
        Each tick is the face angle at that moment. Up is {lh ? 'open' : 'closed'}. <span className="pl-fs-key" data-band="ok">Green</span> is a smooth turn, <span className="pl-fs-key" data-band="warn">amber</span> is half the limit off, <span className="pl-fs-key" data-band="out">red</span> is past it.
      </figcaption>
    </figure>
  )
}

type Tab = 'above' | 'impact' | 'side' | 'face'
const TABS: { id: Tab; label: string }[] = [{ id: 'above', label: 'Above' }, { id: 'impact', label: 'Impact' }, { id: 'side', label: 'Side' }, { id: 'face', label: 'Face' }]

/** The four views of a finished swing, one at a time. */
export function StrokeTabs({ m, distanceM }: { m: SwingMetrics; distanceM: number }) {
  const [tab, setTab] = useState<Tab>('above')
  if (!m.trace || m.trace.length < 9) return null
  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab)
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null
    if (next == null) return
    e.preventDefault()
    const id = TABS[(next + TABS.length) % TABS.length].id
    setTab(id)
    requestAnimationFrame(() => document.getElementById(`view-${id}`)?.focus())
  }
  const tol = tv('faceWobbleDeg')
  return (
    <section className="pl-views" aria-label="Swing views">
      <div role="tablist" aria-label="View" className="pl-tabs4" onKeyDown={onKey}>
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`view-${t.id}`} aria-selected={tab === t.id} aria-controls="view-panel" tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      <div id="view-panel" role="tabpanel" aria-labelledby={`view-${tab}`}>
        {tab === 'above' && <StrokeView trace={m.trace} topTwistDeg={m.topTwistDeg} twistDeg={m.twistDeg} backS={m.backS} fwdS={m.fwdS} />}
        {tab === 'impact' && <ImpactView m={m} distanceM={distanceM} />}
        {tab === 'side' && <SideView m={m} />}
        {tab === 'face' && <FaceStrips trace={m.trace} tol={tol} />}
      </div>
    </section>
  )
}

import { nearestTemplate, type SwingShape } from './arc'
import { closureRateDps, faceWords, offlineAtHoleCm, rotationWords, sideWords, upDownWords } from './impactStats'
import type { Fault } from './practiceRules'
import type { ImpactMetrics, SwingMetrics } from './swing'
import { analyseFace } from './strokePath'

/**
 * The scorecard tiles. Each tile is data: a title, one value, a traffic light and a small picture described by numbers.
 * The screen only draws them, so another front end can draw the same tiles.
 */
export type Status = 'ok' | 'out' | 'none'

export type Glyph =
  | { kind: 'angle'; deg: number }
  | { kind: 'arc'; deg: number; yours: number | null }
  | { kind: 'bars'; back: number; fwd: number }
  | { kind: 'height'; impactCm: number; peakCm: number }
  | { kind: 'rate'; dps: number }
  | { kind: 'roll'; rollM: number; aimM: number }
  | { kind: 'smooth'; ok: boolean }
  | { kind: 'slope'; deg: number }

export interface LabTile { id: string; title: string; value: string; sub?: string; status: Status; glyph: Glyph }

export interface LabContext {
  faults: Fault[]
  distanceM: number
  rollM: number
  shape: SwingShape | null
  wobbleTolDeg: number
  /** Left-handed players hear open and closed the other way round. Right-handed when absent. */
  leftHanded?: boolean
}

const f1 = (x: number) => x.toFixed(1)
const f2 = (x: number) => x.toFixed(2)
const has = (faults: Fault[], ...m: Fault['metric'][]) => faults.some((f) => m.includes(f.metric))
/** Face angle at the start of the forward swing, at impact and at the end of the follow-through, and the turn between the first and the last. */
export function faceStages(trace: SwingMetrics['trace']): { startDeg: number; impactDeg: number; endDeg: number; totalDeg: number } | null {
  const fwd = trace.findIndex((p) => p.ph === 1)
  const imp = trace.findIndex((p) => p.ph === 2)
  if (fwd < 0 || imp < 0) return null
  const startDeg = trace[fwd].yawDeg
  const impactDeg = trace[imp].yawDeg
  const endDeg = trace[trace.length - 1].yawDeg
  return { startDeg, impactDeg, endDeg, totalDeg: Math.abs(endDeg - startDeg) }
}
const traceOf = (m: ImpactMetrics | SwingMetrics): SwingMetrics['trace'] | null => ('trace' in m && Array.isArray(m.trace) && m.trace.length > 8 ? m.trace : null)

/** The tiles for one swing, in screen order. A tile that needs the whole swing shows a dash until the swing has ended. */
export function labTiles(m: ImpactMetrics | SwingMetrics, c: LabContext): LabTile[] {
  const trace = traceOf(m)
  const arc = Math.abs(m.topTwistDeg)
  const faceToPath = m.twistDeg - m.pathDeg
  const lh = c.leftHanded === true
  const tiles: LabTile[] = [
    { id: 'roll', title: 'Roll on flat', value: `${f1(c.rollM)} m`, sub: `aim ${f1(c.distanceM)} m`, status: has(c.faults, 'long', 'short') ? 'out' : 'ok', glyph: { kind: 'roll', rollM: c.rollM, aimM: c.distanceM } },
    { id: 'tempo', title: 'Tempo', value: `${f1(m.tempo)} : 1`, sub: `${f2(m.backS)} s back`, status: has(c.faults, 'tempo', 'time') ? 'out' : 'ok', glyph: { kind: 'bars', back: m.backS, fwd: m.fwdS } },
    { id: 'face', title: 'Face to target', value: faceWords(m.twistDeg, lh), sub: `${f1(Math.abs(offlineAtHoleCm(m.twistDeg, c.distanceM)))} cm off at the hole`, status: has(c.faults, 'face') ? 'out' : 'ok', glyph: { kind: 'angle', deg: m.twistDeg } },
    { id: 'path', title: 'Path', value: sideWords(m.pathDeg), sub: 'estimate', status: 'none', glyph: { kind: 'angle', deg: m.pathDeg } },
    { id: 'ftp', title: 'Face to path', value: faceWords(faceToPath, lh), status: 'none', glyph: { kind: 'angle', deg: faceToPath } },
    { id: 'arc', title: 'Arc', value: `${f1(arc)}°`, sub: c.shape ? `yours ${f1(c.shape.arcDeg)}°` : `template ${nearestTemplate(arc)}°`, status: c.shape ? (has(c.faults, 'arc') ? 'out' : 'ok') : 'none', glyph: { kind: 'arc', deg: arc, yours: c.shape?.arcDeg ?? null } },
    { id: 'attack', title: 'Attack angle', value: upDownWords(m.attackDeg, '°'), status: 'none', glyph: { kind: 'slope', deg: m.attackDeg } },
    { id: 'height', title: 'Head height', value: upDownWords(m.zImpactCm, ' cm'), sub: 'at impact', status: 'none', glyph: { kind: 'height', impactCm: m.zImpactCm, peakCm: 'followPeakCm' in m ? m.followPeakCm : m.zImpactCm } },
  ]
  if ('followPeakCm' in m) {
    tiles.push({ id: 'peak', title: 'Follow-through height', value: upDownWords(m.followPeakCm, ' cm'), sub: 'peak', status: 'none', glyph: { kind: 'height', impactCm: m.zImpactCm, peakCm: m.followPeakCm } })
  }
  if (trace) {
    const rate = closureRateDps(trace, m.backS + m.fwdS)
    const face = analyseFace(trace, c.wobbleTolDeg)
    tiles.push({ id: 'closure', title: 'Face rotation', value: `${Math.round(Math.abs(rate))}°/s ${rotationWords(rate, lh)}`.trim(), sub: 'into impact', status: 'none', glyph: { kind: 'rate', dps: rate } })
    const st = faceStages(trace)
    if (st) tiles.push({ id: 'total', title: 'Total rotation', value: `${f1(st.totalDeg)}° ${rotationWords(st.endDeg - st.startDeg, lh)}`.trim(), sub: 'forward swing to end', status: 'none', glyph: { kind: 'rate', dps: st.endDeg - st.startDeg } })
    tiles.push({ id: 'smooth', title: 'Face turn', value: face.ok ? 'Smooth' : 'Uneven', sub: face.ok ? undefined : `${f1(face.maxDeg)}° off, ${face.phase === 'back' ? 'backswing' : 'forward swing'}`, status: face.ok ? 'ok' : 'out', glyph: { kind: 'smooth', ok: face.ok } })
  } else {
    tiles.push({ id: 'closure', title: 'Face rotation', value: '–', sub: 'after the swing', status: 'none', glyph: { kind: 'rate', dps: 0 } })
  }
  return tiles
}

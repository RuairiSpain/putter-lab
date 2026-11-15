/** Instructor-side summaries of players and comparison of two sessions. Pure functions. */
import type { HistorySession, Player } from '../contract/types'
import { defaultOf, tv } from '../settings/tuning'
import { ON_TARGET, sessionConsistency, type AxisResult, type SessionConsistency } from './consistency'

export type Attention = 'drop' | 'weak' | 'none'

export interface PlayerSummary {
  id: string
  name: string
  latestLabel: string
  /** Overall score of the latest session, or null if too few strokes. */
  overall: number | null
  /** Latest overall minus the one before. Null if either is missing. */
  change: number | null
  weakest: { key: string; label: string; score: number } | null
  attention: Attention
  sessions: number
}

/**
 * A fall of this many points between sessions flags the player. With 8 strokes a session, a steady simulated
 * player moved by 10 points by chance, so 5 would flag noise. Raise the stroke count before lowering this.
 */
export const DROP_POINTS = defaultOf('rosterDrop')
/** A skill under this score flags the player. */
export const WEAK_BELOW = defaultOf('rosterWeak')

export const scoreSession = (s: HistorySession): SessionConsistency => sessionConsistency(s.strokes, s.setup)

export function summarisePlayer(p: Player): PlayerSummary {
  const per = p.sessions.map(scoreSession)
  const last = per.at(-1)
  const prev = per.at(-2)
  const scored = (last?.axes ?? []).filter((a) => a.score != null)
  const weakest = scored.length ? scored.reduce((a, b) => ((b.score as number) < (a.score as number) ? b : a)) : null
  const change = last?.overall != null && prev?.overall != null ? last.overall - prev.overall : null
  const attention: Attention = change != null && change <= -tv('rosterDrop') ? 'drop' : weakest && (weakest.score as number) < tv('rosterWeak') ? 'weak' : 'none'
  return {
    id: p.id, name: p.name, latestLabel: p.sessions.at(-1)?.label ?? '', overall: last?.overall ?? null, change,
    weakest: weakest ? { key: weakest.key, label: weakest.label, score: weakest.score as number } : null,
    attention, sessions: p.sessions.length,
  }
}

const needs = (s: PlayerSummary): number => (s.attention === 'drop' ? 0 : s.attention === 'weak' ? 1 : 2)

/** Players who need attention first, then lowest overall score. Players with no score go last. */
export function sortForAttention(rows: PlayerSummary[]): PlayerSummary[] {
  return [...rows].sort((a, b) => needs(a) - needs(b) || (a.overall ?? 1e9) - (b.overall ?? 1e9) || a.name.localeCompare(b.name))
}

export interface CompareRow {
  key: string
  label: string
  a: AxisResult
  b: AxisResult
  /** a minus b in score points. Null if either side has no score. */
  delta: number | null
}

export function compareSessions(a: SessionConsistency, b: SessionConsistency): CompareRow[] {
  return a.axes.map((ax, i) => ({
    key: ax.key, label: ax.label, a: ax, b: b.axes[i],
    delta: ax.score != null && b.axes[i].score != null ? ax.score - (b.axes[i].score as number) : null,
  }))
}

/** One line for the instructor. Names the biggest gain and the biggest loss, if any move by 5 points or more. */
export function compareLine(rows: CompareRow[], nameA: string, nameB: string): string {
  const moves = rows.filter((r) => r.delta != null && Math.abs(r.delta) >= tv('compareDelta')) as (CompareRow & { delta: number })[]
  if (!moves.length) return `${nameA} and ${nameB} score within 5 points on every skill.`
  const up = moves.reduce((x, y) => (y.delta > x.delta ? y : x))
  const down = moves.reduce((x, y) => (y.delta < x.delta ? y : x))
  const parts = []
  if (up.delta >= tv('compareDelta')) parts.push(`${up.label} is ${Math.round(up.delta)} points better in ${nameA}`)
  if (down.delta <= -5) parts.push(`${down.label} is ${Math.round(-down.delta)} points better in ${nameB}`)
  return parts.join('. ') + '.'
}

export { ON_TARGET }

/** Saved practice sessions. One record per session, updated after every swing, so leaving the screen loses nothing. */
export interface SessionRecord {
  /** Start time, ms. Also the id. */
  id: number
  swings: number
  inRange: number
  ballSwings: number
  noBallSwings: number
  faultCounts: Record<string, number>
  distanceM: number
  intervalMs: number | null
  /** Averages over the session. */
  meanImpactMs: number
  meanTempo: number
  /** Mean size of the face twist, degrees. */
  meanTwistDeg: number
  meanBackCm: number
  /** Mean arc angle, degrees. */
  meanArcDeg: number
}

export const HISTORY_KEY = 'putterlab.practice.sessions.v1'
export const HISTORY_MAX = 60

const num = (x: unknown, d = 0): number => (typeof x === 'number' && Number.isFinite(x) ? x : d)

/** Repairs a saved record of any older shape. A record with no usable id or swing count is dropped. */
export function normalise(r: unknown): SessionRecord | null {
  if (!r || typeof r !== 'object') return null
  const o = r as Record<string, unknown>
  if (typeof o.id !== 'number' || !Number.isFinite(o.id) || typeof o.swings !== 'number' || !Number.isFinite(o.swings)) return null
  const counts: Record<string, number> = {}
  if (o.faultCounts && typeof o.faultCounts === 'object') for (const [k, v] of Object.entries(o.faultCounts as object)) if (typeof v === 'number' && Number.isFinite(v)) counts[k] = v
  return {
    id: o.id, swings: Math.max(0, o.swings), inRange: num(o.inRange), ballSwings: num(o.ballSwings), noBallSwings: num(o.noBallSwings), faultCounts: counts,
    distanceM: num(o.distanceM, 2), intervalMs: typeof o.intervalMs === 'number' && Number.isFinite(o.intervalMs) ? o.intervalMs : null,
    meanImpactMs: num(o.meanImpactMs), meanTempo: num(o.meanTempo), meanTwistDeg: num(o.meanTwistDeg), meanBackCm: num(o.meanBackCm), meanArcDeg: num(o.meanArcDeg),
  }
}

export function loadHistory(): SessionRecord[] {
  try {
    const v = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    if (!Array.isArray(v)) return []
    const out: SessionRecord[] = []
    for (const r of v) { const n = normalise(r); if (n) out.push(n) }
    return out
  } catch { return [] }
}

export function saveHistory(list: SessionRecord[]): void {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)) } catch { /* storage unavailable */ }
}

/** Insert or replace by id. Newest first, capped. */
export function upsert(list: SessionRecord[], rec: SessionRecord): SessionRecord[] {
  const rest = list.filter((r) => r.id !== rec.id)
  return [rec, ...rest].sort((a, b) => b.id - a.id).slice(0, HISTORY_MAX)
}

export const inRangePct = (r: SessionRecord): number => (r.swings ? (100 * r.inRange) / r.swings : 0)

/** The metric that went out of range most often, or null if none did. */
export function commonestFault(r: SessionRecord): [string, number] | null {
  const e = Object.entries(r.faultCounts).sort((a, b) => b[1] - a[1])
  return e.length ? [e[0][0], e[0][1]] : null
}

/** Running averages for the session in progress. */
export class SessionStats {
  private n = 0
  private sum = { impact: 0, tempo: 0, twist: 0, back: 0, arc: 0 }
  ball = 0
  noBall = 0
  add(m: { impactMs: number; tempo: number; twistDeg: number; backCm: number; topTwistDeg?: number }, ball: boolean): void {
    this.n++
    this.sum.impact += m.impactMs; this.sum.tempo += m.tempo; this.sum.twist += Math.abs(m.twistDeg); this.sum.back += m.backCm; this.sum.arc += Math.abs(m.topTwistDeg ?? 0)
    if (ball) this.ball++; else this.noBall++
  }
  get count(): number { return this.n }
  reset(): void { this.n = 0; this.sum = { impact: 0, tempo: 0, twist: 0, back: 0, arc: 0 }; this.ball = 0; this.noBall = 0 }
  record(base: { id: number; swings: number; inRange: number; faultCounts: Record<string, number>; distanceM: number; intervalMs: number | null }): SessionRecord {
    const d = this.n || 1
    return { ...base, ballSwings: this.ball, noBallSwings: this.noBall, meanImpactMs: this.sum.impact / d, meanTempo: this.sum.tempo / d, meanTwistDeg: this.sum.twist / d, meanBackCm: this.sum.back / d, meanArcDeg: this.sum.arc / d }
  }
}

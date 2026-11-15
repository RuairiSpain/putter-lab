/** The ladder drill: roll to a rising series of distances. Clear a rung to climb. */
import { tv } from '../settings/tuning'

export interface Attempt { rung: number; targetM: number; rollM: number; errM: number; ok: boolean }
export interface LadderState { rung: number; misses: number; log: Attempt[]; done: boolean }
export type LadderEvent = 'climb' | 'done' | 'long' | 'short' | 'drop-long' | 'drop-short'

export const newLadder = (): LadderState => ({ rung: 0, misses: 0, log: [], done: false })
export const rungCount = (): number => Math.round(tv('ladderRungs'))
export const rungDistanceM = (i: number): number => tv('ladderStartM') + i * tv('ladderStepM')
export const toleranceM = (d: number): number => Math.max(tv('ladderTolMinM'), (tv('ladderTolPct') / 100) * d)

/** Judge one swing against the current rung. Returns the new state and what happened. */
export function ladderStep(input: LadderState, rollM: number): { state: LadderState; attempt: Attempt; event: LadderEvent } {
  // The rung count can shrink in Settings mid-drill, so keep the rung on the ladder.
  const st: LadderState = { ...input, rung: Math.min(Math.max(0, input.rung), rungCount() - 1) }
  const targetM = rungDistanceM(st.rung)
  const errM = rollM - targetM
  const ok = Math.abs(errM) <= toleranceM(targetM)
  const attempt: Attempt = { rung: st.rung, targetM, rollM, errM, ok }
  const log = [...st.log, attempt]
  if (ok) {
    const done = st.rung + 1 >= rungCount()
    return { state: { rung: done ? st.rung : st.rung + 1, misses: 0, log, done }, attempt, event: done ? 'done' : 'climb' }
  }
  const misses = st.misses + 1
  const side = errM > 0 ? 'long' : 'short'
  if (misses >= Math.round(tv('ladderDropAfter')) && st.rung > 0) {
    return { state: { rung: st.rung - 1, misses: 0, log, done: false }, attempt, event: `drop-${side}` }
  }
  return { state: { ...st, misses, log, done: false }, attempt, event: side }
}

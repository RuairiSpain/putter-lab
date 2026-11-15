import { toneForScore } from '../lib/consistency'
import './plots.css'

export interface RosterRow {
  id: string
  name: string
  latestLabel: string
  overall: number | null
  change: number | null
  weakestLabel?: string
  weakestScore?: number
  attention: 'drop' | 'weak' | 'none'
}

export interface RosterListProps {
  rows: RosterRow[]
  selectedId?: string
  onSelect?: (id: string) => void
}

const changeText = (c: number | null): string => (c == null ? 'No earlier session' : Math.round(c) === 0 ? 'No change' : c > 0 ? `▲ Up ${Math.round(c)}` : `▼ Down ${Math.round(-c)}`)
const flagText = (a: RosterRow['attention']): string => (a === 'drop' ? 'Needs attention: score fell' : a === 'weak' ? 'Needs attention: weak skill' : 'On track')

/** One row per player, in the order given. The score, change and flag are all in words, not colour alone. */
export function RosterList({ rows, selectedId, onSelect }: RosterListProps) {
  if (!rows.length) return <div className="pl-empty">No players yet</div>
  return (
    <ul className="pl-roster">
      {rows.map((r) => (
        <li key={r.id}>
          <button type="button" className={`pl-ro-row pl-ro-${r.attention}${r.id === selectedId ? ' pl-ro-sel' : ''}`} aria-pressed={r.id === selectedId} onClick={() => onSelect?.(r.id)}>
            <span className={`pl-ro-score pl-t-${toneForScore(r.overall)}`} aria-label={r.overall == null ? 'No score' : `Overall ${Math.round(r.overall)}`}>{r.overall == null ? '–' : Math.round(r.overall)}</span>
            <span className="pl-ro-main">
              <strong>{r.name}</strong>
              <small>{r.latestLabel} · {changeText(r.change)}</small>
              {r.weakestLabel && <small>Weakest: {r.weakestLabel} {Math.round(r.weakestScore ?? 0)}</small>}
              <small className={`pl-ro-flag pl-ro-flag-${r.attention}`}>{r.attention === 'none' ? '' : '! '}{flagText(r.attention)}</small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

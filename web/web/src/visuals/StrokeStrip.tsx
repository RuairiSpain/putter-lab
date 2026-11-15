import type { Status } from '../lib/status'
import './visuals.css'

export interface StripItem {
  id: string
  label: string
  status: Status
  /** Signed lateral miss in mm, positive left. */
  missMm: number
}

export interface StrokeStripProps {
  items: StripItem[]
  selectedId?: string
  onSelect?: (id: string) => void
}

const glyph: Record<Status, string> = { good: '✓', near: '~', miss: '✗', invalid: '!' }
const statusWord: Record<Status, string> = { good: 'drops', near: 'near', miss: 'misses', invalid: 'invalid' }

/** One tile per stroke. Colour is never the only signal: each tile has a symbol and an arrow. */
export function StrokeStrip({ items, selectedId, onSelect }: StrokeStripProps) {
  if (!items.length) return <div className="pl-empty">No strokes yet</div>
  return (
    <ul className="pl-strip" aria-label="Strokes in this session">
      {items.map((it) => {
        const arrow = it.status === 'invalid' ? '' : Math.abs(it.missMm) < 1 ? '' : it.missMm > 0 ? '←' : '→'
        return (
          <li key={it.id}>
            <button type="button" className={`pl-tile pl-tile-${it.status}${it.id === selectedId ? ' is-selected' : ''}`}
                    aria-pressed={it.id === selectedId} onClick={() => onSelect?.(it.id)}
                    aria-label={`${it.label}, ${statusWord[it.status]}`}>
              <span className="pl-tile-n">{it.label}</span>
              <span className="pl-tile-g" aria-hidden>{glyph[it.status]}{arrow}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

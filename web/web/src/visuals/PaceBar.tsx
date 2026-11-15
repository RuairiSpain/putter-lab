import { clamp } from '../lib/polar'
import { paceLine } from '../lib/translate'
import { tv } from '../settings/tuning'
import './visuals.css'

export interface PaceBarProps {
  /** Predicted roll minus target distance, in metres. Positive is long. Null while waiting. */
  errorM: number | null
  /** Full scale in metres either side. */
  rangeM?: number
}

export function PaceBar({ errorM, rangeM = 1.5 }: PaceBarProps) {
  if (errorM == null) return <div className="pl-empty">No pace yet</div>
  const pos = 50 + 50 * (clamp(errorM, -rangeM, rangeM) / rangeM)
  const ok = Math.abs(errorM) <= tv('paceOkM')
  return (
    <figure className="pl-pace" aria-label={paceLine(errorM)}>
      <div className="pl-pace-track">
        <div className="pl-pace-zone" />
        <div className="pl-pace-marker" style={{ left: `${pos}%` }} />
      </div>
      <div className="pl-pace-ends"><span>Short</span><span>Long</span></div>
      <figcaption className={`pl-caption ${ok ? 'pl-good' : 'pl-near'}`}>{paceLine(errorM)}</figcaption>
    </figure>
  )
}

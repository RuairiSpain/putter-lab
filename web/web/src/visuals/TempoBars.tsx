import { tempoLine } from '../lib/translate'
import './visuals.css'

export interface TempoBarsProps {
  backMs: number | null
  forwardMs: number | null
  /** Target band for backswing divided by forward time. */
  band: [number, number]
}

/** Two bars. The shaded part of the backswing bar is the time that would give the target tempo. */
export function TempoBars({ backMs, forwardMs, band }: TempoBarsProps) {
  if (backMs == null || forwardMs == null) return <div className="pl-empty">No tempo yet</div>
  const ratio = backMs / forwardMs
  const max = Math.max(backMs, forwardMs * band[1], 1) * 1.1
  const pct = (v: number) => `${(100 * v) / max}%`
  const inBand = ratio >= band[0] && ratio <= band[1]
  return (
    <figure className="pl-tempo" aria-label={tempoLine(ratio, band)}>
      <div className="pl-tempo-row">
        <span className="pl-tempo-label">Back</span>
        <div className="pl-tempo-track">
          <div className="pl-tempo-target" style={{ left: pct(forwardMs * band[0]), width: pct(forwardMs * (band[1] - band[0])) }} />
          <div className="pl-tempo-bar" style={{ width: pct(backMs) }} />
        </div>
        <span className="pl-tempo-val">{Math.round(backMs)} ms</span>
      </div>
      <div className="pl-tempo-row">
        <span className="pl-tempo-label">Forward</span>
        <div className="pl-tempo-track">
          <div className="pl-tempo-bar is-forward" style={{ width: pct(forwardMs) }} />
        </div>
        <span className="pl-tempo-val">{Math.round(forwardMs)} ms</span>
      </div>
      <figcaption className={`pl-caption ${inBand ? 'pl-good' : 'pl-near'}`}>
        <span aria-hidden>{inBand ? '✓ ' : '~ '}</span>
        {tempoLine(ratio, band)}
      </figcaption>
    </figure>
  )
}

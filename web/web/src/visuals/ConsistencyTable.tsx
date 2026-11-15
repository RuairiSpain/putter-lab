import { formatMean, formatSpread, scoreWord, toneForScore, type AxisResult } from '../lib/consistency'
import './plots.css'

export interface ConsistencyTableProps {
  axes: AxisResult[]
  overall: number | null
  n: number
}

/** One row per skill: average, spread against its target, and a score. Bar length is the score. */
export function ConsistencyTable({ axes, overall, n }: ConsistencyTableProps) {
  return (
    <div className="pl-ctable">
      <div className={`pl-ct-overall pl-t-${toneForScore(overall)}`}>
        <span className="pl-ct-big">{overall == null ? '–' : Math.round(overall)}</span>
        <span>{overall == null ? `Needs 5 valid strokes (${n} so far)` : `Overall, ${scoreWord(overall).toLowerCase()}`}</span>
      </div>
      <table>
        <thead><tr><th scope="col">Skill</th><th scope="col">Average</th><th scope="col">Spread</th><th scope="col">Score</th></tr></thead>
        <tbody>
          {axes.map((a) => (
            <tr key={a.key}>
              <th scope="row">{a.label}{a.designChoice && <abbr title="The target is a design choice, not a published value"> *</abbr>}</th>
              <td>{a.n ? formatMean(a) : '–'}</td>
              <td>{a.n ? <>{formatSpread(a)} <small>of {formatSpread(a, a.target)}</small></> : '–'}</td>
              <td>
                <div className={`pl-cbar pl-t-${toneForScore(a.score)}`} role="meter" aria-valuemin={0} aria-valuemax={100}
                     aria-valuenow={a.score == null ? undefined : Math.round(a.score)} aria-label={`${a.label} score`}>
                  <span style={{ width: `${a.score ?? 0}%` }} /><i />
                </div>
                <small>{a.score == null ? 'Needs 5' : `${Math.round(a.score)} ${scoreWord(a.score)}`}</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pl-ct-note">Spread is the standard deviation, or a percentage of the average for pace and smoothness. 80 means the spread matches its target. * Target is a design choice.</p>
    </div>
  )
}

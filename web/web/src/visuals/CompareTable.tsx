import { toneForScore } from '../lib/consistency'
import type { CompareRow } from '../lib/roster'
import './plots.css'

export interface CompareTableProps {
  rows: CompareRow[]
  nameA: string
  nameB: string
}

const fmt = (s: number | null): string => (s == null ? '–' : String(Math.round(s)))

/** Two sessions side by side. The last column says who is ahead and by how many points. */
export function CompareTable({ rows, nameA, nameB }: CompareTableProps) {
  return (
    <table className="pl-cmp">
      <thead><tr><th scope="col">Skill</th><th scope="col">{nameA}</th><th scope="col">{nameB}</th><th scope="col">Ahead</th></tr></thead>
      <tbody>
        {rows.map((r) => {
          const d = r.delta == null ? null : Math.round(r.delta)
          return (
            <tr key={r.key}>
              <th scope="row">{r.label}</th>
              <td className={`pl-t-${toneForScore(r.a.score)}`}>{fmt(r.a.score)}</td>
              <td className={`pl-t-${toneForScore(r.b.score)}`}>{fmt(r.b.score)}</td>
              <td>{d == null ? 'Needs 5 strokes' : d === 0 ? 'Level' : d > 0 ? `${nameA} by ${d}` : `${nameB} by ${-d}`}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

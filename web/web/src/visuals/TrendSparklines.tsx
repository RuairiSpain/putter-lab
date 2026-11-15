import './plots.css'

export interface TrendRow {
  key: string
  label: string
  /** Score per session, oldest first. Null where there was no score. */
  values: (number | null)[]
}

export interface TrendSparklinesProps {
  rows: TrendRow[]
  labels: string[]
  goal?: number
}

const W = 160, H = 34, P = 4

function change(v: (number | null)[]): string {
  const s = v.filter((a): a is number => a != null)
  if (s.length < 2) return ''
  const d = Math.round(s[s.length - 1] - s[0])
  return d === 0 ? 'No change' : d > 0 ? `Up ${d}` : `Down ${-d}`
}

/** A small line per skill across sessions. The dashed line is the on-target score. */
export function TrendSparklines({ rows, labels, goal = 80 }: TrendSparklinesProps) {
  if (!labels.length) return <div className="pl-empty">No earlier sessions</div>
  const x = (i: number) => P + (labels.length === 1 ? (W - 2 * P) / 2 : (i / (labels.length - 1)) * (W - 2 * P))
  const y = (v: number) => H - P - (Math.max(0, Math.min(100, v)) / 100) * (H - 2 * P)
  return (
    <div className="pl-trends">
      <div className="pl-tr-axis" aria-hidden="true">{labels[0]} to {labels[labels.length - 1]}</div>
      {rows.map((r) => {
        const last = [...r.values].reverse().find((v) => v != null) ?? null
        const pts = r.values.map((v, i) => (v == null ? null : ([x(i), y(v)] as [number, number])))
        return (
          <div key={r.key} className="pl-tr-row">
            <span className="pl-tr-label">{r.label}</span>
            <svg viewBox={`0 0 ${W} ${H}`} className="pl-tr-svg" role="img" aria-label={`${r.label}: ${r.values.map((v) => (v == null ? 'none' : Math.round(v))).join(', ')}`}>
              <line x1={P} x2={W - P} y1={y(goal)} y2={y(goal)} className="pl-tr-goal" />
              <path d={pts.reduce((d, p, i) => (p ? `${d}${i === 0 || !pts[i - 1] ? 'M' : 'L'}${p[0].toFixed(1)} ${p[1].toFixed(1)}` : d), '')} className="pl-line pl-line-accent" />
              {pts.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r={i === pts.length - 1 ? 3.2 : 2} className="pl-tr-dot" />)}
            </svg>
            <span className="pl-tr-val"><strong>{last == null ? '–' : Math.round(last)}</strong><small>{change(r.values)}</small></span>
          </div>
        )
      })}
    </div>
  )
}

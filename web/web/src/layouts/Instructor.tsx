import { useEffect, useMemo, useState } from 'react'
import type { Player } from '../contract/types'
import { compareLine, compareSessions, scoreSession, sortForAttention, summarisePlayer } from '../lib/roster'
import { useSession } from '../state/sessionStore'
import { CompareTable, ConsistencyRadar, RosterList, TrendSparklines } from '../visuals'
import { radarAxes, trendRows } from './selectors'
import { Card } from './Panels'
import './layouts.css'

const key = (p: Player, label: string) => `${p.id}|${label}`

/** Instructor view: who needs attention, one player's trend, and any two sessions side by side. */
export function InstructorDashboard() {
  const roster = useSession((s) => s.roster)
  const [selected, setSelected] = useState<string>()
  const [a, setA] = useState<string>()
  const [b, setB] = useState<string>()

  const summaries = useMemo(() => sortForAttention(roster.map(summarisePlayer)), [roster])
  const player = roster.find((p) => p.id === (selected ?? summaries[0]?.id))

  // Picking a player compares their latest session with the one before it.
  useEffect(() => {
    if (!player) return
    const last = player.sessions.at(-1), prev = player.sessions.at(-2) ?? last
    if (last) setA(key(player, last.label))
    if (prev) setB(key(player, prev.label))
  }, [player])

  const options = roster.flatMap((p) => p.sessions.map((s) => ({ k: key(p, s.label), text: `${p.name}, ${s.label}`, p, s })))
  const sa = options.find((o) => o.k === a), sb = options.find((o) => o.k === b)
  const ca = useMemo(() => (sa ? scoreSession(sa.s) : null), [sa])
  const cb = useMemo(() => (sb ? scoreSession(sb.s) : null), [sb])
  const rows = ca && cb ? compareSessions(ca, cb) : []

  return (
    <main className="pl-inst">
      <Card title="Players, most in need first">
        <RosterList
          rows={summaries.map((s) => ({ id: s.id, name: s.name, latestLabel: s.latestLabel, overall: s.overall, change: s.change, weakestLabel: s.weakest?.label, weakestScore: s.weakest?.score, attention: s.attention }))}
          selectedId={player?.id} onSelect={setSelected} />
      </Card>
      {player ? (
        <div className="pl-inst-main">
          <Card title={`${player.name}, score by session`}>
            <TrendSparklines rows={trendRows(player.sessions)} labels={player.sessions.map((s) => s.label)} />
          </Card>
          <Card title="Compare two sessions">
            <div className="pl-inst-pick">
              <label>First<select value={a} onChange={(e) => setA(e.target.value)}>{options.map((o) => <option key={o.k} value={o.k}>{o.text}</option>)}</select></label>
              <label>Second<select value={b} onChange={(e) => setB(e.target.value)}>{options.map((o) => <option key={o.k} value={o.k}>{o.text}</option>)}</select></label>
            </div>
            {ca && cb && sa && sb && (
              <>
                <ConsistencyRadar axes={radarAxes(ca)} previous={radarAxes(cb)} previousLabel={sb.text} nowLabel={sa.text} />
                <CompareTable rows={rows} nameA={sa.text} nameB={sb.text} />
                <p className="pl-inst-line">{compareLine(rows, sa.text, sb.text)}</p>
              </>
            )}
          </Card>
        </div>
      ) : <div className="pl-empty">No players loaded</div>}
    </main>
  )
}

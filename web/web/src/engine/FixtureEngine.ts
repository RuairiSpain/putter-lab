import type { HistoryOut, RosterOut, SessionOut } from '../contract/types'
import fixture from '../fixtures/demo-session.json'
import rosterFixture from '../fixtures/demo-roster.json'
import historyFixture from '../fixtures/demo-history.json'
import type { DemoOptions, HistoryOptions, RosterOptions, Engine, StreamHandlers } from './Engine'

export class FixtureEngine implements Engine {
  readonly name = 'fixture'
  private readonly data: SessionOut
  private readonly intervalMs: number

  constructor(data: SessionOut = fixture as unknown as SessionOut, intervalMs = 1200) {
    this.data = data
    this.intervalMs = intervalMs
  }

  async loadDemo(o: DemoOptions = {}): Promise<SessionOut> {
    const n = o.n ?? this.data.strokes.length
    return { ...this.data, strokes: this.data.strokes.slice(0, n) }
  }

  async loadHistory(o: HistoryOptions = {}): Promise<HistoryOut> {
    const h = historyFixture as unknown as HistoryOut
    return o.sessions ? { sessions: h.sessions.slice(-o.sessions) } : h
  }

  async loadRoster(o: RosterOptions = {}): Promise<RosterOut> {
    const r = rosterFixture as unknown as RosterOut
    return o.sessions ? { players: r.players.map((p) => ({ ...p, sessions: p.sessions.slice(-o.sessions!) })) } : r
  }

  stream(o: DemoOptions, h: StreamHandlers): () => void {
    const strokes = this.data.strokes.slice(0, o.n ?? this.data.strokes.length)
    let i = 0
    h.onSetup(this.data.setup)
    const id = setInterval(() => {
      if (i >= strokes.length) {
        clearInterval(id)
        h.onEnd()
        return
      }
      h.onStroke(strokes[i++])
    }, this.intervalMs)
    return () => clearInterval(id)
  }
}

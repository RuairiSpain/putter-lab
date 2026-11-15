import type { HistoryOut, RosterOut, SessionOut, Setup, Stroke } from '../contract/types'
import { toSnake } from '../settings/apply'
import type { ConfigOverrides, DemoOptions, HistoryOptions, RosterOptions, Engine, StreamHandlers } from './Engine'

/** The service reads overrides as snake_case JSON in one `config` parameter. */
function addConfig(p: URLSearchParams, c?: ConfigOverrides) {
  if (c && Object.keys(c).length) p.set('config', JSON.stringify(toSnake(c)))
}

export class PythonServiceEngine implements Engine {
  readonly name = 'python-service'
  private readonly base: string

  constructor(base = '') {
    this.base = base
  }

  private query(o: DemoOptions): string {
    const p = new URLSearchParams()
    if (o.n != null) p.set('n', String(o.n))
    if (o.seed != null) p.set('seed', String(o.seed))
    if (o.distanceM != null) p.set('distance', String(o.distanceM))
    if (o.stimpFt != null) p.set('stimp', String(o.stimpFt))
    addConfig(p, o.config)
    return p.toString()
  }

  async loadDemo(o: DemoOptions = {}): Promise<SessionOut> {
    const r = await fetch(`${this.base}/api/demo?${this.query(o)}`)
    if (!r.ok) throw new Error(`Service returned ${r.status}`)
    return (await r.json()) as SessionOut
  }

  async loadHistory(o: HistoryOptions = {}): Promise<HistoryOut> {
    const p = new URLSearchParams()
    if (o.sessions != null) p.set('sessions', String(o.sessions))
    if (o.n != null) p.set('n', String(o.n))
    if (o.seed != null) p.set('seed', String(o.seed))
    if (o.distanceM != null) p.set('distance', String(o.distanceM))
    if (o.stimpFt != null) p.set('stimp', String(o.stimpFt))
    addConfig(p, o.config)
    const r = await fetch(`${this.base}/api/history?${p}`)
    if (!r.ok) throw new Error(`Service returned ${r.status}`)
    return (await r.json()) as HistoryOut
  }

  async loadRoster(o: RosterOptions = {}): Promise<RosterOut> {
    const p = new URLSearchParams()
    if (o.sessions != null) p.set('sessions', String(o.sessions))
    if (o.n != null) p.set('n', String(o.n))
    addConfig(p, o.config)
    const r = await fetch(`${this.base}/api/roster?${p}`)
    if (!r.ok) throw new Error(`Service returned ${r.status}`)
    return (await r.json()) as RosterOut
  }

  stream(o: DemoOptions, h: StreamHandlers): () => void {
    const origin = this.base || window.location.origin
    const url = origin.replace(/^http/, 'ws') + `/ws/demo?${this.query(o)}&delay=1.2`
    const ws = new WebSocket(url)
    let first = true
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data as string) as Setup | Stroke
      if (first) {
        first = false
        h.onSetup(msg as Setup)
      } else h.onStroke(msg as Stroke)
    }
    ws.onerror = () => h.onError('Live connection failed')
    ws.onclose = () => h.onEnd()
    return () => ws.close()
  }
}

/** Use the service when it answers quickly, otherwise fall back to the bundled fixture. */
export async function serviceAvailable(base = '', timeoutMs = 800): Promise<boolean> {
  try {
    const c = new AbortController()
    const t = setTimeout(() => c.abort(), timeoutMs)
    const r = await fetch(`${base}/api/health`, { signal: c.signal })
    clearTimeout(t)
    return r.ok
  } catch {
    return false
  }
}

/**
 * App log. Levels, a ring buffer, a saved tail of warnings and errors, and an export a golfer can send.
 * Plain data in and out, no UI, so the same design ports to Swift (os.Logger plus a ring buffer).
 *
 * Rules: log decisions and failures, not every sample. Never log the raw sensor stream. Each entry has a scope
 * (the module), a short message, and a small flat data object.
 */
export type Level = 'debug' | 'info' | 'warn' | 'error'
export interface Entry { t: number; level: Level; scope: string; msg: string; data?: Record<string, unknown> }

const RANK: Record<Level, number> = { debug: 0, info: 1, warn: 2, error: 3 }
const KEEP = 600
const SAVED_KEY = 'putterlab.log.v1'
const SAVED_KEEP = 60

let min: Level = 'info'
const ring: Entry[] = []
const subs = new Set<() => void>()
let dropped = 0
/** Same message repeated in a burst is counted, not stored again. */
let last: { key: string; entry: Entry; n: number } | null = null

/** Keeps values short and printable. Numbers are rounded, long strings cut, objects flattened to text. */
function clean(data?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!data) return undefined
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(data)) {
    if (typeof v === 'number') out[k] = Number.isFinite(v) ? Math.round(v * 1000) / 1000 : String(v)
    else if (typeof v === 'string') out[k] = v.length > 200 ? `${v.slice(0, 200)}…` : v
    else if (v instanceof Error) out[k] = `${v.name}: ${v.message}`
    else if (typeof v === 'boolean' || v == null) out[k] = v
    else { try { const s = JSON.stringify(v); out[k] = s.length > 200 ? `${s.slice(0, 200)}…` : s } catch { out[k] = String(v) } }
  }
  return out
}

function saveTail(): void {
  try {
    const tail = ring.filter((e) => RANK[e.level] >= RANK.warn).slice(-SAVED_KEEP)
    localStorage.setItem(SAVED_KEY, JSON.stringify(tail))
  } catch { /* storage unavailable or full */ }
}

function write(level: Level, scope: string, msg: string, data?: Record<string, unknown>): void {
  if (RANK[level] < RANK[min]) return
  const key = `${level}|${scope}|${msg}`
  if (last && last.key === key && Date.now() - last.entry.t < 2000) {
    last.n++
    last.entry.data = { ...(last.entry.data ?? {}), repeats: last.n }
    subs.forEach((f) => f())
    return
  }
  const entry: Entry = { t: Date.now(), level, scope, msg, data: clean(data) }
  ring.push(entry)
  if (ring.length > KEEP) { ring.shift(); dropped++ }
  last = { key, entry, n: 1 }
  if (level === 'error' || level === 'warn') saveTail()
  if (typeof console !== 'undefined') (level === 'error' ? console.error : level === 'warn' ? console.warn : level === 'info' ? console.info : console.debug)(`[${scope}] ${msg}`, entry.data ?? '')
  subs.forEach((f) => f())
}

export const log = {
  debug: (scope: string, msg: string, data?: Record<string, unknown>) => write('debug', scope, msg, data),
  info: (scope: string, msg: string, data?: Record<string, unknown>) => write('info', scope, msg, data),
  warn: (scope: string, msg: string, data?: Record<string, unknown>) => write('warn', scope, msg, data),
  error: (scope: string, msg: string, data?: Record<string, unknown>) => write('error', scope, msg, data),
  /** Run a function and log, rather than throw, if it fails. Returns the fallback on failure. */
  guard<T>(scope: string, what: string, fn: () => T, fallback: T): T {
    try { return fn() } catch (e) { write('error', scope, `${what} failed`, { err: e instanceof Error ? e : String(e) }); return fallback }
  },
  setLevel(l: Level): void { min = l },
  level: (): Level => min,
  entries: (): readonly Entry[] => ring,
  droppedCount: (): number => dropped,
  subscribe(f: () => void): () => void { subs.add(f); return () => { subs.delete(f) } },
  clear(): void { ring.length = 0; dropped = 0; last = null; try { localStorage.removeItem(SAVED_KEY) } catch { /* ignore */ } subs.forEach((f) => f()) },
  /** Warnings and errors from the last run, saved before the app closed. */
  previousRun(): Entry[] {
    try { const v = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]'); return Array.isArray(v) ? (v as Entry[]) : [] } catch { return [] }
  },
  /** Plain text for sharing. Newest last. */
  exportText(extra?: Record<string, string>): string {
    const head = [`Putter Lab log, ${new Date().toISOString()}`, ...Object.entries(extra ?? {}).map(([k, v]) => `${k}: ${v}`), `entries: ${ring.length}, dropped: ${dropped}`, '']
    const fmt = (e: Entry) => `${new Date(e.t).toISOString().slice(11, 23)} ${e.level.toUpperCase().padEnd(5)} ${e.scope}: ${e.msg}${e.data ? ` ${JSON.stringify(e.data)}` : ''}`
    return [...head, ...ring.map(fmt)].join('\n')
  },
}

/** Catches errors nothing else did. Call once at start-up. Returns the way to remove the handlers. */
export function installGlobalHandlers(): () => void {
  const onErr = (e: ErrorEvent) => log.error('window', 'uncaught error', { msg: e.message, file: e.filename, line: e.lineno })
  const onRej = (e: PromiseRejectionEvent) => log.error('window', 'unhandled rejection', { reason: e.reason instanceof Error ? e.reason : String(e.reason) })
  window.addEventListener('error', onErr)
  window.addEventListener('unhandledrejection', onRej)
  return () => { window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej) }
}

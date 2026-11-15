/** Turns settings into what the engines take: putt parameters and nested config overrides. */
import { BY_KEY, SETTINGS } from './schema'

export type Values = Record<string, number>

const eff = (values: Values, key: string): number => values[key] ?? BY_KEY[key].default

/** Config overrides in camelCase. Only values that differ from the default are included. */
export function analysisOverrides(values: Values): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const arrays = new Map<string, { keys: string[]; changed: boolean }>()
  const put = (path: string[], v: unknown) => {
    let o = out
    for (const p of path.slice(0, -1)) o = (o[p] ??= {}) as Record<string, unknown>
    o[path[path.length - 1]] = v
  }
  for (const s of SETTINGS) {
    if (!s.path || s.param) continue
    const m = s.path.match(/^(.*)\[(\d+)\]$/)
    const changed = eff(values, s.key) !== s.default
    if (m) {
      const a = arrays.get(m[1]) ?? { keys: [], changed: false }
      a.keys[Number(m[2])] = s.key
      a.changed ||= changed
      arrays.set(m[1], a)
    } else if (changed) {
      const v = eff(values, s.key)
      put(s.path.split('.'), s.kind === 'bool' ? v === 1 : v)
    }
  }
  for (const [path, a] of arrays) if (a.changed) put(path.split('.'), a.keys.map((k) => eff(values, k)))
  return out
}

/** Names where the Python field spells the unit out, such as m_s2 where TypeScript has Ms2. */
const PY_NAMES: Record<string, string> = { release_speed_ms: 'release_speed_m_s', end_acc_ms2: 'end_acc_m_s2', decel_at_impact_ms2: 'decel_at_impact_m_s2' }
const snake = (k: string) => {
  const s = k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
  return PY_NAMES[s] ?? s
}

/** The same overrides with snake_case names, which is what the Python service reads. */
export function toSnake(o: unknown): unknown {
  if (Array.isArray(o)) return o
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [snake(k), toSnake(v)]))
  return o
}

export interface SessionParams { distanceM: number; stimpFt: number; config?: Record<string, unknown> }

/** What a load or live run needs from the settings. `config` is left out when nothing changed. */
export function sessionParams(values: Values): SessionParams {
  const config = analysisOverrides(values)
  return { distanceM: eff(values, 'distanceM'), stimpFt: eff(values, 'stimpFt'), ...(Object.keys(config).length ? { config } : {}) }
}

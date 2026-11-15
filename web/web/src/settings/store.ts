import { create } from 'zustand'
import { BY_KEY, GROUPS, SETTINGS, type GroupId } from './schema'
import { setTuning } from './tuning'
import { sessionParams, type Values } from './apply'

const KEY = 'putterlab.settings.v1'

export interface SettingsState {
  /** Only values that differ from the default. */
  values: Values
  /** Bumps on every change. Panels subscribe so scores recompute. */
  version: number
  /** The session parameters used by the last load, as JSON. Compared to find settings that need a reload. */
  loadedParams: string
  value(key: string): number
  isChanged(key: string): boolean
  /** Returns an error message, or null when the value was accepted. */
  set(key: string, v: number): string | null
  reset(key: string): void
  resetGroup(g: GroupId): void
  resetAll(): void
  markLoaded(): void
  /** True when a setting that applies at load changed since the last load. */
  needsReload(): boolean
}

const effective = (values: Values, key: string) => values[key] ?? BY_KEY[key].default

/** Why a value is not allowed, or null. */
export function validate(values: Values, key: string, v: number): string | null {
  const d = BY_KEY[key]
  if (!d) return 'Unknown setting.'
  if (!Number.isFinite(v)) return 'Enter a number.'
  if (v < d.min || v > d.max) return `Allowed range is ${d.min} to ${d.max}.`
  if (d.below) {
    const o = BY_KEY[d.below]
    if (!(v < effective(values, d.below))) return `Must be below ${o.label.toLowerCase()} (${effective(values, d.below)}).`
  }
  for (const o of SETTINGS) {
    if (o.below === key && !(effective(values, o.key) < v)) return `Must be above ${o.label.toLowerCase()} (${effective(values, o.key)}).`
  }
  return null
}

function load(): Values {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>
    const out: Values = {}
    for (const [k, v] of Object.entries(raw)) {
      const d = BY_KEY[k]
      if (!d || typeof v !== 'number' || v === d.default) continue
      if (Number.isFinite(v) && v >= d.min && v <= d.max) out[k] = v
    }
    // Drop any value that breaks an ordering rule, so hand-edited or older storage cannot load an impossible pair.
    for (const k of Object.keys(out)) {
      const { [k]: mine, ...rest } = out
      if (validate(rest, k, mine) !== null) delete out[k]
    }
    return out
  } catch {
    return {}
  }
}

function save(values: Values) {
  try {
    if (Object.keys(values).length) window.localStorage.setItem(KEY, JSON.stringify(values))
    else window.localStorage.removeItem(KEY)
  } catch { /* storage can be unavailable. Settings then last for the visit. */ }
}

export const useSettings = create<SettingsState>((set, get) => {
  const commit = (values: Values) => {
    setTuning(values)
    save(values)
    set((s) => ({ values, version: s.version + 1 }))
  }
  const initial = load()
  setTuning(initial)
  return {
    values: initial,
    version: 0,
    loadedParams: JSON.stringify(sessionParams(initial)),
    value: (key) => effective(get().values, key),
    isChanged: (key) => get().values[key] !== undefined,
    set(key, v) {
      const d = BY_KEY[key]
      const val = d?.integer ? Math.round(v) : v
      const err = validate(get().values, key, val)
      if (err) return err
      const values = { ...get().values }
      if (val === d.default) delete values[key]
      else values[key] = val
      commit(values)
      return null
    },
    reset(key) {
      if (get().values[key] === undefined) return
      const values = { ...get().values }
      delete values[key]
      commit(values)
    },
    resetGroup(g) {
      const values = { ...get().values }
      for (const s of SETTINGS) if (s.group === g) delete values[s.key]
      commit(values)
    },
    resetAll() {
      commit({})
    },
    markLoaded() {
      set((s) => ({ loadedParams: JSON.stringify(sessionParams(s.values)) }))
    },
    needsReload: () => JSON.stringify(sessionParams(get().values)) !== get().loadedParams,
  }
})

export const GROUP_IDS = GROUPS.map((g) => g.id)

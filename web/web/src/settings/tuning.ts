/**
 * The live value of every setting, readable from plain functions. The settings store writes here, so library code
 * needs no React. Read at call time, never at import time, or a change would not show.
 */
import { SETTINGS, BY_KEY } from './schema'

const live: Record<string, number> = Object.fromEntries(SETTINGS.map((s) => [s.key, s.default]))

/** Current value of a setting. Throws on an unknown key so a typo fails loudly. */
export function tv(key: string): number {
  const v = live[key]
  if (v === undefined) throw new Error(`Unknown setting: ${key}`)
  return v
}

export const defaultOf = (key: string): number => {
  const d = BY_KEY[key]
  if (!d) throw new Error(`Unknown setting: ${key}`)
  return d.default
}

/** Replace all values: defaults first, then the given changes. */
export function setTuning(changed: Record<string, number>): void {
  for (const s of SETTINGS) live[s.key] = changed[s.key] ?? s.default
}

export function resetTuning(): void {
  setTuning({})
}

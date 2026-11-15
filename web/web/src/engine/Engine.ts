import type { HistoryOut, RosterOut, SessionOut, Setup, Stroke } from '../contract/types'

/** Nested analysis overrides in camelCase, such as { shot: { faceWeight: 0.9 } }. Only changed values are present. */
export type ConfigOverrides = Record<string, unknown>

export interface DemoOptions {
  n?: number
  seed?: number
  distanceM?: number
  stimpFt?: number
  config?: ConfigOverrides
}

export interface HistoryOptions {
  sessions?: number
  n?: number
  seed?: number
  distanceM?: number
  stimpFt?: number
  config?: ConfigOverrides
}

export interface RosterOptions {
  sessions?: number
  n?: number
  config?: ConfigOverrides
}

export interface StreamHandlers {
  onSetup(setup: Setup): void
  onStroke(stroke: Stroke): void
  /** One stroke could not be analysed. The session carries on. */
  onSkip?(message: string): void
  onEnd(): void
  onError(message: string): void
}

/**
 * Everything the UI needs from the analysis side. Implementations:
 *  - PythonServiceEngine: calls the FastAPI service (laptop, now).
 *  - FixtureEngine: bundled data, works offline (tests, demos, gallery).
 *  - LocalEngine (planned): TypeScript analysis in a Web Worker with native BLE (phone).
 */
export interface Engine {
  readonly name: string
  loadDemo(opts?: DemoOptions): Promise<SessionOut>
  /** Scalar summaries of earlier sessions, oldest first. Used for trends. */
  loadHistory(opts?: HistoryOptions): Promise<HistoryOut>
  /** Several players, each with past sessions. Used by the instructor view. */
  loadRoster(opts?: RosterOptions): Promise<RosterOut>
  /** Push strokes one at a time, as a live session would. Returns a cancel function. */
  stream(opts: DemoOptions, h: StreamHandlers): () => void
}

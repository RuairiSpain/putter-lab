import type { HistoryOut, HistorySession, RosterOut, SessionOut } from '../contract/types'
import type { DemoOptions, Engine, HistoryOptions, StreamHandlers } from '../engine/Engine'
import { setupFor, type Capture } from './analyse'
import type { StrokeAnalyser } from './analyser'
import { applyOverrides, defaultConfig } from './config'
import * as metrics from './metrics'

/** Supplies raw captures. A BLE recorder and a file replay both fit. */
export interface CaptureSource {
  readonly name: string
  distanceM: number
  stimpFt: number
  /** All captures of the session so far. */
  load(n?: number): Promise<Capture[]>
  /** Captures as they are recorded. Returns a cancel function. */
  subscribe(n: number | undefined, onCapture: (c: Capture) => void, onDone: () => void): () => void
}

/** Past sessions, as scalar summaries. A phone would back this with IndexedDB. */
export interface HistoryStore {
  list(o?: HistoryOptions): Promise<HistorySession[]>
}

/** Engine that runs the analysis in TypeScript, with no server. */
export class LocalEngine implements Engine {
  readonly name = 'local'
  private source: CaptureSource
  private analyser: StrokeAnalyser
  private history?: HistoryStore

  constructor(source: CaptureSource, analyser: StrokeAnalyser, history?: HistoryStore) {
    this.source = source
    this.analyser = analyser
    this.history = history
  }

  private cfg(o: DemoOptions) {
    return applyOverrides(defaultConfig({ distanceM: o.distanceM ?? this.source.distanceM, stimpFt: o.stimpFt ?? this.source.stimpFt }), o.config)
  }

  async loadDemo(o: DemoOptions = {}): Promise<SessionOut> {
    const cfg = this.cfg(o)
    const caps = await this.source.load(o.n)
    const strokes = []
    for (let i = 0; i < caps.length; i++) strokes.push(await this.analyser.analyse(caps[i], cfg, `s${i + 1}`))
    return { setup: setupFor(cfg), units: metrics.units(), strokes } as SessionOut
  }

  async loadHistory(o: HistoryOptions = {}): Promise<HistoryOut> {
    const all = (await this.history?.list(o)) ?? []
    return { sessions: o.sessions ? all.slice(-o.sessions) : all }
  }

  /** A phone holds one player's own sessions, so the roster is empty unless a store supplies more. */
  async loadRoster(): Promise<RosterOut> {
    return { players: [] }
  }

  stream(o: DemoOptions, h: StreamHandlers): () => void {
    const cfg = this.cfg(o)
    let i = 0
    let live = true
    // One at a time, in order, so strokes never arrive out of sequence.
    let chain: Promise<void> = Promise.resolve()
    h.onSetup(setupFor(cfg))
    const stop = this.source.subscribe(
      o.n,
      (cap) => {
        const id = `s${++i}`
        chain = chain.then(async () => {
          if (!live) return
          try {
            h.onStroke(await this.analyser.analyse(cap, cfg, id))
          } catch (e) {
            h.onSkip?.(`Stroke ${i} skipped: ${e instanceof Error ? e.message : String(e)}`)
          }
        })
      },
      () => void chain.then(() => live && h.onEnd()),
    )
    return () => {
      live = false
      stop()
    }
  }
}

import { createContext, createElement, useContext, type ReactNode } from 'react'
import { create, useStore, type StoreApi } from 'zustand'
import type { HistorySession, Player, Setup, Stroke } from '../contract/types'
import type { DemoOptions, Engine, HistoryOptions, RosterOptions } from '../engine'

export type Status = 'idle' | 'loading' | 'ready' | 'live' | 'error'

export interface SessionState {
  engineName: string
  status: Status
  error?: string
  /** A non-fatal message, such as a skipped stroke. */
  notice?: string
  setup?: Setup
  units: Record<string, string>
  strokes: Stroke[]
  selectedId?: string
  history: HistorySession[]
  roster: Player[]
  loadRoster(o?: RosterOptions): Promise<void>
  loadHistory(o?: HistoryOptions): Promise<void>
  loadDemo(o?: DemoOptions): Promise<void>
  startLive(o?: DemoOptions): void
  stopLive(): void
  select(id: string): void
}

/** One store per engine. Tests build their own with a stub engine. */
export function createSessionStore(engine: Engine): StoreApi<SessionState> & { <T>(sel: (s: SessionState) => T): T } {
  let cancel: (() => void) | undefined
  return create<SessionState>((set, get) => ({
    engineName: engine.name,
    status: 'idle',
    units: {},
    strokes: [],
    history: [],
    roster: [],
    async loadRoster(o) {
      try {
        const r = await engine.loadRoster(o)
        set({ roster: r.players })
      } catch (e) {
        set({ error: e instanceof Error ? e.message : String(e) })
      }
    },
    async loadHistory(o) {
      try {
        const h = await engine.loadHistory(o)
        set({ history: h.sessions })
      } catch (e) {
        set({ error: e instanceof Error ? e.message : String(e) })
      }
    },
    async loadDemo(o) {
      get().stopLive()
      set({ status: 'loading', error: undefined })
      try {
        const s = await engine.loadDemo(o)
        set({ status: 'ready', setup: s.setup, units: s.units, strokes: s.strokes, selectedId: s.strokes.at(-1)?.id })
      } catch (e) {
        set({ status: 'error', error: e instanceof Error ? e.message : String(e) })
      }
    },
    startLive(o = {}) {
      get().stopLive()
      set({ status: 'live', strokes: [], selectedId: undefined, error: undefined, notice: undefined })
      cancel = engine.stream(o, {
        onSetup: (setup) => set({ setup }),
        onStroke: (st) => set((s) => ({ strokes: [...s.strokes, st], selectedId: st.id })),
        onSkip: (m) => set({ notice: m }),
        onEnd: () => set((s) => (s.status === 'live' ? { status: 'ready' } : {})),
        onError: (m) => set({ status: 'error', error: m }),
      })
    },
    stopLive() {
      cancel?.()
      cancel = undefined
    },
    select(id) {
      set({ selectedId: id })
    },
  })) as never
}

type Store = ReturnType<typeof createSessionStore>
const Ctx = createContext<Store | null>(null)

export function SessionProvider({ store, children }: { store: Store; children: ReactNode }) {
  return createElement(Ctx.Provider, { value: store }, children)
}

export function useSession<T>(selector: (s: SessionState) => T): T {
  const store = useContext(Ctx)
  if (!store) throw new Error('useSession must be used inside SessionProvider')
  return useStore(store as StoreApi<SessionState>, selector)
}

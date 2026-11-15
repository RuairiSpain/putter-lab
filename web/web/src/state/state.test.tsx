import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import fixture from '../fixtures/demo-session.json'
import { Dashboard, PhoneScreen } from '../layouts/Layouts'
import { FixtureEngine, type Engine } from '../engine'
import { createSessionStore, SessionProvider } from './sessionStore'

afterEach(() => vi.useRealTimers())

describe('fixture contract', () => {
  it('every stroke has aligned series and the keys the UI reads', () => {
    for (const s of fixture.strokes as unknown as { series: Record<string, number[]>; metrics: Record<string, number>; derived: Record<string, number> }[]) {
      const n = s.series.t_ms.length
      for (const k of ['speed_m_s', 'accel_m_s2', 'face_yaw_deg', 'face_pitch_deg', 'x_mm', 'y_mm'] as const) expect(s.series[k]).toHaveLength(n)
      for (const k of ['tempo_ratio', 'face_yaw_impact_deg', 'backswing_time_ms', 'forward_time_ms']) expect(typeof s.metrics[k]).toBe('number')
      for (const k of ['start_line_miss_mm', 'pace_error_m']) expect(typeof s.derived[k]).toBe('number')
    }
  })
})

describe('session store', () => {
  it('loads a session and selects the last stroke', async () => {
    const store = createSessionStore(new FixtureEngine())
    await store.getState().loadDemo({ n: 5 })
    const s = store.getState()
    expect(s.status).toBe('ready')
    expect(s.strokes).toHaveLength(5)
    expect(s.selectedId).toBe('s5')
  })
  it('streams strokes one by one and ends', () => {
    vi.useFakeTimers()
    const store = createSessionStore(new FixtureEngine(undefined, 1000))
    store.getState().startLive({ n: 3 })
    expect(store.getState().status).toBe('live')
    act(() => void vi.advanceTimersByTime(1000))
    expect(store.getState().strokes).toHaveLength(1)
    act(() => void vi.advanceTimersByTime(5000))
    expect(store.getState().strokes).toHaveLength(3)
    expect(store.getState().status).toBe('ready')
  })
  it('reports engine errors without throwing', async () => {
    const bad: Engine = { name: 'bad', loadDemo: () => Promise.reject(new Error('offline')), loadHistory: () => Promise.resolve({ sessions: [] }), loadRoster: () => Promise.resolve({ players: [] }), stream: () => () => {} }
    const store = createSessionStore(bad)
    await store.getState().loadDemo()
    expect(store.getState().status).toBe('error')
    expect(store.getState().error).toBe('offline')
  })
  it('cancels a live stream when a session is loaded', async () => {
    vi.useFakeTimers()
    const store = createSessionStore(new FixtureEngine(undefined, 1000))
    store.getState().startLive({ n: 5 })
    await store.getState().loadDemo({ n: 2 })
    act(() => void vi.advanceTimersByTime(10000))
    expect(store.getState().strokes).toHaveLength(2)
  })
})

describe('layouts', () => {
  const cases: [string, () => React.ReactElement, RegExp[]][] = [
    ['Phone live', () => <PhoneScreen tab="live" />, [/Cup view, 2.0 m/, /^Face at impact$/, /^Tempo$/, /^Pace$/]],
    ['Phone stroke', () => <PhoneScreen tab="stroke" />, [/^What happened$/, /^Set-up vs impact$/, /^Stroke path from above$/]],
    ['Phone session', () => <PhoneScreen tab="session" />, [/^Consistency by skill$/, /^Scores$/, /^Face against path$/]],
    ['Phone trends', () => <PhoneScreen tab="trends" />, [/^Score by session$/]],
    ['Dashboard', Dashboard, [/Cup view, 2.0 m/, /^Scores$/, /^Score by session$/]],
  ]
  for (const [name, Layout, titles] of cases) {
    it(`${name} renders its panels from the store`, async () => {
      const store = createSessionStore(new FixtureEngine())
      await store.getState().loadDemo({ n: 12 })
      await store.getState().loadHistory()
      render(<SessionProvider store={store}><Layout /></SessionProvider>)
      for (const t of titles) expect(await screen.findByText(t)).toBeInTheDocument()
    })
  }

  it('phone tab bar marks the current tab and links to the others', () => {
    const store = createSessionStore(new FixtureEngine())
    render(<SessionProvider store={store}><PhoneScreen tab="session" /></SessionProvider>)
    expect(screen.getByRole('tab', { name: 'Session' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Trends' })).toHaveAttribute('href', '#/trends')
    expect(screen.getAllByRole('tab')).toHaveLength(4)
  })

  it('session tab shows a score and the overall value for the fixture', async () => {
    const store = createSessionStore(new FixtureEngine())
    await store.getState().loadDemo({ n: 12 })
    render(<SessionProvider store={store}><PhoneScreen tab="session" /></SessionProvider>)
    expect(await screen.findAllByRole('meter')).toHaveLength(7)
  })

  it('session tab says it needs strokes when there are too few', async () => {
    const store = createSessionStore(new FixtureEngine())
    await store.getState().loadDemo({ n: 3 })
    render(<SessionProvider store={store}><PhoneScreen tab="session" /></SessionProvider>)
    expect(await screen.findByText(/Needs 5 valid strokes \(3 so far\)/)).toBeInTheDocument()
  })

  it('history loads into the store', async () => {
    const store = createSessionStore(new FixtureEngine())
    await store.getState().loadHistory({ sessions: 4 })
    expect(store.getState().history).toHaveLength(4)
  })
})

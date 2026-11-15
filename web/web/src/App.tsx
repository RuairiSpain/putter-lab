import { useEffect, useMemo, useState } from 'react'
import { FixtureEngine, PythonServiceEngine, serviceAvailable, type Engine } from './engine'
import { InlineAnalyser, WorkerAnalyser } from './local/analyser'
import { LocalEngine } from './local/LocalEngine'
import { BleSpike } from './ble/BleSpike'
import { InstructorDashboard } from './layouts/Instructor'
import { Gallery } from './layouts/Gallery'
import { SettingsScreen } from './layouts/SettingsScreen'
import { ReadyScreen } from './layouts/ReadyScreen'
import { AlignScreen } from './layouts/AlignScreen'
import { PracticeScreen } from './layouts/PracticeScreen'
import { LogScreen } from './layouts/LogScreen'
import { HistoryScreen } from './layouts/HistoryScreen'
import { AppBar, APP_ROUTES } from './layouts/AppBar'
import { useRun } from './settings/useRun'
import { sessionParams } from './settings/apply'
import { useSettings } from './settings/store'
import { Dashboard, PhoneScreen, TABS, type Tab } from './layouts/Layouts'
import { createSessionStore, SessionProvider, useSession } from './state/sessionStore'
import './design/tokens.css'

type Route = Tab | 'dashboard' | 'gallery' | 'ble-spike' | 'instructor' | 'settings' | 'ready' | 'align' | 'practice' | 'log' | 'history'
const isTab = (r: Route): r is Tab => TABS.some((t) => t.id === r)
const parse = (): Route => {
  const h = window.location.hash.replace('#/', '')
  if (h === 'dashboard' || h === 'gallery' || h === 'ble-spike' || h === 'instructor' || h === 'settings' || h === 'ready' || h === 'align' || h === 'practice' || h === 'log' || h === 'history' || TABS.some((t) => t.id === h)) return h as Route
  return window.innerWidth >= 900 ? 'dashboard' : 'live'
}

function Nav({ route }: { route: Route }) {
  const status = useSession((s) => s.status)
  const run = useRun()
  const link = (r: Route, label: string) => (
    <a href={`#/${r}`} aria-current={route === r ? 'page' : undefined}>{label}</a>
  )
  return (
    <nav className="pl-nav" aria-label="Views">
      {TABS.map((t) => link(t.id, t.label))}
      {link('dashboard', 'Dashboard')}
      {link('instructor', 'Instructor')}
      {link('align', 'Align')}
      {link('practice', 'Practice')}
      {link('ready', 'Ready')}
      {link('settings', 'Settings')}
      {link('gallery', 'Gallery')}
      <span className="pl-spacer" />
      <button type="button" onClick={run.load}>Load session</button>
      <button type="button" onClick={run.live} disabled={status === 'live'}>Go live</button>
    </nav>
  )
}

function Shell() {
  const [route, setRoute] = useState<Route>(parse)
  const { status, error, notice, loadDemo, loadHistory, loadRoster } = useSession((s) => s)
  const run = useRun()
  useEffect(() => {
    const f = () => setRoute(parse())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  useEffect(() => {
    const { values, markLoaded } = useSettings.getState()
    const p = sessionParams(values)
    void loadDemo({ n: 12, seed: 3, ...p })
    markLoaded()
    void loadHistory({ sessions: 6, n: 10, ...p })
  }, [loadDemo, loadHistory])
  useEffect(() => {
    if (route === 'instructor') void loadRoster({ sessions: 4, n: 8, config: sessionParams(useSettings.getState().values).config })
  }, [route, loadRoster])
  return (
    <>
      {APP_ROUTES.includes(route) ? <AppBar route={route} /> : <Nav route={route} />}
      {notice && <div className="pl-banner" role="status">{notice}</div>}
      {status === 'error' && <div className="pl-banner" role="alert">{error}</div>}
      {route === 'ble-spike' ? <BleSpike /> : route === 'align' ? <AlignScreen /> : route === 'practice' ? <PracticeScreen /> : route === 'log' ? <LogScreen /> : route === 'history' ? <HistoryScreen /> : route === 'ready' ? <ReadyScreen /> : route === 'settings' ? <SettingsScreen /> : route === 'instructor' ? <InstructorDashboard /> : route === 'gallery' ? <Gallery /> : isTab(route) ? (
        <PhoneScreen tab={route} controls={route === 'live' ? (
          <div className="pl-controls">
            <button type="button" onClick={run.load}>Load session</button>
            <button type="button" onClick={run.live} disabled={status === 'live'}>Go live</button>
          </div>) : undefined} />
      ) : <Dashboard />}
    </>
  )
}

export default function App() {
  const [engine, setEngine] = useState<Engine | null>(null)
  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).get('engine')
    if (forced === 'fixture') return setEngine(new FixtureEngine())
    if (forced === 'local') {
      void Promise.all([import('./fixtures/raw-captures.json'), import('./fixtures/demo-history.json'), import('./local/ReplaySource')]).then(([raw, hist, rs]) => {
        const analyser = typeof Worker === 'undefined' ? new InlineAnalyser() : new WorkerAnalyser(new Worker(new URL('./local/analyse.worker.ts', import.meta.url), { type: 'module' }))
        const history = { list: () => Promise.resolve((hist.default as unknown as { sessions: never[] }).sessions) }
        setEngine(new LocalEngine(new rs.ReplaySource(raw.default as never), analyser, history))
      })
      return
    }
    void serviceAvailable().then((ok) => setEngine(ok ? new PythonServiceEngine() : new FixtureEngine()))
  }, [])
  const store = useMemo(() => (engine ? createSessionStore(engine) : null), [engine])
  if (!store) return <div className="pl-empty">Connecting</div>
  return (
    <SessionProvider store={store}>
      <Shell />
    </SessionProvider>
  )
}

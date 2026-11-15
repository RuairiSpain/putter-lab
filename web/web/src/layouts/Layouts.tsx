import type { ReactNode } from 'react'
import { useSession } from '../state/sessionStore'
import { VerticalPathPanel, GripPanel, LengthSpeedPanel, ReplayPanel, RunChartPanel, CupPanel, FaceCurvePanel, FacePanel, PacePanel, PathPanel, ProfilePanel, RadarPanel, ReadoutPanel, ScatterPanel, ScorePanel, SetupImpactPanel, StripPanel, TempoPanel, TrendsPanel } from './Panels'
import './layouts.css'

function Header() {
  const { setup, strokes, status, engineName } = useSession((s) => s)
  return (
    <header className="pl-header">
      <a className="pl-gear" href="#/align">Align</a>
      <a className="pl-gear" href="#/settings" aria-label="Settings">Settings</a>
      <strong>{setup ? `${setup.distance_m.toFixed(1)} m · Stimp ${setup.stimp_ft}` : 'Putter Lab'}</strong>
      <span>{strokes.length} strokes · {status === 'live' ? 'live' : status} · {engineName}</span>
    </header>
  )
}

export type Tab = 'live' | 'stroke' | 'session' | 'trends'
export const TABS: { id: Tab; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'stroke', label: 'Stroke' },
  { id: 'session', label: 'Session' },
  { id: 'trends', label: 'Trends' },
]

/** Phone tab 1: what to look at while putting. */
export function LiveTab({ controls }: { controls?: ReactNode }) {
  return (
    <>
      <Header />
      {controls}
      <CupPanel />
      <StripPanel />
      <FacePanel />
      <TempoPanel />
      <PacePanel />
    </>
  )
}

/** Phone tab 2: one stroke in detail. Pick it from the strip. */
export function StrokeTab() {
  return (
    <>
      <Header />
      <StripPanel />
      <ReadoutPanel />
      <SetupImpactPanel />
      <FaceCurvePanel />
      <ProfilePanel />
      <ReplayPanel />
      <GripPanel />
      <PathPanel />
      <VerticalPathPanel />
    </>
  )
}

/** Phone tab 3: how consistent the whole session was. */
export function SessionTab() {
  return (
    <>
      <Header />
      <RadarPanel />
      <ScorePanel />
      <ScatterPanel />
      <RunChartPanel />
      <LengthSpeedPanel />
    </>
  )
}

/** Phone tab 4: change across sessions. */
export function TrendsTab() {
  return (
    <>
      <Header />
      <TrendsPanel />
    </>
  )
}

const BODY: Record<Tab, (p: { controls?: ReactNode }) => ReactNode> = {
  live: (p) => <LiveTab {...p} />,
  stroke: () => <StrokeTab />,
  session: () => <SessionTab />,
  trends: () => <TrendsTab />,
}

/** Phone shell: one column of panels and a bottom tab bar. */
export function PhoneScreen({ tab, controls }: { tab: Tab; controls?: ReactNode }) {
  return (
    <div className="pl-phone">
      <main className="pl-live" id={`tab-${tab}`} role="tabpanel" aria-labelledby={`tabbtn-${tab}`}>{BODY[tab]({ controls })}</main>
      <nav className="pl-tabbar" role="tablist" aria-label="Sections">
        {TABS.map((t) => (
          <a key={t.id} id={`tabbtn-${t.id}`} role="tab" href={`#/${t.id}`} aria-selected={tab === t.id} aria-current={tab === t.id ? 'page' : undefined}>{t.label}</a>
        ))}
      </nav>
    </div>
  )
}

/** Laptop: the same panels in a grid. The grid reflows by container width, so phones fall back to one column. */
export function Dashboard() {
  return (
    <main className="pl-dash">
      <Header />
      <div className="pl-dash-grid">
        <div className="pl-span-2"><CupPanel /></div>
        <FacePanel />
        <ReadoutPanel />
        <div className="pl-span-all"><StripPanel /></div>
        <SetupImpactPanel />
        <div className="pl-span-2"><ProfilePanel /></div>
        <div className="pl-stack"><TempoPanel /><PacePanel /></div>
        <div className="pl-span-2"><PathPanel /></div>
        <div className="pl-span-2"><VerticalPathPanel /></div>
        <div className="pl-span-2"><FaceCurvePanel /></div>
        <div className="pl-span-2"><RadarPanel /></div>
        <div className="pl-span-2"><ScatterPanel /></div>
        <div className="pl-span-2"><ReplayPanel /></div>
        <div className="pl-span-2"><GripPanel /></div>
        <div className="pl-span-2"><RunChartPanel /></div>
        <div className="pl-span-2"><LengthSpeedPanel /></div>
        <div className="pl-span-2"><ScorePanel /></div>
        <div className="pl-span-2"><TrendsPanel /></div>
      </div>
    </main>
  )
}

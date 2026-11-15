import type { ReactNode } from 'react'

export type AppTab = 'practice' | 'align' | 'history' | 'settings'
export const APP_TABS: AppTab[] = ['practice', 'align', 'history', 'settings']
/** Routes that belong to the phone app. They get the bottom bar and no developer navigation. */
export const APP_ROUTES = ['practice', 'align', 'history', 'settings', 'log', 'ready']

const svg = (d: ReactNode) => <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
const ICONS: Record<AppTab, ReactNode> = {
  practice: svg(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="0.5" /></>),
  align: svg(<><path d="M12 3v18" /><path d="M8 7l4-4 4 4" /><path d="M5 21h14" /></>),
  history: svg(<><path d="M4 19V9" /><path d="M10 19V5" /><path d="M16 19v-7" /><path d="M21 19H3" /></>),
  settings: svg(<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></>),
}
const LABEL: Record<AppTab, string> = { practice: 'Practice', align: 'Align', history: 'History', settings: 'Settings' }

/** Bottom tab bar on a phone. A left rail in landscape. Four places only. */
export function AppBar({ route }: { route: string }) {
  // The log and the ready check live under Settings.
  const here: AppTab | null = route === 'log' || route === 'ready' ? 'settings' : (APP_TABS as string[]).includes(route) ? (route as AppTab) : null
  return (
    <nav className="pl-appbar" aria-label="Sections">
      {APP_TABS.map((t) => (
        <a key={t} href={`#/${t}`} aria-current={here === t ? 'page' : undefined}>
          {ICONS[t]}
          <span>{LABEL[t]}</span>
        </a>
      ))}
    </nav>
  )
}

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { APPLIES_NOTE, FIXED, GROUPS, SETTINGS, SOURCE_LABEL, SOURCE_NOTE, type GroupId, type SettingDef } from '../settings/schema'
import { useSettings } from '../settings/store'
import { useRun } from '../settings/useRun'
import { useSession } from '../state/sessionStore'
import './settings.css'

type TabId = GroupId | 'fixed'

const fmt = (v: number) => String(Math.round(v * 10000) / 10000)
const isEstimate = (d: SettingDef) => d.source !== 'published' && d.source !== 'rules'
export const outsideNormal = (d: SettingDef, v: number) => d.kind === 'number' && (v < d.normal[0] || v > d.normal[1])

function RangeBar({ d, value }: { d: SettingDef; value: number }) {
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - d.min) / (d.max - d.min)) * 100))}%`
  return (
    <div className="pl-set-bar" aria-hidden="true">
      <span className="pl-set-normal" style={{ left: pos(d.normal[0]), width: `calc(${pos(d.normal[1])} - ${pos(d.normal[0])})` }} />
      <span className="pl-set-default" style={{ left: pos(d.default) }} />
      <span className="pl-set-marker" style={{ left: pos(value) }} />
    </div>
  )
}

function Row({ d }: { d: SettingDef }) {
  const value = useSettings((s) => s.values[d.key] ?? d.default)
  const changed = useSettings((s) => s.values[d.key] !== undefined)
  const set = useSettings((s) => s.set)
  const reset = useSettings((s) => s.reset)
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const id = `set-${d.key}`
  const shown = draft ?? fmt(value)
  const out = outsideNormal(d, value)

  const edit = (text: string) => {
    setDraft(text)
    if (text.trim() === '' || !Number.isFinite(Number(text))) return setError('Enter a number.')
    setError(set(d.key, Number(text)))
  }
  const done = () => { setDraft(null); setError(null) }

  return (
    <li className="pl-set-row" data-changed={changed || undefined}>
      <div className="pl-set-head">
        <label htmlFor={id} className="pl-set-label">{d.label}</label>
        <span className="pl-set-badge" title={SOURCE_NOTE[d.source]}>{SOURCE_LABEL[d.source]}</span>
        {changed && <span className="pl-set-badge pl-set-changed">Changed</span>}
        {out && <span className="pl-set-badge pl-set-out">Outside typical range</span>}
      </div>
      <p className="pl-set-explain">{d.explain}</p>
      <div className="pl-set-control">
        {d.kind === 'bool' ? (
          <label className="pl-set-check">
            <input id={id} type="checkbox" checked={value === 1} onChange={(e) => set(d.key, e.target.checked ? 1 : 0)} />
            {value === 1 ? 'On' : 'Off'}
          </label>
        ) : (
          <>
            <input id={id} type="number" inputMode="decimal" value={shown} min={d.min} max={d.max} step={d.step}
              aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : undefined}
              onChange={(e) => edit(e.target.value)} onBlur={done} />
            {d.unit && <span className="pl-set-unit">{d.unit}</span>}
          </>
        )}
        <button type="button" className="pl-set-reset" onClick={() => { reset(d.key); done() }} disabled={!changed} aria-label={`Reset ${d.label} to ${fmt(d.default)}`}>
          Reset
        </button>
      </div>
      {error && <p id={`${id}-err`} className="pl-set-error" role="alert">{error}</p>}
      {d.kind === 'number' && <RangeBar d={d} value={value} />}
      <p className="pl-set-meta">
        {d.kind === 'number' ? <>Typical range: {fmt(d.normal[0])} to {fmt(d.normal[1])} {d.unit}{isEstimate(d) ? ' (my estimate)' : ''}. </> : null}
        Default: {d.kind === 'bool' ? (d.default === 1 ? 'On' : 'Off') : `${fmt(d.default)} ${d.unit}`}. {APPLIES_NOTE[d.applies]}
      </p>
    </li>
  )
}

export function SettingsScreen() {
  const [tab, setTab] = useState<TabId>('putt')
  const [confirmAll, setConfirmAll] = useState(false)
  const values = useSettings((s) => s.values)
  const resetGroup = useSettings((s) => s.resetGroup)
  const resetAll = useSettings((s) => s.resetAll)
  const needsReload = useSettings((s) => s.needsReload())
  const engineName = useSession((s) => s.engineName)
  const run = useRun()
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({})
  const ids: TabId[] = [...GROUPS.map((g) => g.id), 'fixed']

  useEffect(() => { if (!Object.keys(values).length) setConfirmAll(false) }, [values])

  const count = (g: GroupId) => SETTINGS.filter((s) => s.group === g && values[s.key] !== undefined).length
  const total = Object.keys(values).length
  const onKey = (e: KeyboardEvent) => {
    const i = ids.indexOf(tab)
    const next = e.key === 'ArrowRight' ? ids[(i + 1) % ids.length] : e.key === 'ArrowLeft' ? ids[(i + ids.length - 1) % ids.length] : null
    if (next) { e.preventDefault(); setTab(next); tabs.current[next]?.focus() }
  }
  const group = GROUPS.find((g) => g.id === tab)

  return (
    <main className="pl-settings">
      <header className="pl-set-top">
        <h1>Settings</h1>
        <span><a href="#/ready">Ready to putt</a> <a href="#/practice">Back</a></span>
      </header>
      {engineName === 'fixture' && (
        <div className="pl-banner" role="status">This demo uses bundled data, so putt, putter, detection and target settings do not change its analysis. Scoring, hands and view settings still apply.</div>
      )}
      {needsReload && (
        <div className="pl-banner" role="status">
          Some settings apply when the session is next loaded.
          <button type="button" onClick={run.load}>Reload session</button>
        </div>
      )}
      <div role="tablist" aria-label="Setting groups" className="pl-set-tabs" onKeyDown={onKey}>
        {ids.map((id) => {
          const label = id === 'fixed' ? 'Fixed' : (BY_LABEL[id] ?? id)
          const n = id === 'fixed' ? 0 : count(id)
          return (
            <button key={id} ref={(el) => { tabs.current[id] = el }} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="set-panel"
              tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>
              {label}{n > 0 && <span className="pl-set-count" aria-label={`${n} changed`}>{n}</span>}
            </button>
          )
        })}
      </div>
      <section id="set-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="pl-set-panel">
        {tab === 'fixed' ? (
          <>
            <p className="pl-set-blurb">Values the code treats as fixed. They are listed so nothing is hidden. None can be changed here.</p>
            <ul className="pl-set-list">
              {FIXED.map((f) => (
                <li key={f.label} className="pl-set-row">
                  <div className="pl-set-head"><span className="pl-set-label">{f.label}</span><span className="pl-set-badge">{SOURCE_LABEL[f.source]}</span></div>
                  <p className="pl-set-fixed">{f.value}</p>
                  <p className="pl-set-explain">{f.explain}</p>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p className="pl-set-blurb">{group?.blurb}</p>
            <div className="pl-set-actions">
              <button type="button" onClick={() => resetGroup(tab)} disabled={count(tab) === 0}>Reset this tab</button>
            </div>
            <ul className="pl-set-list">
              {SETTINGS.filter((s) => s.group === tab).map((d) => <Row key={d.key} d={d} />)}
            </ul>
          </>
        )}
      </section>
      <footer className="pl-set-foot">
        {confirmAll ? (
          <>
            <span>Reset all {total} changed settings to their defaults?</span>
            <button type="button" onClick={() => { resetAll(); setConfirmAll(false) }}>Yes, reset all</button>
            <button type="button" onClick={() => setConfirmAll(false)}>Cancel</button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirmAll(true)} disabled={total === 0}>Reset all</button>
        )}
        <span className="pl-set-saved">Saved on this device.</span>
      </footer>
    </main>
  )
}

const BY_LABEL: Record<string, string> = Object.fromEntries(GROUPS.map((g) => [g.id, g.label]))


import { useState } from 'react'
import { create } from 'zustand'
import { strokeChecks, type CheckLevel } from '../lib/readiness'
import { BY_KEY } from '../settings/schema'
import { useSettings } from '../settings/store'
import { useSession } from '../state/sessionStore'
import './settings.css'

const KEY = 'putterlab.ready.v1'
const read = (): string[] => { try { const v = JSON.parse(window.localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] } catch { return [] } }
const write = (v: string[]) => { try { window.localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* lasts for the visit */ } }

export const useReady = create<{ done: string[]; toggle(id: string): void; clear(): void }>((set, get) => ({
  done: read(),
  toggle: (id) => { const done = get().done.includes(id) ? get().done.filter((d) => d !== id) : [...get().done, id]; write(done); set({ done }) },
  clear: () => { write([]); set({ done: [] }) },
}))

interface Step { id: string; title: string; how: string; link?: { href: string; label: string }; value?: () => string }

const STEPS = (v: (k: string) => number): Step[] => [
  { id: 'charge', title: 'Charge and label the sensors', how: 'Charge both. Label one Head and one Grip so they cannot swap.' },
  { id: 'head', title: 'Mount the head sensor', how: 'Fix it behind the head, flat, with its X axis along the face normal. It must not move on the putter.' },
  { id: 'offset', title: 'Measure sensor to face', how: 'Measure from the sensor to the middle of the face with a ruler, in metres. A wrong value biases path angle.', link: { href: '#/settings', label: 'Putter tab' }, value: () => `Now ${v('sensorX')} m along the face normal.` },
  { id: 'grip', title: 'Mount the grip sensor (optional)', how: 'Fix it tight on the shaft just below the grip. Skip this if you have one sensor.' },
  { id: 'rate', title: 'Set the sample rate', how: 'Set both sensors to the rate in Settings. A mismatch breaks the timing.', link: { href: '#/settings', label: 'Putter tab' }, value: () => `Settings expect ${v('rateHz')} Hz.` },
  { id: 'putt', title: 'Set distance and green speed', how: 'Use the distance you will putt from and the Stimp reading for the green.', link: { href: '#/settings', label: 'Putt tab' }, value: () => `Now ${v('distanceM')} m, Stimp ${v('stimpFt')}.` },
  { id: 'ble', title: 'Run the Bluetooth timing test', how: 'Record at least 10 s with both sensors. Fix any warning or failure before putting.', link: { href: '#/ble-spike', label: 'Bluetooth test' }, value: () => `Limits: gap under ${v('bleGapWarn')} ms, lost samples under ${v('bleLostWarn') + 1}.` },
  { id: 'target', title: 'Pick one target', how: 'Hit five or more putts at the same target from the same spot. Do not change putter, ball or grip during the run.' },
]

const WORD: Record<CheckLevel, string> = { pending: 'Waiting', pass: 'Good', warn: 'Check', fail: 'Fix' }

export function ReadyScreen() {
  const done = useReady((s) => s.done)
  const toggle = useReady((s) => s.toggle)
  const clear = useReady((s) => s.clear)
  const strokes = useSession((s) => s.strokes)
  const engineName = useSession((s) => s.engineName)
  const values = useSettings((s) => s.values)
  const value = (k: string) => values[k] ?? BY_KEY[k].default
  const [confirm, setConfirm] = useState(false)
  const steps = STEPS(value)
  const checks = strokeChecks(strokes)
  return (
    <main className="pl-settings">
      <header className="pl-set-top"><h1>Ready to putt</h1><a href="#/practice">Back</a></header>
      <p className="pl-set-blurb">Work down the list before the first real session. Ticks are saved on this device.</p>
      {engineName === 'fixture' && <div className="pl-banner" role="status">This is the bundled demo, so the stroke checks below describe simulated data.</div>}
      <h2 className="pl-set-blurb">Set-up</h2>
      <ul className="pl-set-list">
        {steps.map((s, i) => (
          <li key={s.id} className="pl-set-row">
            <label className="pl-set-check">
              <input type="checkbox" checked={done.includes(s.id)} onChange={() => toggle(s.id)} />
              <span className="pl-set-label">{i + 1}. {s.title}</span>
            </label>
            <p className="pl-set-explain">{s.how}</p>
            {s.value && <p className="pl-set-meta">{s.value()} {s.link && <a href={s.link.href}>{s.link.label}</a>}</p>}
            {!s.value && s.link && <p className="pl-set-meta"><a href={s.link.href}>{s.link.label}</a></p>}
          </li>
        ))}
      </ul>
      <h2 className="pl-set-blurb">Checks on your strokes</h2>
      <ul className="pl-set-list">
        {checks.map((c) => (
          <li key={c.id} className="pl-set-row">
            <div className="pl-set-head"><span className="pl-set-label">{c.label}</span><span className={`pl-set-badge ${c.level === 'pass' ? '' : c.level === 'pending' ? '' : 'pl-set-out'}`}>{WORD[c.level]}</span></div>
            <p className="pl-set-explain">{c.detail}</p>
          </li>
        ))}
      </ul>
      <footer className="pl-set-foot">
        {confirm ? (
          <><span>Clear all ticks?</span><button type="button" onClick={() => { clear(); setConfirm(false) }}>Yes, clear</button><button type="button" onClick={() => setConfirm(false)}>Cancel</button></>
        ) : <button type="button" onClick={() => setConfirm(true)} disabled={done.length === 0}>Clear ticks</button>}
        <span className="pl-set-saved">{done.length} of {steps.length} done</span>
      </footer>
    </main>
  )
}

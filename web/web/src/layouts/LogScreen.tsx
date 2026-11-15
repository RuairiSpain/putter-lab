import { useSyncExternalStore, useState } from 'react'
import { log, type Level } from '../lib/log'
import './settings.css'
import './practice.css'

const subscribe = (f: () => void) => log.subscribe(f)
const snapshot = () => log.entries().length + ':' + log.droppedCount() + ':' + (log.entries().at(-1)?.t ?? 0) + ':' + JSON.stringify(log.entries().at(-1)?.data ?? '')

export function LogScreen() {
  useSyncExternalStore(subscribe, snapshot)
  const [msg, setMsg] = useState('')
  const [show, setShow] = useState<Level>('info')
  const rank = { debug: 0, info: 1, warn: 2, error: 3 }
  const rows = log.entries().filter((e) => rank[e.level] >= rank[show]).slice(-200).reverse()
  const prev = log.previousRun()
  const text = () => log.exportText({ ua: navigator.userAgent, screen: `${window.innerWidth}x${window.innerHeight}`, hash: window.location.hash })
  const copy = async () => {
    try { await navigator.clipboard.writeText(text()); setMsg('Copied.') } catch { setMsg('Could not copy. Use Download.') }
  }
  const download = () => {
    try {
      const url = URL.createObjectURL(new Blob([text()], { type: 'text/plain' }))
      const a = document.createElement('a'); a.href = url; a.download = `putter-lab-log-${Date.now()}.txt`; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setMsg('Saved.')
    } catch { setMsg('Could not save.') }
  }
  return (
    <main className="pl-settings pl-log">
      <header className="pl-set-top"><h1>Log</h1><a href="#/practice">Back</a></header>
      <p className="pl-set-blurb">Decisions and problems, newest first. No sensor data or personal details. Send this if something goes wrong.</p>
      <div className="pl-set-actions">
        <button type="button" className="pl-set-reset" onClick={() => void copy()}>Copy</button>
        <button type="button" className="pl-set-reset" onClick={download}>Download</button>
        <button type="button" className="pl-set-reset" onClick={() => log.clear()}>Clear</button>
        <label className="pl-set-meta">Show <select aria-label="Log level" value={show} onChange={(e) => { const v = e.target.value as Level; setShow(v); log.setLevel(v === 'debug' ? 'debug' : 'info') }}>
          <option value="info">Everything</option><option value="warn">Warnings and errors</option><option value="error">Errors</option><option value="debug">Detail</option>
        </select></label>
      </div>
      <p className="pl-set-meta" role="status">{msg}</p>
      {prev.length > 0 && <p className="pl-set-meta">{prev.length} warnings or errors were saved from earlier runs.</p>}
      <ul className="pl-logrows">
        {rows.length === 0 && <li className="pl-set-meta">Nothing logged yet.</li>}
        {rows.map((e, i) => (
          <li key={`${e.t}-${i}`} data-level={e.level}><span className="pl-set-meta">{new Date(e.t).toLocaleTimeString('en-GB')} · {e.level} · {e.scope}</span><br />{e.msg}{e.data ? <span className="pl-set-meta"> {JSON.stringify(e.data)}</span> : null}</li>
        ))}
      </ul>
    </main>
  )
}

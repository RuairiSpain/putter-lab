import { useRef, useState } from 'react'
import raw from '../fixtures/raw-captures.json'
import type { Capture } from '../local/analyse'
import { nativeBleAvailable, pickNative, pickWebBluetooth, webBluetoothAvailable } from './links'
import { scheduleNotifications, SimLink, type SimFaults } from './SimLink'
import { runSpike, type SpikeResult } from './spike'
import type { Verdict } from './timingReport'
import { monotonicSeconds, type BleLink } from './transport'
import './ble.css'

type Mode = 'sim' | 'web' | 'native'
/** Faults for the head and the grip sensor in turn. */
const PRESETS: Record<string, [SimFaults, SimFaults]> = {
  'Clean link': [{}, {}],
  'Stalls': [{ stallProb: 0.12, stallEvents: [6, 14] }, { stallProb: 0.12, stallEvents: [6, 14] }],
  'Lost samples': [{ lossProb: 0.02 }, { lossProb: 0.02 }],
  'Small MTU, split packets': [{ splitPackets: true }, { splitPackets: true }],
  'Grip arrives 8 ms late': [{}, { delayS: 0.008 }],
  'Grip arrives 25 ms late': [{}, { delayS: 0.025 }],
}
const WORD: Record<Verdict, string> = { pass: '✓ Pass', warn: '! Warning', fail: '✗ Fail' }

/** Dev screen for measuring BLE timing on a real device. The simulated mode works anywhere. */
export function BleSpike() {
  const [mode, setMode] = useState<Mode>(webBluetoothAvailable() ? 'web' : nativeBleAvailable() ? 'native' : 'sim')
  const [preset, setPreset] = useState('Clean link')
  const [seconds, setSeconds] = useState(10)
  const [links, setLinks] = useState<BleLink[]>([])
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<SpikeResult | null>(null)
  const [error, setError] = useState('')
  const urlRef = useRef<string>('')

  const pair = async (label: string, configure: boolean) => {
    setError('')
    try {
      const link = mode === 'native' ? await pickNative(label, configure) : await pickWebBluetooth(label, configure)
      setLinks((l) => [...l, link])
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const record = async () => {
    setBusy(true); setError(''); setResult(null)
    try {
      let use = links
      let dur = seconds
      if (mode === 'sim') {
        const cap = (raw.captures as unknown as (Capture & { grip: Capture })[])[2]
        const [hf, gf] = PRESETS[preset]
        use = [new SimLink('head (simulated)', scheduleNotifications(cap, hf, 1)), new SimLink('grip (simulated)', scheduleNotifications(cap.grip, gf, 2))]
        dur = 4
      }
      const r = await runSpike(use, { durationS: dur, clock: monotonicSeconds })
      setResult(r)
      urlRef.current = URL.createObjectURL(new Blob([JSON.stringify(r.log)], { type: 'application/json' }))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const m = result?.stroke?.metrics
  return (
    <main className="pl-spike">
      <h2>BLE timing check</h2>
      <p className="pl-spike-note">Records both sensors, then reports whether arrival timing is good enough for the analysis. Do one run with the putter still, then several strokes.</p>
      <div className="pl-spike-row">
        <label>Source
          <select value={mode} onChange={(e) => { setMode(e.target.value as Mode); setLinks([]) }}>
            <option value="sim">Simulated sensors</option>
            <option value="web" disabled={!webBluetoothAvailable()}>Web Bluetooth{webBluetoothAvailable() ? '' : ' (not available here)'}</option>
            <option value="native" disabled={!nativeBleAvailable()}>Native Capacitor{nativeBleAvailable() ? '' : ' (not available here)'}</option>
          </select>
        </label>
        {mode === 'sim' ? (
          <label>Fault
            <select value={preset} onChange={(e) => setPreset(e.target.value)}>{Object.keys(PRESETS).map((k) => <option key={k}>{k}</option>)}</select>
          </label>
        ) : (
          <label>Record for (s)
            <input type="number" min={3} max={60} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} />
          </label>
        )}
      </div>
      {mode !== 'sim' && (
        <div className="pl-spike-row">
          <button type="button" onClick={() => void pair('head', true)} disabled={links.length >= 1}>Pair head sensor</button>
          <button type="button" onClick={() => void pair('grip', true)} disabled={links.length !== 1}>Pair grip sensor</button>
          <span>{links.map((l) => l.label).join(', ') || 'No sensors paired'}</span>
        </div>
      )}
      <div className="pl-spike-row">
        <button type="button" className="pl-primary" onClick={() => void record()} disabled={busy || (mode !== 'sim' && !links.length)}>
          {busy ? 'Recording' : 'Record'}
        </button>
        {result && <a className="pl-spike-dl" href={urlRef.current} download="ble-timing-log.json">Download log</a>}
      </div>
      {error && <div className="pl-banner" role="alert">{error}</div>}
      {result && (
        <section aria-label="Result">
          <div className={`pl-spike-verdict pl-v-${result.verdict}`}>{result.reports.every((r) => !r) ? 'No data received' : WORD[result.verdict]}</div>
          {result.reports.map((r, i) => r ? (
            <div key={i} className="pl-card">
              <h3>{r.label}</h3>
              <p className="pl-spike-sub">{r.samples} samples in {r.durationS.toFixed(1)} s, {r.measuredRateHz.toFixed(1)} Hz measured, {r.samplesPerNotification.p50.toFixed(0)} per notification (max {r.samplesPerNotification.max})</p>
              <table className="pl-spike-table">
                <thead><tr><th scope="col">Check</th><th scope="col">Value</th><th scope="col">Result</th></tr></thead>
                <tbody>{r.checks.map((c) => (
                  <tr key={c.name} className={`pl-v-${c.verdict}`}><th scope="row">{c.name}<small>{c.limit}</small></th><td>{c.value.toFixed(c.unit === '' ? 0 : 1)} {c.unit}</td><td>{WORD[c.verdict]}</td></tr>
                ))}</tbody>
              </table>
              {r.notes.length > 0 && <ul className="pl-spike-notes">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
            </div>
          ) : <div key={i} className="pl-card"><h3>Sensor {i + 1}</h3><p>Too few samples to report. Fewer than 160 arrived.</p></div>)}
          {result.pair && (
            <div className="pl-card" aria-label="Head and grip together">
              <h3>Head and grip together</h3>
              <p className="pl-spike-sub">{result.pair.rateHz.map((h) => `${h.toFixed(1)} Hz`).join(' and ')} measured{result.pair.aligned ? `, rotation curves match at ${result.pair.correlation.toFixed(2)}` : ''}</p>
              <table className="pl-spike-table">
                <thead><tr><th scope="col">Check</th><th scope="col">Value</th><th scope="col">Result</th></tr></thead>
                <tbody>{result.pair.checks.map((c) => (
                  <tr key={c.name} className={`pl-v-${c.verdict}`}><th scope="row">{c.name}<small>{c.limit}</small></th><td>{c.value.toFixed(1)} {c.unit}</td><td>{WORD[c.verdict]}</td></tr>
                ))}</tbody>
              </table>
              <ul className="pl-spike-notes">{result.pair.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </div>
          )}
          <div className="pl-card">
            <h3>Recorded stroke</h3>
            {m ? <p>Analysed on this device: face {m.face_yaw_impact_deg.toFixed(1)}°, path {m.path_angle_impact_deg.toFixed(1)}°, speed {m.impact_speed_m_s.toFixed(2)} m/s, tempo {m.tempo_ratio.toFixed(2)}:1{m.handle_head_ratio != null ? `, hands travel ${Math.round(100 * m.handle_head_ratio)}% as far as the head` : ''}{result.stroke!.quality.valid ? '' : '. Marked invalid.'}</p>
              : <p>{result.strokeError ?? 'No stroke analysed.'}</p>}
          </div>
        </section>
      )}
    </main>
  )
}

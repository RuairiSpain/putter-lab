import { useEffect, useState } from 'react'
import { reference, useAlign, wantsThird, type Mode, type Points } from '../state/alignStore'
import { planWords, type Plan } from '../lib/puttPlan'
import { tv } from '../settings/tuning'
import { slopeWords } from '../lib/slope'
import { motionAvailable } from '../lib/phoneMotion'
import { beep, buzz } from '../lib/cue'
import { FT } from '../local/config'
import { useSettings } from '../settings/store'
import { useHead } from '../state/headStore'
import { VideoCapture } from './VideoCapture'
import './settings.css'
import './align.css'

const MODES: { id: Mode; label: string; text: string }[] = [
  { id: 'align', label: 'Alignment only', text: 'Measure the slope, find the start line and line the putter up. The phone is put away after the tap.' },
  { id: 'video', label: 'Video only', text: 'Record the ball and putter to check the ball roll. No alignment.' },
  { id: 'both', label: 'Both', text: 'Align first, then record from a tripod.' },
]

function PhoneDiagram({ plan }: { plan: Plan }) {
  const L = 170
  const dx = Math.tan((plan.aimRightDeg * Math.PI) / 180) * L
  return (
    <svg className="pl-phone-diagram" viewBox="0 0 230 250" role="img" aria-label={`Phone screen. The long line is the start line. The hole line leans ${Math.abs(plan.aimRightDeg).toFixed(1)} degrees ${plan.aimRightDeg >= 0 ? 'left' : 'right'}.`}>
      <rect x="30" y="15" width="100" height="220" rx="12" fill="none" stroke="currentColor" strokeWidth="2" />
      <line x1="80" y1="225" x2="80" y2="55" stroke="var(--pl-accent)" strokeWidth="4" />
      <polygon points="80,40 70,60 90,60" fill="var(--pl-accent)" />
      <line x1="80" y1="225" x2={80 - dx} y2={225 - L} stroke="currentColor" strokeWidth="2" strokeDasharray="6 4" />
      <circle cx={80 - dx} cy={225 - L} r="5" fill="none" stroke="currentColor" strokeWidth="2" />
      <text x="138" y="62" fontSize="10" fill="currentColor">Hole line</text>
      <text x="138" y="112" fontSize="10" fill="currentColor">Start line</text>
    </svg>
  )
}

function Putt() {
  const units = useAlign((s) => s.units)
  const setUnits = useAlign((s) => s.setUnits)
  const dist = useSettings((s) => s.values.distanceM ?? 2)
  const stimp = useSettings((s) => s.values.stimpFt ?? 10)
  const set = useSettings((s) => s.set)
  const [err, setErr] = useState<string | null>(null)
  const shown = units === 'm' ? dist : Math.round((dist / FT) * 10) / 10
  const onDist = (text: string) => {
    const v = Number(text)
    if (text.trim() === '' || !Number.isFinite(v)) return setErr('Enter a number.')
    setErr(set('distanceM', Math.round((units === 'm' ? v : v * FT) * 100) / 100))
  }
  return (
    <div className="pl-set-row">
      <div className="pl-set-head"><span className="pl-set-label">Putt</span></div>
      <div className="pl-set-control">
        <label>Distance <input type="number" inputMode="decimal" value={shown} step={units === 'm' ? 0.1 : 0.5} onChange={(e) => onDist(e.target.value)} aria-label="Putt distance" /></label>
        <span role="group" aria-label="Units">
          <button type="button" className="pl-set-reset" aria-pressed={units === 'm'} onClick={() => setUnits('m')}>m</button>
          <button type="button" className="pl-set-reset" aria-pressed={units === 'ft'} onClick={() => setUnits('ft')}>ft</button>
        </span>
        <label>Stimp <input type="number" inputMode="decimal" value={stimp} step={0.5} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) setErr(set('stimpFt', v)) }} aria-label="Green speed, Stimp" /></label>
      </div>
      {err && <p className="pl-set-error" role="alert">{err}</p>}
    </div>
  )
}

function StartLine({ plan, words, turn, offset }: { plan: Plan; words: string[]; turn?: number; offset?: number }) {
  return (
    <section className="pl-set-row" aria-label="Result" data-for="1">
      <div className="pl-set-head"><span className="pl-set-label">2. Slope and start line</span></div>
      <p className="pl-set-explain">{words.join('. ')}</p>
      <p className="pl-set-explain">{planWords(plan).join(' ')}</p>
      <p className="pl-set-meta">{turn != null ? `Turned ${Math.round(turn)}° between readings. Offset removed: ${(offset ?? 0).toFixed(2)}°. ` : ''}{plan.note}</p>
      {plan.feasible && (
        <>
          <p className="pl-set-explain">Flip the phone. Turn it until the dashed hole line points at the hole. The long arrow is then on the start line. Tap the putter face against the bottom edge.</p>
          <PhoneDiagram plan={plan} />
        </>
      )}
    </section>
  )
}

function SpotList() {
  const spots = useAlign((x) => x.spots)
  const active = useAlign((x) => x.active)
  const phase = useAlign((x) => x.phase)
  const units = useAlign((x) => x.units)
  const setX = useAlign((x) => x.setSpotX)
  const measureAgain = useAlign((x) => x.measureAgain)
  const toUnit = (m: number) => (units === 'm' ? m : Math.round((m / FT) * 10) / 10)
  return (
    <ol className="pl-spots" aria-label="Measuring points">
      {spots.map((p, i) => {
        const w = p.solution ? slopeWords(p.solution).join(', ') : null
        const current = phase === 'measuring' && i === active
        return (
          <li key={p.id} className="pl-spot" data-current={current || undefined}>
            <span className="pl-set-label">Point {i + 1}: {p.label}</span>
            <span className="pl-set-meta">{w ? `Measured. ${w}.` : current ? 'Measure this one now.' : 'Waiting.'}</span>
            {p.id !== 'ball' && (
              <label className="pl-set-meta">Distance from the ball, {units}
                <input type="number" step={units === 'm' ? 0.1 : 0.5} value={toUnit(p.xM)} aria-label={`Point ${i + 1} distance from the ball`}
                  onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= 0) setX(i, Math.round((units === 'm' ? v : v * FT) * 100) / 100) }} />
              </label>
            )}
            {p.solution && <button type="button" className="pl-set-reset" onClick={() => measureAgain(i)}>Measure point {i + 1} again</button>}
          </li>
        )
      })}
    </ol>
  )
}

function InPosition() {
  const head = useHead()
  const live = head.source !== 'none'
  const [yaw, setYaw] = useState(0)
  const [t, setT] = useState(0)
  const [r, setR] = useState(() => reference.check(0, 0, true))
  // The reference keeps the time the putter has been still, so it is called from events, not while rendering.
  const update = (y: number, time: number) => { setYaw(y); setT(time); setR(reference.check(y, time, true)) }
  const d = live ? head.delta : r.delta
  const band = live ? head.band : r.band
  return (
    <div className="pl-set-row pl-pos" data-band={band} aria-live="polite">
      <div className="pl-set-head"><span className="pl-set-label">Back in position</span><span className="pl-set-badge">{head.source === 'ble' ? 'Head sensor' : 'Simulated putter'}</span></div>
      <p className="pl-set-explain">{d == null ? (live && !head.ready ? 'Rest the putter still so the sensor can settle.' : 'Waiting for the tap.') : `Putter face is ${Math.abs(d).toFixed(1)}° ${d >= 0 ? 'left' : 'right'} of the tap. ${band === 'good' ? 'In position.' : band === 'near' ? 'Close.' : 'Hold still inside the angle.'}`}</p>
      <p className="pl-set-meta">{head.status}</p>
      <div className="pl-set-actions">
        {head.source !== 'ble' && <button type="button" className="pl-set-reset" onClick={() => void head.connect()}>Connect head sensor</button>}
        {head.source === 'ble' && <button type="button" className="pl-set-reset" onClick={() => void head.disconnect()}>Disconnect head sensor</button>}
      </div>
      {head.source !== 'ble' && (live ? (
        <div className="pl-set-actions">
          <button type="button" className="pl-set-reset" onClick={() => head.simTurn(-1.5)}>Turn 1.5° right</button>
          <button type="button" className="pl-set-reset" onClick={() => head.simTurn(1.5)}>Turn 1.5° left</button>
          <button type="button" className="pl-set-reset" onClick={() => head.simStill(1)}>Hold still for a second</button>
        </div>
      ) : (
        <>
          <label className="pl-set-meta">Simulated face angle
            <input type="range" min={-5} max={5} step={0.1} value={yaw} aria-label="Simulated putter face angle" onChange={(e) => update(Number(e.target.value), t + 0.1)} />
          </label>
          <button type="button" className="pl-set-reset" onClick={() => update(yaw, t + 1)}>Hold still for a second</button>
          <button type="button" className="pl-set-reset" onClick={() => head.simStill(1)}>Use a simulated head stream</button>
        </>
      ))}
    </div>
  )
}

const STEPS = ['Set up', 'Aim', 'Position']

/** Shows where the golfer is in the sequence. Each step is a plain label, so it reads well to a screen reader too. */
function Stepper({ step }: { step: number }) {
  return (
    <ol className="pl-steps" aria-label="Steps">
      {STEPS.map((label, i) => (
        <li key={label} data-state={i < step ? 'done' : i === step ? 'now' : 'next'} aria-current={i === step ? 'step' : undefined}>
          <span className="pl-step-dot" aria-hidden="true">{i < step ? '✓' : i + 1}</span>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  )
}

export function AlignScreen() {
  const s = useAlign((x) => x)
  // Stop listening to the phone's motion when the screen closes.
  useEffect(() => () => useAlign.getState().stop(), [])
  const [sim, setSim] = useState([{ al: 0.5, cr: 1.8 }, { al: 0.8, cr: 2.8 }, { al: 0.6, cr: 3.4 }])
  const [offset, setOffset] = useState(0.3)
  const multi = s.points === 'multi'
  const dist = useSettings((x) => x.values.distanceM ?? 2)
  const cur = sim[multi ? Math.min(s.active, 2) : 0]
  const setCur = (k: 'al' | 'cr', v: number) => setSim((a) => a.map((x, i) => (i === (multi ? Math.min(s.active, 2) : 0) ? { ...x, [k]: v } : x)))
  const doAlign = s.mode !== 'video'
  const showVideo = s.mode !== 'align' || s.after === 'record'
  const words = s.slope ? slopeWords(s.slope) : []
  const plan = s.plan
  // Set up until the slope is read, then aim and tap, then hold position.
  const step = !doAlign ? 0 : s.phase === 'measuring' ? 0 : s.phase === 'aligning' && s.tap === 'ok' ? 2 : 1

  return (
    <main className="pl-settings pl-align-wiz" data-step={step}>
      <header className="pl-set-top"><h1>Align and record</h1><a href="#/practice">Back</a></header>
      {doAlign && <Stepper step={step} />}
      <p className="pl-set-blurb" data-for="0">Choose what this session needs. Do this before you start putting.</p>
      <div role="radiogroup" aria-label="Session mode" className="pl-modes" data-for="0">
        {MODES.map((m) => (
          <label key={m.id} className="pl-set-row pl-mode" data-on={s.mode === m.id || undefined}>
            <input type="radio" name="mode" checked={s.mode === m.id} onChange={() => s.setMode(m.id)} />
            <span className="pl-set-label">{m.label}</span>
            <span className="pl-set-meta">{m.text}</span>
          </label>
        ))}
      </div>

      {doAlign && (
        <>
          <div data-for="0"><Putt /></div>
          <section className="pl-set-row" aria-label="Slope reading" data-for="0">
            <div className="pl-set-head"><span className="pl-set-label">1. Read the slope</span></div>
            <div role="group" aria-label="Calibration points" className="pl-set-control">
              {([['one', '1 point'], ['multi', 'Multi point']] as [Points, string][]).map(([id, label]) => (
                <button key={id} type="button" className="pl-after" aria-pressed={s.points === id} onClick={() => s.setPoints(id)}>{label}</button>
              ))}
            </div>
            <p className="pl-set-meta">{multi ? 'Advanced. Read the slope at the ball and 2 m from the hole, with an optional third point. The putter lines appear when you are back at the ball.' : 'Default. One reading at the ball.'}</p>
            {multi && dist < 3.5 && <p className="pl-set-meta" role="note">This putt is short, so the points sit close together. Multi point suits putts longer than about 3.5 m.</p>}
            {multi && <SpotList />}
            <p className="pl-set-explain">{multi ? 'At each point, lay' : 'Lay'} the phone face down on the green with the camera end towards the hole. Keep it still until it beeps. Turn it about half a turn on the spot and keep it still until it beeps again.</p>
            <p className="pl-align-status" role="status">{s.message}</p>
            <div className="pl-set-control">
              <button type="button" className="pl-set-reset" onClick={() => void s.start()} disabled={!motionAvailable() || s.listening}>Start with phone sensors</button>
              <button type="button" className="pl-set-reset" onClick={() => s.reset()}>Start again</button>
            </div>
            {!motionAvailable() && <p className="pl-set-meta">This browser has no motion sensors. Use the simulation below.</p>}
            {s.error && <p className="pl-set-error" role="alert">{s.error}</p>}
            <details className="pl-sim">
              <summary>Simulate a phone</summary>
              <label>Uphill along the line, %{multi ? ` (point ${Math.min(s.active, 2) + 1})` : ''} <input type="number" step={0.1} value={cur.al} onChange={(e) => setCur('al', Number(e.target.value))} /></label>
              <label>Ground rises to the right, % <input type="number" step={0.1} value={cur.cr} onChange={(e) => setCur('cr', Number(e.target.value))} /></label>
              <label>Sensor and bump offset, ° <input type="number" step={0.1} value={offset} onChange={(e) => setOffset(Number(e.target.value))} /></label>
              <button type="button" className="pl-set-reset" onClick={() => s.runSim({ alongPct: cur.al, crossPct: cur.cr, offsetDeg: [offset, -offset * 0.7] })}>Run simulation</button>
              <button type="button" className="pl-set-reset" onClick={() => s.runSim({ alongPct: cur.al, crossPct: cur.cr, rockDeg: 1 })}>Simulate a rocking phone</button>
            </details>
          </section>

          {!multi && s.phase === 'aligning' && s.slope && plan && <StartLine plan={plan} words={[...words, `Total ${s.slope.totalPct.toFixed(1)}%`]} turn={s.turnDeg} offset={s.slope.offsetDeg} />}
          {multi && s.phase === 'plan' && plan && (
            <section className="pl-set-row" aria-label="Plan along the putt" data-for="1">
              <div className="pl-set-head"><span className="pl-set-label">2. Slope along the putt</span></div>
              <ul className="pl-plain">
                {s.spots.map((p, i) => <li key={p.id}>Point {i + 1}, {p.xM.toFixed(1)} m out: {p.solution ? slopeWords(p.solution).join(', ') : ''}.</li>)}
              </ul>
              <p className="pl-set-explain">{planWords(plan).join(' ')}</p>
              {s.ballOnlyPlan?.feasible && plan.feasible && <p className="pl-set-meta">One reading at the ball alone would aim {Math.abs(s.ballOnlyPlan.aimRightDeg).toFixed(1)}° {s.ballOnlyPlan.aimRightDeg >= 0 ? 'right' : 'left'} and play like {s.ballOnlyPlan.playsLikeM.toFixed(1)} m.</p>}
              {wantsThird(s.spots) && <p className="pl-set-explain">The slope changes by more than {tv('multiSuggestPct')}% between the two points. A third reading near the middle, or where it looks steepest, would help.</p>}
              <div className="pl-set-control">
                {s.spots.length === 2 && <button type="button" className="pl-set-reset" onClick={() => s.addMid()}>Add a third point</button>}
                {s.spots.length === 3 && <button type="button" className="pl-set-reset" onClick={() => s.removeMid()}>Remove the third point</button>}
                <button type="button" className="pl-after" onClick={() => s.backAtBall()}>I am back at the ball</button>
              </div>
              <p className="pl-set-meta">The start line and hole line show when you are back at the ball.</p>
            </section>
          )}
          {multi && s.phase === 'aligning' && plan && <StartLine plan={plan} words={s.spots.map((p, i) => `Point ${i + 1}: ${p.solution ? slopeWords(p.solution).join(', ') : ''}`)} />}
          {s.stage === 'failed' && <div className="pl-banner" role="alert">{s.message}</div>}

          {s.phase === 'aligning' && (
            <section className="pl-set-row" aria-label="Tap" data-for="1 2">
              <div className="pl-set-head"><span className="pl-set-label">3. Tap the putter to the bottom edge</span></div>
              <p className="pl-align-status" role="status">
                {s.tap === 'waiting' ? 'Waiting for the tap. Keep the phone still.' : s.tap === 'ok' ? 'Tap recorded. The putter face is now the square reference.' : 'The tap moved the phone. Reposition it and tap again.'}
              </p>
              {s.tap === 'waiting' && <button type="button" className="pl-set-reset" onClick={() => s.simulateTap(false)}>Simulate a tap</button>}
              {s.tap === 'waiting' && <button type="button" className="pl-set-reset" onClick={() => s.simulateTap(true)}>Simulate a tap that moves the phone</button>}
              {s.tap === 'moved' && <button type="button" className="pl-set-reset" onClick={() => useAlign.setState({ tap: 'waiting' })}>Try the tap again</button>}
              <div className="pl-set-control" role="group" aria-label="After the tap">
                <button type="button" className="pl-after" aria-pressed={s.after === 'away'} onClick={() => s.setAfter('away')}>Put away</button>
                <button type="button" className="pl-after" aria-pressed={s.after === 'record'} onClick={() => s.setAfter('record')}>Record</button>
              </div>
              <p className="pl-set-meta">Put away is the default. After a move to a tripod, the putter angle is tracked by the sensors alone and drifts slowly.</p>
            </section>
          )}
          {s.phase === 'aligning' && s.tap === 'ok' && <InPosition />}
        </>
      )}

      {showVideo && <div data-for={s.mode === 'video' ? '0 1 2' : '2'}><VideoCapture /></div>}
      <p className="pl-set-meta" data-for="0">Tilt readings and the break plan use the phone’s sensors, which have only been tested here on simulated data. The sound check: <button type="button" className="pl-set-reset" onClick={() => { beep(1); buzz(60) }}>Test beep</button></p>
    </main>
  )
}

import { useEffect, useState } from 'react'
import { INTERVAL_MAX, INTERVAL_MIN, usePractice, type Drill } from '../state/practiceStore'
import { ARC_STEPS, fitArc, MIN_ARC_SWINGS, nearestTemplate } from '../lib/arc'
import { LabGrid } from './LabGrid'
import { StrokeTabs } from './StrokeTabs'
import { labTiles } from '../lib/lab'
import { isLeftHanded } from '../lib/handedness'
import { rungCount, rungDistanceM, toleranceM } from '../lib/ladder'
import { fitRatio, MIN_PUTTS } from '../lib/rollCalib'
import { defaultOf } from '../settings/tuning'
import { useHead } from '../state/headStore'
import { rollDistanceM } from '../lib/puttPlan'
import { useSettings } from '../settings/store'
import { tv } from '../settings/tuning'
import type { Fault } from '../lib/practiceRules'
import { commonestFault, inRangePct, type SessionRecord } from '../lib/practiceHistory'
import type { SwingMetrics } from '../lib/swing'
import type { SwingSimOptions } from '../lib/swingSim'
import type { TickSound } from '../lib/cue'
import './settings.css'
import './align.css'
import './practice.css'

const SOUNDS: { id: TickSound; label: string }[] = [
  { id: 'wood', label: 'Wood block' },
  { id: 'tick', label: 'Click' },
  { id: 'soft', label: 'Soft tone' },
]

/** A stroke that rolls about 2 m on a 10 Stimp green. */
const GOOD: SwingSimOptions = { backCm: 21, followCm: 20 }
const SIMS: { label: string; o: SwingSimOptions }[] = [
  { label: 'Good swing', o: {} },
  { label: 'Arc 12°', o: { arcDeg: 12 } },
  { label: 'Arc 21°', o: { arcDeg: 21 } },
  { label: 'Face flick', o: { arcDeg: 12, wobbleDeg: 3 } },
  { label: 'Face turned left', o: { twistDeg: 2 } },
  { label: 'Face turned right', o: { twistDeg: -2 } },
  { label: 'Stroke too big', o: { backCm: 30, followCm: 29 } },
  { label: 'Stroke too small', o: { backCm: 12, followCm: 11 } },
  { label: 'Rushed forward swing', o: { fwdS: 0.26 } },
  { label: 'Quick backswing', o: { backS: 0.45, fwdS: 0.23 } },
  { label: 'Short follow-through', o: { followCm: 6 } },
  { label: 'Head bobs', o: { bounceCm: 5 } },
]

const NAMES: Record<string, string> = { wobble: 'uneven face turn', arc: 'arc', face: 'face', tempo: 'tempo', time: 'backswing time', speed: 'speed', backSpeed: 'backswing speed', back: 'backswing length', follow: 'follow-through', height: 'head height' }
const f1 = (x: number) => x.toFixed(1)
const f2 = (x: number) => x.toFixed(2)
const bad = (faults: Fault[], ...m: Fault['metric'][]) => faults.some((f) => m.includes(f.metric))

function Tile({ label, value, sub, state }: { label: string; value: string; sub?: string; state: 'ok' | 'out' | 'learning' }) {
  return (
    <div className="pl-tile" data-state={state}>
      <span className="pl-tile-label">{label}</span>
      <span className="pl-tile-value">{value}</span>
      <span className="pl-tile-state"><span aria-hidden="true">{state === 'ok' ? '✓ ' : state === 'out' ? '✕ ' : '… '}</span>{state === 'ok' ? 'In range' : state === 'out' ? 'Out' : 'Learning'}{sub ? ` · ${sub}` : ''}</span>
    </div>
  )
}

function when(id: number): string {
  return new Date(id).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** In-range share per session, oldest on the left. */
function Trend({ list }: { list: SessionRecord[] }) {
  const pts = [...list].reverse().slice(-20)
  if (pts.length < 2) return null
  const W = 280, H = 60
  const xy = pts.map((r, i) => `${(i / (pts.length - 1)) * W},${H - (inRangePct(r) / 100) * H}`).join(' ')
  return (
    <svg className="pl-trend" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`In-range share over the last ${pts.length} sessions, from ${Math.round(inRangePct(pts[0]))}% to ${Math.round(inRangePct(pts[pts.length - 1]))}%`}>
      <line x1="0" y1={H} x2={W} y2={H} stroke="currentColor" strokeOpacity="0.3" />
      <polyline points={xy} fill="none" stroke="var(--pl-accent)" strokeWidth="2" />
    </svg>
  )
}

export function History() {
  const history = usePractice((s) => s.history)
  const clear = usePractice((s) => s.clearHistory)
  if (!history.length) return null
  return (
    <section className="pl-set-row" aria-label="Past sessions">
      <div className="pl-set-head"><span className="pl-set-label">Past sessions</span><span className="pl-set-badge">{history.length}</span></div>
      <Trend list={history} />
      <ul className="pl-history">
        {history.slice(0, 8).map((r) => {
          const c = commonestFault(r)
          return (
            <li key={r.id}>
              <strong>{when(r.id)}</strong> · {r.swings} swings, {Math.round(inRangePct(r))}% in range
              <br /><span className="pl-set-meta">{r.ballSwings && r.noBallSwings ? 'Ball and no ball' : r.ballSwings ? 'Ball in position' : 'No ball'} · {r.distanceM} m · {f2(r.meanImpactMs)} m/s · {f1(r.meanTempo)} : 1 · twist {f1(r.meanTwistDeg)}°{r.meanArcDeg > 0 ? ` · arc ${f1(r.meanArcDeg)}°` : ''}{c ? ` · most often out: ${NAMES[c[0]] ?? c[0]} (${c[1]})` : ''}</span>
            </li>
          )
        })}
      </ul>
      <div className="pl-set-actions"><button type="button" className="pl-set-reset" onClick={clear}>Clear history</button></div>
    </section>
  )
}

function Result() {
  const last = usePractice((s) => s.last)
  const target = usePractice((s) => s.target)
  const shape = usePractice((s) => s.shape)
  const useDist = useSettings((x) => x.values.distanceCheck ?? 1) >= 0.5
  if (!last) return null
  const { m, faults, ball, full } = last
  const st = (learning: boolean, out: boolean): 'ok' | 'out' | 'learning' => (out ? 'out' : learning ? 'learning' : 'ok')
  const learnSpeed = target.impactMs == null
  const roll = rollDistanceM(m.impactMs)
  const learnBack = target.backCm == null
  const lab = labTiles(m, { faults, distanceM: tv('distanceM'), rollM: roll, shape, wobbleTolDeg: tv('faceWobbleDeg'), leftHanded: isLeftHanded() })
  const tiles = useDist ? lab : [{ id: 'speed', title: 'Speed', value: `${f2(m.impactMs)} m/s`, status: st(learnSpeed, bad(faults, 'speed')) === 'out' ? 'out' as const : 'none' as const, glyph: { kind: 'roll' as const, rollM: roll, aimM: tv('distanceM') } }, ...lab.filter((t) => t.id !== 'roll')]
  return (
    <section className="pl-result" aria-label="Last swing">
      <h2>Swing {last.n}</h2>
      {!ball && faults.length > 0 && (
        <div className="pl-fault-box" role="alert">
          <strong>{faults.length === 1 ? 'Out of range' : `${faults.length} out of range`}</strong>
          <ul>
            {faults.map((f) => (
              <li key={f.metric}><span className="pl-fault-label">{f.label}</span> {f.value}<br /><span className="pl-fault-range">Aim for {f.range}</span></li>
            ))}
          </ul>
        </div>
      )}
      {!ball && faults.length === 0 && <p className="pl-allgood" role="status">All in range.</p>}
      <LabGrid tiles={tiles} />
      {full && (m as SwingMetrics).trace?.length > 8 && <StrokeTabs m={m as SwingMetrics} distanceM={tv('distanceM')} />}
      {!ball && full && (
        <div className="pl-tiles">
          <Tile label="Backswing" value={`${f1(m.backCm)} cm`} sub={`${f2(m.backPeakMs)} m/s peak`} state={st(learnBack, bad(faults, 'back', 'backSpeed'))} />
          <Tile label="Follow-through" value={`${f1((m as SwingMetrics).followCm)} cm`} state={st(false, bad(faults, 'follow'))} />
          <Tile label="Head height change" value={`${f1((m as SwingMetrics).vertCm)} cm`} state={st(false, bad(faults, 'height'))} />
        </div>
      )}
    </section>
  )
}

const LADDER_WORDS: Record<string, string> = {
  climb: 'Cleared. Up a rung.',
  done: 'Ladder complete.',
  long: 'Long. Stay on this rung.',
  short: 'Short. Stay on this rung.',
  'drop-long': 'Long again. Back down a rung.',
  'drop-short': 'Short again. Back down a rung.',
}

function Ladder() {
  const st = usePractice((x) => x.ladder)
  const last = usePractice((x) => x.ladderLast)
  const speak = usePractice((x) => x.speak)
  const setSpeak = usePractice((x) => x.setSpeak)
  const restart = usePractice((x) => x.restartLadder)
  // Read from the settings store so the rungs follow changes.
  useSettings((x) => x.version)
  const n = rungCount()
  const target = rungDistanceM(st.rung)
  const def = tv('impactRatio') === defaultOf('impactRatio')
  return (
    <section className="pl-set-row pl-ladder" aria-label="Ladder">
      <div className="pl-set-head"><span className="pl-set-label">Ladder drill</span><span className="pl-set-badge">{st.log.length} swings</span></div>
      <p className="pl-target" aria-live="polite"><span className="pl-target-big">{st.done ? 'Ladder complete' : `Roll ${f1(target)} m`}</span><span className="pl-target-sub">{st.done ? `in ${st.log.length} swings` : `Rung ${st.rung + 1} of ${n} · within ${f2(toleranceM(target))} m`}</span></p>
      <ol className="pl-rungs" aria-label="Rungs">
        {Array.from({ length: n }, (_, i) => n - 1 - i).map((i) => (
          <li key={i} data-state={st.done || i < st.rung ? 'cleared' : i === st.rung ? 'current' : 'todo'}>
            <span>{f1(rungDistanceM(i))} m</span>
            <span>{st.done || i < st.rung ? 'cleared' : i === st.rung ? 'now' : ''}</span>
          </li>
        ))}
      </ol>
      {last && (
        <p className="pl-ladder-last" data-ok={last.attempt.ok || undefined} role="status">
          Rolled {f1(last.attempt.rollM)} m for {f1(last.attempt.targetM)} m ({last.attempt.errM >= 0 ? '+' : ''}{f1(last.attempt.errM)}). {LADDER_WORDS[last.event]}
        </p>
      )}
      <label className="pl-check"><input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} /> Say the target aloud</label>
      <div className="pl-set-actions"><button type="button" className="pl-set-reset" onClick={restart}>Restart ladder</button></div>
      <p className="pl-set-explain">Swing so the ball would roll the rung distance. Each swing is judged on estimated roll only. A dull thud is long, a high ping is short, rising notes clear a rung.{def ? ' The roll estimate uses a typical ratio. Calibrate it below for your putter.' : ''}</p>
    </section>
  )
}

function Calibrate() {
  const s = usePractice((x) => x)
  const [err, setErr] = useState<string | null>(null)
  useSettings((x) => x.version)
  const rows = s.calib
  const fit = fitRatio(rows.filter((r) => r.rollM != null).map((r) => ({ headMs: r.headMs, rollM: r.rollM as number })))
  const cur = tv('impactRatio')
  return (
    <details className="pl-set-row" aria-label="Calibrate roll">
      <summary className="pl-set-label">Calibrate roll distance</summary>
      <p className="pl-set-explain">Fits the ball-to-head ratio ({f2(cur)} now, {f2(defaultOf('impactRatio'))} typical) to your putter. Use a flat green at the Stimp in Settings. Hit at least {MIN_PUTTS} real putts of different lengths, five is better. After each, measure from the ball’s start to where it stopped, and enter it.</p>
      {!s.calibrating ? (
        <button type="button" className="pl-set-reset" disabled={!s.running} onClick={() => { setErr(null); s.startCalibration() }}>{s.running ? 'Start calibrating' : 'Press Start first'}</button>
      ) : (
        <>
          <p className="pl-set-meta" role="status">Calibrating. Alerts and scoring are paused. Swing at a real ball.</p>
          {rows.length === 0 && <p className="pl-set-meta">No putts yet.</p>}
          <ul className="pl-calib">
            {rows.map((r, i) => (
              <li key={r.id}>
                <span>Putt {i + 1} · {f2(r.headMs)} m/s</span>
                <label>Rolled (m)
                  <input type="number" inputMode="decimal" min={0} max={30} step={0.1} value={r.rollM ?? ''} aria-label={`Roll distance for putt ${i + 1}`}
                    onChange={(e) => s.setCalibRoll(r.id, e.target.value === '' ? null : Number(e.target.value))} />
                </label>
                <button type="button" className="pl-set-reset" aria-label={`Remove putt ${i + 1}`} onClick={() => s.removeCalib(r.id)}>Remove</button>
              </li>
            ))}
          </ul>
          {fit
            ? <p className="pl-set-explain" role="status">Fitted ratio {f2(fit.ratio)} from {fit.n} putts. Typical error {f2(fit.rmsM)} m, worst {f2(fit.maxErrM)} m.{fit.rmsM > 0.3 ? ' The putts are inconsistent. Check the measuring and the green.' : ''}</p>
            : <p className="pl-set-explain">Enter the roll distance for {MIN_PUTTS} putts to see the fit.</p>}
          {err && <p className="pl-set-explain" role="alert">{err}</p>}
          <div className="pl-set-actions">
            <button type="button" className="pl-set-reset" disabled={!fit} onClick={() => setErr(s.applyCalibration())}>Apply ratio</button>
            <button type="button" className="pl-set-reset" onClick={s.stopCalibration}>Cancel</button>
          </div>
        </>
      )}
    </details>
  )
}

function SimRoll() {
  const simRoll = usePractice((x) => x.simRoll)
  const [m, setM] = useState(2)
  return (
    <div className="pl-set-actions">
      <label className="pl-set-meta">Swing to roll (m) <input type="number" min={0.3} max={10} step={0.1} value={m} aria-label="Simulated roll distance" onChange={(e) => setM(Number(e.target.value))} /></label>
      <button type="button" className="pl-set-reset" onClick={() => simRoll(m)}>Swing</button>
    </div>
  )
}

/** Glyphs carry the meaning with the words, so state never depends on colour alone. */
const GLYPH: Record<string, string> = { wobble: '≈', arc: '⌒', face: '◀▶', tempo: '≋', time: '≋', speed: '▲▼', long: '▲', short: '▼', back: '↕', backSpeed: '▲▼', follow: '↕', height: '↕' }

/** Tells the golfer at once when the sensor is lost or its data rate is too low to trust. */
function SensorBanner() {
  const status = useHead((x) => x.status)
  const lowRate = useHead((x) => x.lowRate)
  const rateHz = useHead((x) => x.rateHz)
  const lost = status.startsWith('Sensor lost')
  if (!lost && !lowRate) return null
  return (
    <div className="pl-banner" role="alert">
      {lost ? status : `The sensor is sending only ${rateHz} readings a second. Scores may be wrong. Move the phone closer.`}
    </div>
  )
}

function SensorChip() {
  const source = useHead((x) => x.source)
  const running = usePractice((x) => x.running)
  const text = source === 'ble' ? 'Putter sensor connected' : source === 'sim' ? 'Simulated swings' : running ? 'No sensor' : 'Sensor not connected'
  const state = source === 'ble' ? 'ok' : source === 'sim' ? 'warn' : 'none'
  return <span className="pl-chip" data-state={state}><span aria-hidden="true">{state === 'ok' ? '✓' : state === 'warn' ? '▲' : '○'}</span> {text}</span>
}

/** What the golfer reads from a metre or two away. One word and one glyph, large. */
function Hero() {
  const s = usePractice((x) => x)
  const swinging = s.phase === 'swinging'
  const showResult = s.running && s.drill === 'free' && s.last && !swinging
  if (showResult && s.last) {
    const f = s.last.faults
    const first = f[0]
    return (
      <div className="pl-hero" data-state={f.length ? 'miss' : 'good'} role="status" aria-live="polite">
        <span className="pl-hero-glyph" aria-hidden="true">{first ? GLYPH[first.metric] ?? '!' : '✓'}</span>
        <span className="pl-hero-word">{first ? first.label : 'In range'}</span>
        {f.length > 1 && <span className="pl-hero-more">+ {f.length - 1} more</span>}
        <span className="pl-hero-sub">Swing {s.last.n} · {s.phase === 'ready' ? 'Ready for the next' : 'Hold still for the next'}</span>
      </div>
    )
  }
  const word = !s.running ? 'Ready to start' : s.phase === 'ready' ? 'Ready' : s.phase === 'swinging' ? 'Swinging' : 'Hold still'
  const sub = !s.running ? s.message : s.phase === 'ready' ? 'Swing when you like.' : s.phase === 'swinging' ? '' : s.message
  return (
    <div className="pl-hero" data-state={!s.running ? 'idle' : s.phase} role="status" aria-live="polite">
      <span className="pl-hero-word">{word}</span>
      {sub && <span className="pl-hero-sub">{sub}</span>}
    </div>
  )
}

/** Dims the screen and ignores touches, so a glove or a bag cannot change anything. The result stays readable. */
function LockOverlay({ onUnlock }: { onUnlock: () => void }) {
  const [held, setHeld] = useState(false)
  const [timer, setTimer] = useState<ReturnType<typeof setTimeout> | null>(null)
  const down = () => { setHeld(true); setTimer(setTimeout(onUnlock, 1000)) }
  const up = () => { setHeld(false); if (timer) clearTimeout(timer); setTimer(null) }
  return (
    <div className="pl-lock" role="dialog" aria-modal="true" aria-label="Screen locked">
      <Hero />
      <button type="button" className="pl-unlock" data-held={held || undefined} onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onUnlock() }}>
        Hold to unlock
      </button>
    </div>
  )
}

const ALERTS: { id: 'face' | 'tempo' | 'speed' | 'long' | 'short' | 'path'; label: string }[] = [
  { id: 'face', label: 'Face' }, { id: 'tempo', label: 'Tempo' }, { id: 'long', label: 'Long' },
  { id: 'short', label: 'Short' }, { id: 'speed', label: 'Speed' }, { id: 'path', label: 'Arc and path' },
]

function ArcCard() {
  const shape = usePractice((s) => s.shape)
  const measuring = usePractice((s) => s.measuringArc)
  const arcs = usePractice((s) => s.arcSwings)
  const running = usePractice((s) => s.running)
  const start = usePractice((s) => s.startArcMeasure)
  const stop = usePractice((s) => s.stopArcMeasure)
  const save = usePractice((s) => s.saveMeasuredArc)
  const setArc = usePractice((s) => s.setArc)
  const [err, setErr] = useState<string | null>(null)
  const preview = fitArc(arcs)
  return (
    <details className="pl-set-row pl-row" aria-label="My arc">
      <summary><span className="pl-set-label">My arc</span><span className="pl-set-badge">{shape ? `${f1(shape.arcDeg)}° · template ${nearestTemplate(shape.arcDeg)}°` : 'Not set'}</span></summary>
      <p className="pl-set-explain">The arc is how far the putter face turns by the top of the backswing. 0° is straight back and straight through. Pick your template, or measure it.</p>
      <div className="pl-arcs" role="group" aria-label="Arc templates">
        {ARC_STEPS.map((a) => (
          <button key={a} type="button" className="pl-set-reset" aria-pressed={shape ? nearestTemplate(shape.arcDeg) === a : false} onClick={() => { setArc(a); setErr(null) }}>{a}°</button>
        ))}
      </div>
      {!measuring && (
        <div className="pl-set-actions">
          <button type="button" className="pl-set-reset" disabled={!running} onClick={() => { start(); setErr(null) }}>Measure my arc</button>
          {shape && <button type="button" className="pl-set-reset" onClick={() => setArc(null)}>Clear</button>}
        </div>
      )}
      {!running && !measuring && <p className="pl-set-meta">Press Start, then take {MIN_ARC_SWINGS} practice swings with no ball.</p>}
      {(measuring || arcs.length > 0) && (
        <>
          <p className="pl-set-explain" role="status">
            {arcs.length === 0 ? 'Swing as you normally do. No ball.' : `Swings: ${arcs.map((a) => `${f1(a)}°`).join(', ')}`}
            {preview ? ` Your arc looks like ${f1(preview.arcDeg)}° (template ${nearestTemplate(preview.arcDeg)}°), varying by about ${f1(preview.spreadDeg ?? 0)}°.` : ''}
          </p>
          <div className="pl-set-actions">
            <button type="button" className="pl-set-reset" disabled={arcs.length < MIN_ARC_SWINGS} onClick={() => setErr(save())}>Save as my arc</button>
            <button type="button" className="pl-set-reset" onClick={() => { stop(); setErr(null) }}>Cancel</button>
          </div>
        </>
      )}
      {err && <p className="pl-set-error" role="alert">{err}</p>}
      {shape && <p className="pl-set-meta">Each swing is compared with {f1(shape.arcDeg)}°. The path sound plays when it differs by more than {f1(tv('arcTolDeg'))}°.{shape.n > 0 ? ` Measured from ${shape.n} swings.` : ' Set by hand.'}</p>}
    </details>
  )
}

export function PracticeScreen() {
  // Leaving the screen stops the session, the metronome and the screen lock.
  useEffect(() => () => usePractice.getState().stop(), [])
  const s = usePractice((x) => x)
  const [locked, setLocked] = useState(false)
  const useDist = useSettings((x) => x.values.distanceCheck ?? 1) >= 0.5
  const bpm = Math.round(60000 / s.intervalMs)
  const source = useHead((x) => x.source)
  const first = s.history.length === 0 && !s.running && s.swings === 0
  return (
    <main className="pl-settings pl-practice">
      <header className="pl-set-top"><h1>Practice</h1><SensorChip /></header>

      <SensorBanner />

      {s.measuringArc && <div className="pl-banner" role="status">Measuring your arc: {s.arcSwings.length} of {MIN_ARC_SWINGS} swings. Alerts are off.</div>}

      {locked && <LockOverlay onUnlock={() => setLocked(false)} />}

      {first && (
        <ol className="pl-first" aria-label="How it works">
          <li>Put the phone down where you can hear it.</li>
          <li>Press Start. Rest the putter still.</li>
          <li>Swing. Sounds tell you what was out.</li>
        </ol>
      )}

      <div role="radiogroup" aria-label="Drill" className="pl-seg">
        {(['free', 'ladder'] as Drill[]).map((d) => (
          <label key={d} data-on={s.drill === d || undefined}><input type="radio" name="drill" checked={s.drill === d} onChange={() => s.setDrill(d)} /> {d === 'free' ? 'Free practice' : 'Ladder drill'}</label>
        ))}
      </div>

      {s.drill === 'ladder' && (<><Hero /><Ladder /></>)}

      {s.drill === 'free' && <>
        <div role="radiogroup" aria-label="Ball" className="pl-seg">
          <label data-on={s.ballPresent || undefined}><input type="radio" name="ball" checked={s.ballPresent} onChange={() => s.setBall(true)} /> Ball in position</label>
          <label data-on={!s.ballPresent || undefined}><input type="radio" name="ball" checked={!s.ballPresent} onChange={() => s.setBall(false)} /> No ball</label>
        </div>
        <p className="pl-set-meta">{s.ballPresent
          ? 'Swing beside the ball. Pace, tempo and face are checked. A sound plays at impact for each one that is out.'
          : 'Everything is checked. A sound plays and a box names what is out.'}</p>
        <Hero />
        <Result />
      </>}

      <details className="pl-set-row pl-row" aria-label="Metronome settings">
        <summary><span className="pl-set-label">Metronome</span><span className="pl-set-badge">{s.metronomeOn ? `${s.intervalMs} ms · ${bpm} per min` : 'Off'}</span></summary>
        <label className="pl-check"><input type="checkbox" checked={s.metronomeOn} onChange={(e) => s.setMetronome(e.target.checked)} /> Metronome on</label>
        <label className="pl-set-meta">Interval
          <input type="range" min={INTERVAL_MIN} max={INTERVAL_MAX} step={10} value={s.intervalMs} aria-label="Metronome interval in milliseconds" onChange={(e) => s.setIntervalMs(Number(e.target.value))} />
        </label>
        <div className="pl-set-actions">
          <button type="button" className="pl-set-reset" aria-label="Shorter interval" onClick={() => s.setIntervalMs(s.intervalMs - 50)}>− 50</button>
          <button type="button" className="pl-set-reset" aria-label="Longer interval" onClick={() => s.setIntervalMs(s.intervalMs + 50)}>+ 50</button>
          <button type="button" className="pl-set-reset" disabled={!s.last} onClick={s.useLastBackswing}>Use my last backswing time</button>
        </div>
        <label className="pl-set-meta">Sound
          <select value={s.sound} onChange={(e) => s.setSound(e.target.value as TickSound)} aria-label="Metronome sound">
            {SOUNDS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </label>
        <p className="pl-set-explain">The interval is the backswing time. Start back on a tick and reach the top on the next one. Longer backswings need longer intervals.</p>
      </details>

      <ArcCard />

      <details className="pl-set-row pl-row" aria-label="Sound and speech">
        <summary><span className="pl-set-label">Sound and speech</span><span className="pl-set-badge">{Math.round(s.volume * 100)}%</span></summary>
        <label className="pl-set-meta">Volume
          <input type="range" min={0} max={1} step={0.05} value={s.volume} aria-label="Alert volume" onChange={(e) => s.setVolume(Number(e.target.value))} />
        </label>
        <label className="pl-check"><input type="checkbox" checked={s.speak} onChange={(e) => s.setSpeak(e.target.checked)} /> Say ladder targets aloud</label>
        <p className="pl-set-meta">Hear each alert:</p>
        <div className="pl-sim-grid">
          {ALERTS.map((a) => <button key={a.id} type="button" className="pl-set-reset" onClick={() => s.testAlert(a.id)}>{a.label}</button>)}
        </div>
      </details>

      {s.drill === 'free' && <details className="pl-set-row pl-row" aria-label="Session">
        <summary><span className="pl-set-label">This session</span><span className="pl-set-badge">{s.swings} swings · {s.inRange} in range</span></summary>
        <p className="pl-set-explain">
          {useDist
            ? (s.target.backCm == null ? `Learning your backswing length: ${s.learned} of 3 swings. No length alert until then.` : `Your backswing length target: ${f1(s.target.backCm)} cm.`)
            : s.target.impactMs == null
            ? `Learning your target: ${s.learned} of 3 swings. No speed or length alert until then.`
            : `Your target: ${f2(s.target.impactMs)} m/s at impact${s.target.backCm != null ? `, ${f1(s.target.backCm)} cm back` : ''}.`}
        </p>
        {Object.keys(s.faultCounts).length > 0 && (
          <p className="pl-set-meta">Out of range: {Object.entries(s.faultCounts).map(([k, n]) => `${NAMES[k] ?? k} ${n}`).join(', ')}</p>
        )}
        <div className="pl-set-actions">
          <button type="button" className="pl-set-reset" onClick={s.resetTarget}>Reset target</button>
          <button type="button" className="pl-set-reset" onClick={s.clearSession}>Clear session</button>
        </div>
      </details>}

      <Calibrate />

      {(source === 'sim' || !s.running) && (
        <details className="pl-set-row pl-row">
          <summary><span className="pl-set-label">Simulated swings</span></summary>
          <p className="pl-set-explain">For trying the screen without the sensor. Press Start first. The first swing includes a short wait at address.</p>
          <SimRoll />
          <div className="pl-sim-grid">
            {SIMS.map((x) => <button key={x.label} type="button" className="pl-set-reset" disabled={!s.running} onClick={() => s.simSwing({ ...GOOD, ...x.o })}>{x.label}</button>)}
          </div>
        </details>
      )}
      <p className="pl-set-meta">Speed, length and height come from integrating the head sensor. They are good to a centimetre or two at best and have only been tested on simulated data. Face twist is the angle against where the putter sat at address.</p>

      <div className="pl-actionbar">
        <button type="button" className="pl-big" data-running={s.running || undefined} onClick={() => (s.running ? s.stop() : void s.start())}>
          {s.running ? 'Stop' : 'Start'}
        </button>
        {s.running && <button type="button" className="pl-lockbtn" onClick={() => setLocked(true)}>Lock</button>}
      </div>
    </main>
  )
}

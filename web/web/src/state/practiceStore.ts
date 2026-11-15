import { create } from 'zustand'
import { log } from '../lib/log'
import { arcOf, fitArc, MIN_ARC_SWINGS, normaliseShape, type SwingShape } from '../lib/arc'
import { SwingTracker, type ImpactMetrics, type SwingEvent, type SwingMetrics } from '../lib/swing'
import { Baseline, judgeImpact, judgeStroke, type Fault } from '../lib/practiceRules'
import { Metronome } from '../lib/metronome'
import { audioNow, buzz, playAlert, playClimb, say, scheduleTick, setVolume, unlockAudio, type TickSound } from '../lib/cue'
import type { AlertSound } from '../lib/practiceRules'
import { ladderStep, newLadder, rungCount, rungDistanceM, type Attempt, type LadderEvent, type LadderState } from '../lib/ladder'
import { fitRatio } from '../lib/rollCalib'
import { headSpeedForRollM, rollDistanceM } from '../lib/puttPlan'
import { useSettings } from '../settings/store'
import { simulateSwing, type SwingSimOptions } from '../lib/swingSim'
import { nativeBleAvailable, webBluetoothAvailable } from '../ble/links'
import { useHead } from './headStore'
import { tv } from '../settings/tuning'
import { HISTORY_KEY, loadHistory, saveHistory, SessionStats, upsert, type SessionRecord } from '../lib/practiceHistory'

export type Drill = 'free' | 'ladder'
export interface CalibRowState { id: number; headMs: number; rollM: number | null }
export type PracticePhase = 'off' | 'connecting' | 'settling' | 'ready' | 'swinging'

export interface LastSwing {
  n: number
  m: ImpactMetrics | SwingMetrics
  /** True once the follow-through has been measured too. */
  full: boolean
  faults: Fault[]
  ball: boolean
  /** True while speed and length targets are still being learned. */
  learning: boolean
}

interface PracticeState {
  running: boolean
  phase: PracticePhase
  ballPresent: boolean
  shape: SwingShape | null
  measuringArc: boolean
  /** Arc angle of each measured swing, degrees. */
  arcSwings: number[]
  metronomeOn: boolean
  intervalMs: number
  sound: TickSound
  message: string
  last: LastSwing | null
  swings: number
  inRange: number
  faultCounts: Record<string, number>
  history: SessionRecord[]
  drill: Drill
  ladder: LadderState
  ladderLast: { attempt: Attempt; event: LadderEvent } | null
  speak: boolean
  volume: number
  calibrating: boolean
  calib: CalibRowState[]
  learned: number
  target: { impactMs: number | null; backCm: number | null }
  start(): Promise<void>
  stop(): void
  setBall(b: boolean): void
  setMetronome(on: boolean): void
  setSound(s: TickSound): void
  setIntervalMs(ms: number): void
  useLastBackswing(): void
  resetTarget(): void
  clearSession(): void
  clearHistory(): void
  setDrill(d: Drill): void
  restartLadder(): void
  setSpeak(on: boolean): void
  setVolume(v: number): void
  testAlert(k: AlertSound): void
  /** Practice swings that measure the arc. Alerts are off while it runs. */
  startArcMeasure(): void
  stopArcMeasure(): void
  /** Saves the median of the measured swings. Returns a message if there are too few. */
  saveMeasuredArc(): string | null
  /** Sets the arc by hand, or clears it with null. */
  setArc(arcDeg: number | null): void
  startCalibration(): void
  stopCalibration(): void
  setCalibRoll(id: number, m: number | null): void
  removeCalib(id: number): void
  /** Fits the ratio and saves it to settings. Returns an error message, or null on success. */
  applyCalibration(): string | null
  /** Simulated swing that would roll this far on the current green. */
  simRoll(m: number): void
  simSwing(o?: SwingSimOptions): void
}

const KEY = 'putterlab.practice.v1'
export const INTERVAL_MIN = 300
export const INTERVAL_MAX = 2000
/** Number of rungs, for the screen. */
export const ladderRungs = rungCount
const clampMs = (ms: number) => Math.min(INTERVAL_MAX, Math.max(INTERVAL_MIN, Math.round(ms / 10) * 10))

interface Saved { ballPresent: boolean; metronomeOn: boolean; intervalMs: number; sound: TickSound; speak: boolean; volume: number; shape: SwingShape | null }
function load(): Saved {
  const d: Saved = { ballPresent: true, metronomeOn: true, intervalMs: 700, sound: 'wood', speak: true, volume: 0.8, shape: null }
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>
    return {
      ballPresent: typeof v.ballPresent === 'boolean' ? v.ballPresent : d.ballPresent,
      metronomeOn: typeof v.metronomeOn === 'boolean' ? v.metronomeOn : d.metronomeOn,
      intervalMs: typeof v.intervalMs === 'number' ? clampMs(v.intervalMs) : d.intervalMs,
      volume: typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1 ? v.volume : d.volume,
      speak: typeof v.speak === 'boolean' ? v.speak : d.speak,
      shape: normaliseShape(v.shape),
      sound: v.sound === 'tick' || v.sound === 'wood' || v.sound === 'soft' ? v.sound : d.sound,
    }
  } catch { return d }
}
function save(s: Saved): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage unavailable */ }
}

const tracker = new SwingTracker()
const baseline = new Baseline()
const stats = new SessionStats()
let sessionId: number | null = null
let stopHead: (() => void) | null = null
let wake: { release(): Promise<void> } | null = null
let currentSound: TickSound = 'wood'
const metronome = new Metronome({
  now: () => audioNow() ?? 0,
  tick: (at) => scheduleTick(currentSound, at),
})

let runGen = 0
let wakeWanted = false

/** Keep the screen on while practising. Released if Stop was pressed before the request finished. */
async function holdScreenOn(): Promise<void> {
  wakeWanted = true
  try {
    const lock = (await (navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen')) ?? null
    if (!lock) return
    if (!wakeWanted) { void lock.release().catch(() => {}); return }
    wake = lock
  } catch (e) {
    wake = null
    log.warn('wakelock', 'request failed', { err: e instanceof Error ? e : String(e) })
  }
}
function releaseScreen(): void {
  wakeWanted = false
  const w = wake
  wake = null
  try { void w?.release().catch(() => {}) } catch { /* already released */ }
}

/** Run a sound or vibration. A failing audio device must never lose the swing. */
function safely(what: string, fn: () => void): void {
  try { fn() } catch (e) { log.warn('audio', `${what} failed`, { err: e instanceof Error ? e : String(e) }) }
}

/** What was true when the swing began. A mode switch mid-swing then cannot count it twice. */
interface SwingContext { ball: boolean; drill: Drill; calibrating: boolean; measuring: boolean }
let ctx: SwingContext | null = null

/** Sounds for the faults, each kind once, in a fixed order, one after another. */
function alertFor(faults: Fault[]): void {
  const order = ['face', 'tempo', 'speed', 'long', 'short', 'path'] as const
  const kinds = order.filter((k) => faults.some((f) => f.sound === k))
  kinds.forEach((k, i) => safely('alert', () => playAlert(k, i * 0.45)))
  safely('buzz', () => buzz(kinds.length > 1 ? 200 : 100))
}

export const usePractice = create<PracticeState>((set, get) => {
  const saved = load()
  currentSound = saved.sound
  setVolume(saved.volume)
  const persist = () => { const s = get(); save({ ballPresent: s.ballPresent, metronomeOn: s.metronomeOn, intervalMs: s.intervalMs, sound: s.sound, speak: s.speak, volume: s.volume, shape: s.shape }) }
  const targets = () => ({ impactMs: baseline.target('impact'), backCm: baseline.target('back') })
  const opts = () => ({ distanceM: tv('distanceM'), metronomeMs: get().metronomeOn ? get().intervalMs : null, baseline, shape: get().shape })

  /** Record a scored swing, play the sounds, then let it count towards the target. */
  const score = (m: ImpactMetrics | SwingMetrics, faults: Fault[], full: boolean) => {
    const wasLearning = !baseline.ready
    if (faults.length) alertFor(faults)
    // Early swings set the target whatever they look like. After that only clean swings move it.
    if (wasLearning || faults.length === 0) baseline.add(m)
    const s = get()
    const counts = { ...s.faultCounts }
    for (const f of faults) counts[f.metric] = (counts[f.metric] ?? 0) + 1
    sessionId ??= Date.now()
    stats.add(m, s.ballPresent)
    set({
      swings: s.swings + 1,
      inRange: s.inRange + (faults.length ? 0 : 1),
      faultCounts: counts,
      learned: baseline.count,
      target: targets(),
      last: { n: s.swings + 1, m, full, faults, ball: s.ballPresent, learning: wasLearning },
    })
    // Saved after every swing, so nothing is lost if the screen is closed without pressing Stop.
    const n = get()
    const history = upsert(n.history, stats.record({ id: sessionId, swings: n.swings, inRange: n.inRange, faultCounts: n.faultCounts, distanceM: tv('distanceM'), intervalMs: n.metronomeOn ? n.intervalMs : null }))
    saveHistory(history)
    set({ history })
  }

  const announce = (rung: number) => { if (get().speak) safely('say', () => say(`Rung ${rung + 1}. ${rungDistanceM(rung)} metres.`)) }
  let calibId = 0
  const ladderScore = (impactMs: number) => {
    const s = get()
    const rollM = rollDistanceM(impactMs)
    if (s.ladder.done) { set({ message: 'Ladder complete. Restart to go again.' }); return }
    const r = ladderStep(s.ladder, rollM)
    set({ ladder: r.state, ladderLast: { attempt: r.attempt, event: r.event } })
    log.info('ladder', 'step', { event: r.event, rung: r.state.rung, rollM })
    safely('ladder sound', () => {
      if (r.event === 'done') { playClimb(true); buzz(200); if (s.speak) say('Ladder complete.') }
      else if (r.event === 'climb') { playClimb(); buzz(60); announce(r.state.rung) }
      else {
        playAlert(r.event.endsWith('long') ? 'long' : 'short'); buzz(100)
        if (r.event.startsWith('drop')) announce(r.state.rung)
      }
    })
  }

  const onEvent = (e: SwingEvent) => {
    const s = get()
    const c = ctx ?? { ball: s.ballPresent, drill: s.drill, calibrating: s.calibrating, measuring: s.measuringArc }
    switch (e.type) {
      case 'ready': set({ phase: 'ready', message: 'Ready. Swing when you like.' }); break
      case 'start':
        ctx = { ball: s.ballPresent, drill: s.drill, calibrating: s.calibrating, measuring: s.measuringArc }
        set({ phase: 'swinging', message: '' })
        break
      case 'impact':
        log.debug('swing', 'impact', { impactMs: e.m.impactMs, backCm: e.m.backCm })
        if (c.measuring) {
          const arc = arcOf(e.m.topTwistDeg)
          set({ arcSwings: [...s.arcSwings, arc].slice(-20) })
          log.info('arc', 'measured', { arc, n: s.arcSwings.length + 1 })
          break
        }
        if (c.calibrating) { set({ calib: [...s.calib, { id: ++calibId, headMs: e.m.impactMs, rollM: null }] }); break }
        if (c.drill === 'ladder') { ladderScore(e.m.impactMs); break }
        // With a ball in position the three impact metrics are judged now, so the sound comes at impact.
        if (c.ball) score(e.m, judgeImpact(e.m, opts()), false)
        break
      case 'end': {
        ctx = null
        if (c.measuring || c.calibrating || c.drill === 'ladder') { set({ phase: 'settling', message: 'Hold still for the next swing.' }); break }
        if (c.ball) {
          if (s.last && !s.last.full) set({ last: { ...s.last, m: e.m, full: true } })
        } else {
          score(e.m, [...judgeImpact(e.m, opts()), ...judgeStroke(e.m, opts())], true)
        }
        set({ phase: 'settling', message: 'Hold still for the next swing.' })
        break
      }
      case 'ignored':
        ctx = null
        log.debug('swing', 'ignored', { why: e.why })
        set({ phase: 'settling', message: `${e.why} Hold still.` })
        break
    }
  }

  return {
    ...saved,
    measuringArc: false, arcSwings: [], running: false, phase: 'off', message: 'Press Start, then rest the putter still at address.',
    history: loadHistory(), drill: 'free' as Drill, ladder: newLadder(), ladderLast: null, calibrating: false, calib: [], last: null, swings: 0, inRange: 0, faultCounts: {}, learned: 0, target: { impactMs: null, backCm: null },

    async start() {
      if (get().running || get().phase === 'connecting') return
      const mine = ++runGen
      unlockAudio()
      const head = useHead.getState()
      if (head.source === 'none') {
        if (nativeBleAvailable() || webBluetoothAvailable()) {
          set({ phase: 'connecting', message: 'Choose the head sensor.' })
          await head.connect()
          // Stop was pressed, or Start again, while the picker was open.
          if (mine !== runGen) return
          if (useHead.getState().source !== 'ble') { set({ phase: 'off', message: useHead.getState().status }); return }
        } else {
          head.simFeed([])
          set({ message: 'Bluetooth is not available here. Use the simulated swings below.' })
        }
      }
      if (mine !== runGen) return
      tracker.reset()
      ctx = null
      stopHead?.()
      const off = useHead.getState().subscribe((acc, gyro, dt) => { for (const e of tracker.push(acc, gyro, dt)) onEvent(e) })
      // If the sensor drops out while practising, stop instead of sitting silent.
      const watch = useHead.subscribe((h) => {
        if (h.source === 'none' && get().running) {
          log.warn('practice', 'sensor lost, stopping')
          get().stop()
          set({ message: 'Sensor lost. Reconnect it, then press Start.' })
        }
      })
      stopHead = () => { off(); watch() }
      void holdScreenOn()
      if (get().metronomeOn) safely('metronome', () => metronome.start(get().intervalMs))
      log.info('practice', 'start', { source: useHead.getState().source, ball: get().ballPresent, drill: get().drill })
      set({ running: true, phase: 'settling', message: useHead.getState().source === 'sim' ? get().message : 'Hold the putter still at address.' })
    },

    stop() {
      runGen++
      stopHead?.(); stopHead = null
      ctx = null
      metronome.stop()
      // Measuring switches alerts off, so it must not outlive the session. The swings taken so far stay for saving.
      if (get().measuringArc) set({ measuringArc: false })
      releaseScreen()
      if (get().running) log.info('practice', 'stop', { swings: get().swings })
      set({ running: false, phase: 'off', message: 'Stopped. Press Start to carry on.' })
    },

    setBall(b) { set({ ballPresent: b }); persist() },
    setMetronome(on) {
      set({ metronomeOn: on }); persist()
      if (!get().running) return
      if (on) metronome.start(get().intervalMs); else metronome.stop()
    },
    setSound(s) {
      currentSound = s
      set({ sound: s }); persist()
      const t = audioNow()
      if (t !== null) scheduleTick(s, t + 0.02)
    },
    setIntervalMs(ms) {
      const v = clampMs(ms)
      set({ intervalMs: v }); persist()
      metronome.setInterval(v)
    },
    useLastBackswing() {
      const l = get().last
      if (l) get().setIntervalMs(l.m.backS * 1000)
    },
    resetTarget() { baseline.reset(); set({ learned: 0, target: targets() }) },
    clearSession() { baseline.reset(); stats.reset(); sessionId = null; set({ swings: 0, inRange: 0, faultCounts: {}, learned: 0, target: targets(), last: null }) },

    setDrill(d) {
      set({ drill: d, ladder: newLadder(), ladderLast: null })
      if (d === 'ladder' && get().running) announce(0)
    },
    restartLadder() { set({ ladder: newLadder(), ladderLast: null }); if (get().running) announce(0) },
    setSpeak(on) { set({ speak: on }); persist() },
    setVolume(v) { const x = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0.8)); setVolume(x); set({ volume: x }); persist() },
    testAlert(k) { unlockAudio(); playAlert(k); buzz(60) },
    startArcMeasure() {
      set({ measuringArc: true, arcSwings: [], message: 'Measuring your arc. Alerts are off. Swing as you normally do.' })
      log.info('arc', 'measure start')
    },
    stopArcMeasure() { set({ measuringArc: false, arcSwings: [] }) },
    saveMeasuredArc() {
      const shape = fitArc(get().arcSwings)
      if (!shape) return `Take at least ${MIN_ARC_SWINGS} swings first.`
      set({ shape, measuringArc: false, arcSwings: [] })
      persist()
      log.info('arc', 'saved', { ...shape })
      return null
    },
    setArc(arcDeg) {
      const shape = arcDeg == null ? null : { arcDeg: Math.min(60, Math.max(0, arcDeg)), spreadDeg: null, n: 0 }
      set({ shape })
      persist()
      log.info('arc', 'set by hand', { arcDeg })
    },
    startCalibration() {
      if (get().measuringArc) set({ measuringArc: false, arcSwings: [] })
      set({ calibrating: true, calib: [], message: 'Calibrating. Alerts are off.' })
    },
    stopCalibration() { set({ calibrating: false, calib: [] }) },
    setCalibRoll(id, m) { set({ calib: get().calib.map((r) => (r.id === id ? { ...r, rollM: m } : r)) }) },
    removeCalib(id) { set({ calib: get().calib.filter((r) => r.id !== id) }) },
    applyCalibration() {
      const rows = get().calib.filter((r): r is CalibRowState & { rollM: number } => r.rollM != null && r.rollM > 0)
      const fit = fitRatio(rows.map((r) => ({ headMs: r.headMs, rollM: r.rollM })))
      if (!fit) return 'Enter the roll distance for at least 3 putts.'
      const err = useSettings.getState().set('impactRatio', Math.round(fit.ratio * 100) / 100)
      if (err) return `${err} Check the distances, then try again.`
      set({ calibrating: false, calib: [] })
      return null
    },
    simRoll(m) {
      const B = (headSpeedForRollM(m) * 2 * 0.35) / Math.PI * 100
      get().simSwing({ backCm: B, followCm: B })
    },
    clearHistory() { try { localStorage.removeItem(HISTORY_KEY) } catch { /* storage unavailable */ } set({ history: [] }) },

    simSwing(o = {}) {
      if (!get().running) return
      useHead.getState().simFeed(simulateSwing({ ...o }))
    },
  }
})

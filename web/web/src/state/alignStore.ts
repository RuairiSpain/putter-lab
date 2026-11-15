import { create } from 'zustand'
import { AlignFlow, TapDetector, type FlowStage, type MotionSample } from '../lib/alignFlow'
import { AlignReference } from '../lib/alignRef'
import { beep, buzz } from '../lib/cue'
import { simulatePhone, type PhoneSimOptions } from '../lib/phoneSim'
import { motionAvailable, startPhoneMotion } from '../lib/phoneMotion'
import { puttPlan, type Plan } from '../lib/puttPlan'
import type { SlopeSolution } from '../lib/slope'
import { tv } from '../settings/tuning'
import { log } from '../lib/log'
import { sessionParams } from '../settings/apply'
import { useSettings } from '../settings/store'

export type Mode = 'align' | 'video' | 'both'
export type After = 'away' | 'record'
export type Units = 'm' | 'ft'
export type TapState = 'waiting' | 'ok' | 'moved'
/** One reading at the ball, or several along the putt. */
export type Points = 'one' | 'multi'
/** Measuring slopes, looking at the plan, or lining the putter up at the ball. */
export type Phase = 'measuring' | 'plan' | 'aligning'

export interface Spot {
  id: 'ball' | 'far' | 'mid'
  label: string
  /** Distance from the ball along the line, in metres. */
  xM: number
  solution?: SlopeSolution
  turnDeg?: number
}

const KEY = 'putterlab.align.v1'
interface Saved { mode: Mode; units: Units; points: Points }
const load = (): Saved => {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<Saved>
    return { mode: v.mode === 'video' || v.mode === 'both' ? v.mode : 'align', units: v.units === 'ft' ? 'ft' : 'm', points: v.points === 'multi' ? 'multi' : 'one' }
  } catch { return { mode: 'align', units: 'm', points: 'one' } }
}
const save = (s: Saved) => { try { window.localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* lasts for the visit */ } }

const distanceM = () => sessionParams(useSettings.getState().values).distanceM

/** The ball, and a point 2 m from the hole. A third point is added on request. */
export function defaultSpots(distance: number, withMid = false): Spot[] {
  const far = Math.max(distance - 2, 0.5)
  const spots: Spot[] = [
    { id: 'ball', label: 'At the ball', xM: 0 },
    { id: 'far', label: '2 m from the hole', xM: Math.round(far * 100) / 100 },
  ]
  if (withMid) spots.push({ id: 'mid', label: 'Middle, or the steepest spot', xM: Math.round((far / 2) * 100) / 100 })
  return spots
}

/** True when two measured points differ enough that a third reading would help. */
export function wantsThird(spots: Spot[]): boolean {
  if (spots.length !== 2 || !spots[0].solution || !spots[1].solution) return false
  const [a, b] = [spots[0].solution, spots[1].solution]
  return Math.max(Math.abs(a.alongPct - b.alongPct), Math.abs(a.crossPct - b.crossPct)) > tv('multiSuggestPct')
}

export interface AlignState extends Saved {
  stage: FlowStage
  phase: Phase
  message: string
  slope?: SlopeSolution
  turnDeg?: number
  plan?: Plan
  /** Multi-point only: what a single reading at the ball would have given. */
  ballOnlyPlan?: Plan
  spots: Spot[]
  active: number
  tap: TapState
  /** What happens after the tap. Alignment only puts the phone away by default. */
  after: After
  listening: boolean
  error?: string
  setMode(m: Mode): void
  setUnits(u: Units): void
  setPoints(p: Points): void
  setAfter(a: After): void
  setSpotX(i: number, xM: number): void
  addMid(): void
  removeMid(): void
  measureAgain(i: number): void
  backAtBall(): void
  start(): Promise<void>
  stop(): void
  runSim(o: PhoneSimOptions): void
  simulateTap(moved?: boolean): void
  reset(): void
}

const flow = new AlignFlow()
let taps = new TapDetector()
let stopMotion: (() => void) | null = null
let motionGen = 0
let lastMotionAt = 0
/** Message shown after a point is stored, until the next reading begins. */
let pointNote: string | null = null
export const reference = new AlignReference()
/** Set by the head store, which imports this module. Returns the live head yaw, or 0 without a head stream. */
let headYaw: () => number | null = () => 0
export const setHeadYaw = (f: () => number | null): void => { headYaw = f }

export const useAlign = create<AlignState>((set, get) => {
  const initial = load()
  const view = () => ({ stage: flow.stage, message: flow.message, slope: flow.result?.solution, turnDeg: flow.result?.turnDeg })
  const plansFor = (spots: Spot[]) => {
    const p = sessionParams(useSettings.getState().values)
    const done = spots.filter((s) => s.solution) as (Spot & { solution: SlopeSolution })[]
    const ball = done.find((s) => s.id === 'ball') ?? done[0]
    const one = puttPlan({ distanceM: p.distanceM, stimpFt: p.stimpFt, alongPct: ball.solution.alongPct, crossPct: ball.solution.crossPct })
    if (get().points === 'one') return { plan: one }
    const profile = done.map((s) => ({ xM: s.xM, alongPct: s.solution.alongPct, crossPct: s.solution.crossPct }))
    return { plan: puttPlan({ distanceM: p.distanceM, stimpFt: p.stimpFt, alongPct: ball.solution.alongPct, crossPct: ball.solution.crossPct, profile }), ballOnlyPlan: one }
  }
  const handle = (events: string[]) => {
    for (const e of events) {
      if (e === 'first-done') { beep(1); buzz(60); pointNote = null }
      if (e === 'second-done') { beep(2); buzz(120) }
      if (e === 'failed') { beep(3); buzz(250) }
    }
    if (flow.stage !== 'done' || !flow.result) { set({ ...view(), ...(pointNote ? { message: pointNote } : {}) }); return }
    const result = flow.result
    if (get().points === 'one') {
      const spots = get().spots.map((s, i) => (i === 0 ? { ...s, solution: result.solution, turnDeg: result.turnDeg } : s))
      set({ ...view(), spots, phase: 'aligning', ...plansFor(spots) })
      return
    }
    // Multi point: keep this reading, then ask for the next one.
    const spots = get().spots.map((s, i) => (i === get().active ? { ...s, solution: result.solution, turnDeg: result.turnDeg } : s))
    flow.reset()
    const next = spots.findIndex((s) => !s.solution)
    if (next === -1) {
      set({ ...view(), spots, phase: 'plan', message: 'All points measured.', ...plansFor(spots) })
    } else {
      pointNote = `Point stored. Next: ${spots[next].label.toLowerCase()}. Lay the phone face down there.`
      set({ ...view(), spots, active: next, message: pointNote })
    }
  }
  const feed = (s: MotionSample) => {
    const phase = get().phase
    if (phase === 'plan') return
    if (phase === 'aligning') {
      const t = taps.push(s)
      if (t && get().tap === 'waiting') {
        set({ tap: t === 'tap' ? 'ok' : 'moved' })
        // The angle at the tap is the reference. Without a head stream it is zero.
        if (t === 'tap') {
          const y = headYaw()
          if (y === null) { set({ tap: 'waiting', message: 'The head sensor has not settled. Rest the putter still, then tap again.' }); log.warn('align', 'tap before head sensor ready') }
          else { reference.capture(y); beep(1); buzz(60); log.info('align', 'tap reference set', { yaw: y }) }
        }
      }
      return
    }
    handle(flow.push(s))
  }
  const fresh = (points: Points, withMid = false) => (pointNote = null, {
    ...view(), phase: 'measuring' as Phase, plan: undefined, ballOnlyPlan: undefined, tap: 'waiting' as TapState, error: undefined,
    active: 0, spots: defaultSpots(distanceM(), points === 'multi' && withMid),
  })
  return {
    ...initial,
    ...view(),
    phase: 'measuring',
    spots: defaultSpots(distanceM()),
    active: 0,
    tap: 'waiting',
    after: initial.mode === 'both' ? 'record' : 'away',
    listening: false,
    setMode: (mode) => { save({ mode, units: get().units, points: get().points }); set({ mode, after: mode === 'both' ? 'record' : 'away' }) },
    setUnits: (units) => { save({ mode: get().mode, units, points: get().points }); set({ units }) },
    setPoints: (points) => {
      get().reset()
      save({ mode: get().mode, units: get().units, points })
      set({ points, ...fresh(points) })
    },
    setAfter: (after) => set({ after }),
    setSpotX: (i, xM) => {
      const spots = get().spots.map((s, j) => (j === i && s.id !== 'ball' ? { ...s, xM } : s))
      set({ spots, ...(get().phase === 'plan' ? plansFor(spots) : {}) })
    },
    addMid: () => {
      if (get().spots.some((s) => s.id === 'mid')) return
      const [ball, far] = get().spots
      const mid: Spot = { id: 'mid', label: 'Middle, or the steepest spot', xM: Math.round(((ball.xM + far.xM) / 2) * 100) / 100 }
      const spots = [...get().spots, mid]
      // Back to measuring so the new point gets its reading.
      pointNote = null
      flow.reset()
      set({ spots, active: spots.findIndex((s) => !s.solution), phase: 'measuring', plan: undefined, ballOnlyPlan: undefined, tap: 'waiting', ...view() })
    },
    removeMid: () => {
      const spots = get().spots.filter((s) => s.id !== 'mid')
      const measured = spots.every((s) => s.solution)
      set({ spots, active: 0, ...(measured ? { phase: 'plan' as Phase, ...plansFor(spots) } : {}) })
    },
    measureAgain: (i) => {
      pointNote = null
      flow.reset()
      reference.clear()
      set((st) => ({ spots: st.spots.map((s, j) => (j === i ? { ...s, solution: undefined, turnDeg: undefined } : s)), active: i, phase: 'measuring', plan: undefined, ballOnlyPlan: undefined, tap: 'waiting', ...view() }))
    },
    backAtBall: () => {
      if (get().phase !== 'plan') return
      taps = new TapDetector()
      const ball = get().spots.find((s) => s.id === 'ball')
      set({ phase: 'aligning', slope: ball?.solution, turnDeg: ball?.turnDeg, tap: 'waiting' })
    },
    async start() {
      get().stop()
      const mine = ++motionGen
      flow.reset(); taps = new TapDetector()
      set({ ...fresh(get().points, get().spots.some((s) => s.id === 'mid')) })
      if (!motionAvailable()) { set({ error: 'This device has no motion sensor. Use the simulation.' }); log.warn('align', 'no motion sensor'); return }
      try {
        const off = await startPhoneMotion((m) => { lastMotionAt = Date.now(); feed(m) })
        // Stop was pressed, or Start again, while the permission prompt was open.
        if (mine !== motionGen) { off(); return }
        stopMotion = off
        lastMotionAt = 0
        set({ listening: true })
        log.info('align', 'phone motion started')
        // Some browsers grant access and then never send data. Say so instead of waiting for ever.
        setTimeout(() => { if (mine === motionGen && lastMotionAt === 0 && get().listening) { set({ error: 'No motion data is arriving from this device. Use the simulation.' }); log.warn('align', 'no motion events') } }, 2500)
      } catch (e) {
        log.warn('align', 'phone motion failed', { err: e instanceof Error ? e : String(e) })
        set({ error: e instanceof Error ? e.message : String(e) })
      }
    },
    stop() {
      motionGen++
      stopMotion?.()
      stopMotion = null
      set({ listening: false })
    },
    runSim(o) {
      if (get().phase !== 'measuring') return
      get().stop()
      flow.reset(); taps = new TapDetector()
      set({ error: undefined })
      for (const s of simulatePhone(o)) feed(s)
    },
    simulateTap(moved = false) {
      if (get().phase !== 'aligning') return
      set({ tap: moved ? 'moved' : 'ok' })
      if (!moved) { const y = headYaw(); if (y === null) { set({ tap: 'waiting', message: 'The head sensor has not settled. Rest the putter still, then tap again.' }); return } reference.capture(y); beep(1); buzz(60) }
    },
    reset() {
      get().stop()
      flow.reset(); taps = new TapDetector(); reference.clear()
      set({ ...fresh(get().points, get().spots.some((s) => s.id === 'mid')) })
    },
  }
})

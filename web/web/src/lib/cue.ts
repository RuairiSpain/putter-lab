import { log } from './log'
/** A short beep and a soft vibration. Both are best effort. A phone face down cannot show a message. */
import type { AlertSound } from './practiceRules'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let volume = 0.8
export type TickSound = 'tick' | 'wood' | 'soft'

function audio(): AudioContext | null {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    if (!ctx) { ctx = new AC(); master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination) }
    return ctx
  } catch { return null }
}

/** Alert and metronome volume, 0 to 1. Applies to everything played through this module. */
export function setVolume(v: number): void {
  volume = Math.min(1, Math.max(0, v))
  try { if (master) master.gain.value = volume } catch { /* no audio available */ }
}

/** Browsers start audio only after a tap. Call this from the Start button. */
export function unlockAudio(): void {
  try { void audio()?.resume() } catch { /* no audio available */ }
}

/** The audio clock in seconds, or null with no audio. The metronome schedules ticks against it. */
export const audioNow = (): number | null => { try { return audio()?.currentTime ?? null } catch { return null } }

interface Pulse { f0: number; f1?: number; at: number; len: number; type: OscillatorType; gain: number }
function pulses(list: Pulse[], start: number): void {
  try { play(list, start) } catch (e) { log.warn('audio', 'play failed', { err: e instanceof Error ? e : String(e) }) }
}
function play(list: Pulse[], start: number): void {
  const c = audio()
  if (!c) return
  if (!Number.isFinite(start)) return
  for (const p of list) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = p.type
    const t0 = start + p.at
    o.frequency.setValueAtTime(p.f0, t0)
    if (p.f1) o.frequency.linearRampToValueAtTime(p.f1, t0 + p.len)
    g.gain.setValueAtTime(p.gain, t0)
    g.gain.exponentialRampToValueAtTime(0.001, t0 + p.len)
    o.connect(g)
    g.connect(master ?? c.destination)
    o.start(t0)
    o.stop(t0 + p.len + 0.02)
  }
}

/** One metronome tick at an audio-clock time. */
export function scheduleTick(sound: TickSound, at: number): void {
  const spec: Record<TickSound, Pulse> = {
    tick: { f0: 1800, at: 0, len: 0.03, type: 'square', gain: 0.12 },
    wood: { f0: 900, f1: 600, at: 0, len: 0.07, type: 'triangle', gain: 0.3 },
    soft: { f0: 440, at: 0, len: 0.12, type: 'sine', gain: 0.25 },
  }
  pulses([spec[sound]], at)
}

/**
 * The alert sounds. Each has its own shape so they can be told apart without looking:
 * speed is two low buzzes, tempo is three quick mid beeps, face is a rising sweep, long is a dull thud, short is a high ping, path is a falling sweep.
 */
export function playAlert(kind: AlertSound, delayS = 0): void {
  const c = audio()
  if (!c) return
  const t = c.currentTime + delayS
  const list: Record<AlertSound, Pulse[]> = {
    speed: [{ f0: 200, at: 0, len: 0.16, type: 'square', gain: 0.3 }, { f0: 200, at: 0.22, len: 0.16, type: 'square', gain: 0.3 }],
    tempo: [0, 0.11, 0.22].map((at) => ({ f0: 620, at, len: 0.07, type: 'triangle' as const, gain: 0.35 })),
    // A dull low thud for long, a thin high ping for short.
    long: [{ f0: 110, f1: 80, at: 0, len: 0.45, type: 'triangle', gain: 0.6 }],
    short: [{ f0: 1500, at: 0, len: 0.2, type: 'sine', gain: 0.3 }],
    face: [{ f0: 600, f1: 1400, at: 0, len: 0.3, type: 'sine', gain: 0.35 }],
    path: [{ f0: 520, f1: 260, at: 0, len: 0.3, type: 'sine', gain: 0.35 }],
  }
  pulses(list[kind], t)
}

export function beep(times = 1): void {
  const c = audio()
  if (!c) return
  pulses(Array.from({ length: times }, (_, i) => ({ f0: 880, at: i * 0.25, len: 0.12, type: 'sine' as const, gain: 0.2 })), c.currentTime)
}

export function buzz(ms = 80): void {
  try { navigator.vibrate?.(ms) } catch { /* no vibration available */ }
}

/** Rising notes for clearing a ladder rung. Three notes when the ladder is finished. */
export function playClimb(finished = false): void {
  const c = audio()
  if (!c) return
  const notes = finished ? [523, 659, 784] : [660, 880]
  pulses(notes.map((f0, i) => ({ f0, at: i * 0.12, len: 0.14, type: 'sine' as const, gain: 0.3 })), c.currentTime)
}

/** Speaks a short phrase, for when the golfer is looking at the ball and not the phone. */
export function say(text: string): void {
  try {
    const ss = window.speechSynthesis
    if (!ss) return
    ss.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'en-GB'
    ss.speak(u)
  } catch { /* no speech available */ }
}

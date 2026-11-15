/** A metronome that schedules ticks ahead on the audio clock, so a busy screen does not make them uneven. */
export interface TickIo {
  /** Audio clock, seconds. */
  now(): number
  tick(at: number): void
}

export class Metronome {
  private timer: ReturnType<typeof setInterval> | null = null
  private next = 0
  private gapS = 0.7
  private io: TickIo
  private lookaheadS: number
  constructor(io: TickIo, lookaheadS = 0.12) { this.io = io; this.lookaheadS = lookaheadS }

  get running(): boolean { return this.timer !== null }

  start(intervalMs: number): void {
    this.stop()
    if (Number.isFinite(intervalMs) && intervalMs >= 100) this.gapS = intervalMs / 1000
    this.next = this.io.now() + 0.05
    this.pump()
    this.timer = setInterval(() => this.pump(), 25)
  }

  /** Change the interval. The next tick keeps its time and the ones after follow the new gap. */
  setInterval(intervalMs: number): void { if (Number.isFinite(intervalMs) && intervalMs >= 100) this.gapS = intervalMs / 1000 }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private pump(): void {
    const now = this.io.now()
    // A throttled timer (locked screen, background tab) must not release the missed ticks all at once.
    if (this.next < now - 0.05) this.next = now + 0.05
    const limit = now + this.lookaheadS
    while (this.next < limit) { this.io.tick(this.next); this.next += this.gapS }
  }
}

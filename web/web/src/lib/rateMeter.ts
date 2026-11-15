/**
 * Measures the real packet rate of a sensor from arrival times. Packets arrive in bursts, so the rate is packets over
 * elapsed time across a sliding window, not the gap between two packets. The integration step must match this rate or
 * speed and distance come out wrong in proportion.
 */
export class RateMeter {
  private marks: { t: number; total: number }[] = []
  private total = 0
  private windowMs: number
  constructor(windowMs = 2000) { this.windowMs = windowMs }

  /** Record `n` packets arriving at `nowMs`. */
  add(n: number, nowMs: number): void {
    if (!(n > 0) || !Number.isFinite(nowMs)) return
    this.total += n
    this.marks.push({ t: nowMs, total: this.total })
    const cut = nowMs - this.windowMs
    while (this.marks.length > 2 && this.marks[1].t < cut) this.marks.shift()
  }

  /** Packets per second, or null until about half a second of data has been seen. */
  rateHz(): number | null {
    if (this.marks.length < 2) return null
    const a = this.marks[0]
    const b = this.marks[this.marks.length - 1]
    const dt = (b.t - a.t) / 1000
    if (dt < 0.5) return null
    return (b.total - a.total) / dt
  }

  reset(): void { this.marks = []; this.total = 0 }
}

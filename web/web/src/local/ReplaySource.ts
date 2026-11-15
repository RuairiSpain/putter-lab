import type { Capture } from './analyse'
import type { CaptureSource } from './LocalEngine'

export interface RawBundle { distanceM: number; stimpFt: number; captures: Capture[] }

/** Plays back recorded captures at a set interval. Stands in for the BLE recorder until hardware is wired in. */
export class ReplaySource implements CaptureSource {
  readonly name = 'replay'
  distanceM: number
  stimpFt: number
  private bundle: RawBundle
  private intervalMs: number

  constructor(bundle: RawBundle, intervalMs = 1200) {
    this.bundle = bundle
    this.distanceM = bundle.distanceM
    this.stimpFt = bundle.stimpFt
    this.intervalMs = intervalMs
  }

  async load(n?: number): Promise<Capture[]> {
    return this.bundle.captures.slice(0, n ?? this.bundle.captures.length)
  }

  subscribe(n: number | undefined, onCapture: (c: Capture) => void, onDone: () => void): () => void {
    const caps = this.bundle.captures.slice(0, n ?? this.bundle.captures.length)
    let k = 0
    const id = setInterval(() => {
      if (k >= caps.length) {
        clearInterval(id)
        onDone()
        return
      }
      onCapture(caps[k++])
    }, this.intervalMs)
    return () => clearInterval(id)
  }
}

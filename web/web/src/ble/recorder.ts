import type { Capture } from '../local/analyse'
import type { BleLink, Clock } from './transport'
import { WitMotionParser, type ParserStats, type Sample } from './witmotion'

export interface NotificationLog { t: number; bytes: number; samples: number }

/** One sensor: every notification is stamped on arrival, parsed, and the samples keep that arrival time. */
export class SensorRecorder {
  readonly label: string
  readonly hostT: number[] = []
  readonly samples: Sample[] = []
  readonly notifications: NotificationLog[] = []
  private parser = new WitMotionParser()
  private link: BleLink
  private clock: Clock
  private maxSamples: number
  private recording = false

  constructor(link: BleLink, clock: Clock, maxSamples = 200 * 120) {
    this.link = link
    this.label = link.label
    this.clock = clock
    this.maxSamples = maxSamples
  }

  get stats(): ParserStats { return this.parser.stats }

  async open(): Promise<void> {
    await this.link.start((bytes) => {
      const t = this.clock() // stamp first, before any parsing work
      if (!this.recording) return
      const got = this.parser.feed(bytes)
      this.notifications.push({ t, bytes: bytes.length, samples: got.length })
      for (const s of got) {
        if (this.samples.length >= this.maxSamples) break
        this.hostT.push(t)
        this.samples.push(s)
      }
    })
  }

  start(): void {
    this.hostT.length = 0
    this.samples.length = 0
    this.notifications.length = 0
    this.parser = new WitMotionParser()
    this.recording = true
  }

  stop(): void {
    this.recording = false
    for (const s of this.parser.flush()) {
      this.hostT.push(this.hostT[this.hostT.length - 1] ?? 0)
      this.samples.push(s)
    }
  }

  async close(): Promise<void> {
    this.recording = false
    await this.link.stop()
  }

  /** The recording as a Capture, with times relative to the first sample. */
  toCapture(sensorToFaceM?: [number, number, number]): Capture {
    const t0 = this.hostT[0] ?? 0
    return { hostT: this.hostT.map((t) => t - t0), acc: this.samples.map((s) => s.acc), gyro: this.samples.map((s) => s.gyro), sensorToFaceM }
  }
}

/** Measures how late the UI thread runs a 10 ms timer, in real milliseconds. A busy WebView shows large values. */
export class LagMonitor {
  private id?: ReturnType<typeof setInterval>
  private last = 0
  readonly lags: number[] = []
  start(): void {
    this.last = performance.now()
    this.id = setInterval(() => {
      const now = performance.now()
      this.lags.push(Math.max(0, now - this.last - 10))
      this.last = now
    }, 10)
  }
  stop(): void { if (this.id) clearInterval(this.id) }
}

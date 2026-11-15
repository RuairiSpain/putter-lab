import type { Stroke } from '../contract/types'
import { analyseCapture, toStroke, type Capture } from './analyse'
import type { Config } from './config'

/** Where analysis runs. The inline version is for tests and Node. The worker version keeps the UI thread free on a phone. */
export interface StrokeAnalyser {
  analyse(cap: Capture, cfg: Config, id: string): Promise<Stroke>
  dispose(): void
}

export class InlineAnalyser implements StrokeAnalyser {
  analyse(cap: Capture, cfg: Config, id: string): Promise<Stroke> {
    try {
      const c = cap.sensorToFaceM ? { ...cfg, putter: { ...cfg.putter, sensorToFaceM: cap.sensorToFaceM } } : cfg
      return Promise.resolve(toStroke(analyseCapture(cap, c), id))
    } catch (e) {
      return Promise.reject(e instanceof Error ? e : new Error(String(e)))
    }
  }
  dispose(): void {}
}

export interface WorkerRequest { key: number; cap: Capture; cfg: Config; id: string }
export type WorkerResponse = { key: number; stroke: Stroke } | { key: number; error: string }

export class WorkerAnalyser implements StrokeAnalyser {
  private worker: Worker
  private next = 0
  private pending = new Map<number, { ok: (s: Stroke) => void; fail: (e: Error) => void }>()

  constructor(worker: Worker) {
    this.worker = worker
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const p = this.pending.get(e.data.key)
      if (!p) return
      this.pending.delete(e.data.key)
      if ('error' in e.data) p.fail(new Error(e.data.error))
      else p.ok(e.data.stroke)
    }
    worker.onerror = (e) => {
      const err = new Error(e.message || 'Analysis worker failed')
      for (const p of this.pending.values()) p.fail(err)
      this.pending.clear()
    }
  }

  analyse(cap: Capture, cfg: Config, id: string): Promise<Stroke> {
    const key = this.next++
    return new Promise((ok, fail) => {
      this.pending.set(key, { ok, fail })
      this.worker.postMessage({ key, cap, cfg, id } satisfies WorkerRequest)
    })
  }

  dispose(): void {
    this.worker.terminate()
    this.pending.clear()
  }
}

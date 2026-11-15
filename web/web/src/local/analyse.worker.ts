/// <reference lib="webworker" />
import { analyseCapture, toStroke } from './analyse'
import type { WorkerRequest, WorkerResponse } from './analyser'

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { key, cap, cfg, id } = e.data
  let msg: WorkerResponse
  try {
    const c = cap.sensorToFaceM ? { ...cfg, putter: { ...cfg.putter, sensorToFaceM: cap.sensorToFaceM } } : cfg
    msg = { key, stroke: toStroke(analyseCapture(cap, c), id) }
  } catch (err) {
    msg = { key, error: err instanceof Error ? err.message : String(err) }
  }
  ;(self as unknown as Worker).postMessage(msg)
}

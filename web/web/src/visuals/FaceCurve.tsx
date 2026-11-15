import type { PhaseTimes } from '../contract/types'
import { valueAt } from '../lib/series'
import { TimeSeriesPlot, type PlotBand, type PlotLine } from './TimeSeriesPlot'
import './plots.css'

export interface FaceCurveProps {
  t_ms: number[]
  yaw_deg: number[]
  phases: PhaseTimes
  others?: { t_ms: number[]; yaw_deg: number[] }[]
  caption?: string
}

const fmt = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}°`

/** Face angle through the stroke, with the four moments a coach asks about. Positive is left of the set-up angle. */
export function FaceCurve({ t_ms, yaw_deg, phases, others = [], caption }: FaceCurveProps) {
  const at = (t: number) => valueAt(t_ms, yaw_deg, t)
  const bands: PlotBand[] = [
    { fromMs: phases.start_ms, toMs: phases.top_ms, tone: 'back' },
    { fromMs: phases.top_ms, toMs: phases.impact_ms, tone: 'forward' },
    { fromMs: phases.impact_ms, toMs: phases.end_ms, tone: 'after' },
  ]
  const lines: PlotLine[] = [
    ...others.map((o): PlotLine => ({ t: o.t_ms, y: o.yaw_deg, tone: 'ghost' })),
    { t: t_ms, y: yaw_deg, tone: 'main' },
  ]
  const pts = [
    { tMs: phases.start_ms, y: at(phases.start_ms), label: `Set-up ${fmt(at(phases.start_ms))}` },
    { tMs: phases.top_ms, y: at(phases.top_ms), label: `Top ${fmt(at(phases.top_ms))}` },
    { tMs: 0, y: at(0), label: `Impact ${fmt(at(0))}` },
    { tMs: phases.end_ms, y: at(phases.end_ms), label: `Finish ${fmt(at(phases.end_ms))}` },
  ]
  return (
    <figure aria-label="Face angle through the stroke">
      <TimeSeriesPlot title="Face angle" unit="deg (+ left)" lines={lines} xRangeMs={[phases.start_ms - 80, phases.end_ms + 60]}
                      yWindowMs={[phases.start_ms, phases.end_ms]} bands={bands} points={pts} height={120} showXAxis zeroLine />
      {caption && <figcaption className="pl-caption">{caption}</figcaption>}
    </figure>
  )
}

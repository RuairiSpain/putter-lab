import type { PhaseTimes, Series } from '../contract/types'
import { TimeSeriesPlot, type PlotBand, type PlotLine } from './TimeSeriesPlot'
import './plots.css'

export interface ProfileStripsProps {
  series: Pick<Series, 't_ms' | 'speed_m_s' | 'accel_m_s2' | 'jerk_m_s3'>
  phases: PhaseTimes
  /** Other strokes drawn faintly behind, aligned at impact. */
  others?: Pick<Series, 't_ms' | 'speed_m_s' | 'accel_m_s2' | 'jerk_m_s3'>[]
  /** One plain-English line about smoothness. */
  caption?: string
}

/** Speed, acceleration and jerk stacked on one time axis. Time is ms relative to impact. */
export function ProfileStrips({ series, phases, others = [], caption }: ProfileStripsProps) {
  const xRange: [number, number] = [phases.start_ms - 80, phases.end_ms + 40]
  const yWindow: [number, number] = [phases.start_ms, phases.impact_ms - 40]
  const bands: PlotBand[] = [
    { fromMs: phases.start_ms, toMs: phases.top_ms, tone: 'back' },
    { fromMs: phases.top_ms, toMs: phases.impact_ms, tone: 'forward' },
    { fromMs: phases.impact_ms, toMs: phases.end_ms, tone: 'after' },
  ]
  const marks = [{ tMs: phases.top_ms, label: 'Top' }, { tMs: 0, label: 'Impact' }]
  const build = (key: 'speed_m_s' | 'accel_m_s2' | 'jerk_m_s3'): PlotLine[] => [
    ...others.map((o): PlotLine => ({ t: o.t_ms, y: o[key], tone: 'ghost' })),
    { t: series.t_ms, y: series[key], tone: 'main' },
  ]
  const common = { xRangeMs: xRange, yWindowMs: yWindow, bands }
  return (
    <figure className="pl-strips" aria-label="Speed, acceleration and jerk through the stroke">
      <TimeSeriesPlot title="Speed" unit="m/s" lines={build('speed_m_s')} marks={marks} {...common} />
      <TimeSeriesPlot title="Acceleration" unit="m/s²" lines={build('accel_m_s2')} zeroLine robust {...common} />
      <TimeSeriesPlot title="Jerk" unit="m/s³" lines={build('jerk_m_s3')} zeroLine robust showXAxis {...common} />
      <div className="pl-legend" aria-hidden>
        <span><i className="pl-swatch pl-swatch-back" />Backswing</span>
        <span><i className="pl-swatch pl-swatch-forward" />Forward</span>
        <span><i className="pl-swatch pl-swatch-after" />After impact</span>
        <span>ms from impact</span>
      </div>
      {caption && <figcaption className="pl-caption">{caption}</figcaption>}
    </figure>
  )
}

import type { Setup, Stroke } from '../contract/types'
import { makeWindowMm, strokeMiss } from '../lib/status'
import { cupLine, startLine } from '../lib/translate'

/** The engine's start-line flag repeats the first line in degrees, so it is hidden here. */
const REDUNDANT = new Set(['start_line'])

/** Direction outcome and warnings for one stroke. Tempo and pace have their own panels. */
export function StrokeReadout({ stroke, setup }: { stroke: Stroke; setup: Setup }) {
  const miss = strokeMiss(stroke)
  return (
    <ul className="pl-readout">
      <li>{startLine(miss, setup.distance_m)}. {cupLine(miss, makeWindowMm(setup))}.</li>
      {stroke.flags
        .filter((f) => f.level !== 'info' && !REDUNDANT.has(f.code))
        .map((f, i) => (
          <li key={i} className={f.level === 'error' ? 'pl-miss' : 'pl-near'}>{f.text}</li>
        ))}
    </ul>
  )
}

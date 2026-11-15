import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StrokeView } from './StrokeView'
import { SwingTracker, type SwingMetrics } from '../lib/swing'
import { simulateSwing, type SwingSimOptions } from '../lib/swingSim'

const swing = (o: SwingSimOptions): SwingMetrics => {
  const t = new SwingTracker()
  let m: SwingMetrics | undefined
  for (const s of simulateSwing({ backCm: 21, followCm: 20, ...o })) for (const e of t.push(s.acc, s.gyro, 1 / 200)) if (e.type === 'end') m = e.m
  return m!
}
const show = (m: SwingMetrics) => render(<StrokeView trace={m.trace} topTwistDeg={m.topTwistDeg} twistDeg={m.twistDeg} backS={m.backS} fwdS={m.fwdS} />)

describe('StrokeView', () => {
  it('shows the arc, the timings and a smooth face for a clean arc', () => {
    show(swing({ arcDeg: 12 }))
    expect(screen.getByText(/Arc 12\.0°/)).toBeInTheDocument()
    expect(screen.getByText(/Back 0\.7\d s/)).toBeInTheDocument()
    expect(screen.getByText(/Forward 0\.3\d s/)).toBeInTheDocument()
    expect(screen.getByText('Face turned smoothly.')).toBeInTheDocument()
  })
  it('names the part of the swing where the face turned unevenly', () => {
    show(swing({ arcDeg: 12, wobbleDeg: 3 }))
    expect(screen.getByText(/unevenly in the forward swing/)).toBeInTheDocument()
    expect(document.querySelectorAll('.pl-st-face[data-bad]').length).toBeGreaterThan(0)
  })
  it('describes the picture for a screen reader', () => {
    show(swing({ arcDeg: 18 }))
    expect(screen.getByRole('img', { name: /Stroke from above\. Arc 18\.\d degrees/ })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Face angle against time' })).toBeInTheDocument()
  })
  it('draws nothing for an empty trace', () => {
    const { container } = render(<StrokeView trace={[]} topTwistDeg={0} twistDeg={0} backS={0.7} fwdS={0.35} />)
    expect(container.querySelector('svg')).toBeNull()
  })
  it('marks every 0.1 s with a face line', () => {
    show(swing({ arcDeg: 12 }))
    expect(document.querySelectorAll('.pl-st-face[data-ph="0"]').length).toBeGreaterThanOrEqual(6)
    expect(document.querySelectorAll('.pl-st-face[data-ph="1"]').length).toBeGreaterThanOrEqual(2)
  })
})

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { LengthSpeedPlot, RunChart, StrokeReplay } from './index'

const pts = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, value: i % 2 ? 1 : -1 }))

describe('RunChart', () => {
  it('selects a stroke on click', () => {
    const on = vi.fn()
    render(<RunChart points={pts} label="Face" unit="°" onSelect={on} />)
    fireEvent.click(screen.getByRole('button', { name: /Stroke 3,/ }))
    expect(on).toHaveBeenCalledWith('s2')
  })
  it('says what it needs when short, and handles empty', () => {
    const { rerender } = render(<RunChart points={pts.slice(0, 3)} label="Face" unit="°" />)
    expect(screen.getByText(/Needs 8 strokes/)).toBeTruthy()
    rerender(<RunChart points={[]} label="Face" unit="°" />)
    expect(screen.getByText('No strokes yet')).toBeTruthy()
  })
})

describe('LengthSpeedPlot', () => {
  const lp = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, lengthMm: 100 + i * 10, speedMs: 1 + i * 0.1 }))
  it('recommends a length when length drives speed', () => {
    render(<LengthSpeedPlot points={lp} neededMs={1.5} band={[1.4, 1.6]} distanceM={2} />)
    expect(screen.getByText(/mm of forward stroke gives 1.50 m\/s for 2.0 m/)).toBeTruthy()
  })
  it('refuses when length does not change speed', () => {
    render(<LengthSpeedPlot points={lp.map((p, i) => ({ ...p, speedMs: 1.5 + (i % 2) * 0.01 }))} neededMs={1.5} band={[1.4, 1.6]} distanceM={2} />)
    expect(screen.getByText(/cannot be recommended/)).toBeTruthy()
  })
  it('needs five strokes', () => {
    render(<LengthSpeedPlot points={lp.slice(0, 3)} neededMs={1.5} band={[1.4, 1.6]} distanceM={2} />)
    expect(screen.getByText(/Needs 5 strokes/)).toBeTruthy()
  })
})

describe('StrokeReplay', () => {
  const n = 40
  const series = { t_ms: Array.from({ length: n }, (_, i) => -200 + i * 10), x_mm: Array.from({ length: n }, (_, i) => i * 3), y_mm: Array.from({ length: n }, () => 1), speed_m_s: Array.from({ length: n }, (_, i) => i / 20), face_yaw_deg: Array.from({ length: n }, () => 0.5) }
  const phases = { start_ms: -200, top_ms: -100, impact_ms: 0, end_ms: 190 }
  it('scrubbing updates the caption and pauses', () => {
    render(<StrokeReplay series={series} phases={phases} />)
    fireEvent.change(screen.getByLabelText('Stroke time'), { target: { value: '-50' } })
    expect(screen.getByText(/Forward\. -50 ms from impact/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Play replay' })).toBeTruthy()
  })
  it('toggles play', () => {
    render(<StrokeReplay series={series} phases={phases} />)
    fireEvent.click(screen.getByRole('button', { name: 'Play replay' }))
    expect(screen.getByRole('button', { name: 'Pause replay' })).toBeTruthy()
  })
})

describe('StrokeReplay hands', () => {
  const n = 40
  const series = { t_ms: Array.from({ length: n }, (_, i) => -200 + i * 10), x_mm: Array.from({ length: n }, (_, i) => i * 3), y_mm: Array.from({ length: n }, () => 1), speed_m_s: Array.from({ length: n }, (_, i) => i / 20), face_yaw_deg: Array.from({ length: n }, () => 0.5) }
  const phases = { start_ms: -200, top_ms: -100, impact_ms: 0, end_ms: 190 }
  it('draws the handle only when its path matches the series', () => {
    const { container, rerender } = render(<StrokeReplay series={series} phases={phases} hands={{ x_mm: series.x_mm.map((v) => v / 3), y_mm: series.y_mm }} />)
    expect(container.querySelector('.pl-rp-hand')).toBeTruthy()
    expect(screen.getByText(/Square is the handle/)).toBeTruthy()
    rerender(<StrokeReplay series={series} phases={phases} hands={{ x_mm: [0, 1], y_mm: [0, 1] }} />)
    expect(container.querySelector('.pl-rp-hand')).toBeNull()
    rerender(<StrokeReplay series={series} phases={phases} />)
    expect(container.querySelector('.pl-rp-hand')).toBeNull()
  })
})

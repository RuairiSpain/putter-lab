import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Setup } from '../contract/types'
import { sessionConsistency } from '../lib/consistency'
import { ConsistencyRadar, ConsistencyTable, FaceVsPathScatter, faceVsPathLine, TrendSparklines } from '.'

const pts = (v: [number, number][]) => v.map(([p, f], i) => ({ id: `s${i}`, pathDeg: p, faceDeg: f }))
const sc = { faceWeight: 0.83, toleranceDeg: 0.9357 }

describe('FaceVsPathScatter', () => {
  it('counts start lines inside the band', () => {
    render(<FaceVsPathScatter points={pts([[0, 0], [0, 0.5], [0, 3]])} {...sc} />)
    expect(screen.getByLabelText(/2 of 3 start lines inside the band/)).toBeInTheDocument()
  })
  it('selects on click and keyboard', () => {
    const onSelect = vi.fn()
    render(<FaceVsPathScatter points={pts([[0, 0.2]])} onSelect={onSelect} {...sc} />)
    const b = screen.getByRole('button', { name: /Stroke s0/ })
    fireEvent.click(b)
    fireEvent.keyDown(b, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledTimes(2)
  })
  it('keeps off-scale points inside the plot and draws no ellipse for two points', () => {
    const { container } = render(<FaceVsPathScatter points={pts([[500, -500], [0, 0]])} {...sc} />)
    expect(container.querySelector('.pl-sc-ellipse')).toBeNull()
    const t = container.querySelector('g.pl-sc-pt')!.getAttribute('transform')!
    const [x, y] = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(t)!.slice(1).map(Number)
    expect(x).toBeLessThanOrEqual(300); expect(y).toBeLessThanOrEqual(300); expect(x).toBeGreaterThanOrEqual(0)
  })
  it('renders empty', () => {
    render(<FaceVsPathScatter points={[]} {...sc} />)
    expect(screen.getByText(/Needs 5 strokes/)).toBeInTheDocument()
  })
  it('states the face share in plain words', () => {
    const p = pts([[0, 1], [0, -1], [0, 1.2], [0, -0.8], [0, 0.9]])
    expect(faceVsPathLine(p, 0.83)).toMatch(/Face causes about 100%/)
  })
})

describe('ConsistencyRadar', () => {
  const full = ['Face', 'Path', 'Tempo', 'Pace', 'Loft', 'Smoothness'].map((l, i) => ({ key: l, label: l, score: 60 + i * 5 }))
  it('draws a polygon and labels each score', () => {
    const { container } = render(<ConsistencyRadar axes={full} />)
    expect(container.querySelector('.pl-rd-now')).not.toBeNull()
    expect(screen.getByLabelText(/Face 60, Path 65/)).toBeInTheDocument()
  })
  it('draws no shape when a skill is not scored', () => {
    const { container } = render(<ConsistencyRadar axes={full.map((a, i) => (i === 2 ? { ...a, score: null } : a))} />)
    expect(container.querySelector('.pl-rd-now')).toBeNull()
    expect(screen.getByText(/Too few strokes/)).toBeInTheDocument()
  })
  it('shows the previous session behind', () => {
    const { container } = render(<ConsistencyRadar axes={full} previous={full} />)
    expect(container.querySelector('.pl-rd-prev')).not.toBeNull()
    expect(screen.getByText('Last session')).toBeInTheDocument()
  })
})

describe('ConsistencyTable', () => {
  const setup: Setup = { distance_m: 2, stimp_ft: 10, face_weight: 0.83, make_tolerance_deg: 0.9357, cup_diameter_mm: 108, ball_diameter_mm: 42.67, pace_tolerance_m: 0.5, tempo_band: [1.8, 2.2], dynamic_loft_band_deg: [3, 4] }
  const mk = (o: Record<string, number>) => ({ valid: true, derived: {}, metrics: { face_yaw_impact_deg: 0, path_angle_impact_deg: 0, tempo_ratio: 2, impact_speed_m_s: 1.5, dynamic_loft_deg: 3.5, jerk_norm_forward: 8, ...o } })
  it('shows a meter per skill and flags the design-choice target', () => {
    const r = sessionConsistency(Array.from({ length: 6 }, () => mk({})), setup)
    render(<ConsistencyTable axes={r.axes} overall={r.overall} n={r.n} />)
    expect(screen.getAllByRole('meter')).toHaveLength(6)
    expect(screen.getAllByTitle(/design choice/)).toHaveLength(2)
    expect(screen.getByText(/Overall, on target/)).toBeInTheDocument()
  })
  it('says what is missing when there are too few strokes', () => {
    const r = sessionConsistency([mk({}), mk({})], setup)
    render(<ConsistencyTable axes={r.axes} overall={r.overall} n={r.n} />)
    expect(screen.getByText(/Needs 5 valid strokes \(2 so far\)/)).toBeInTheDocument()
    expect(screen.getAllByText('Needs 5')).toHaveLength(6)
  })
  it('says which side the face averages to', () => {
    const r = sessionConsistency(Array.from({ length: 6 }, () => mk({ face_yaw_impact_deg: 0.6 })), setup)
    render(<ConsistencyTable axes={r.axes} overall={r.overall} n={r.n} />)
    expect(screen.getByText('0.6° left')).toBeInTheDocument()
  })
})

describe('TrendSparklines', () => {
  it('shows last value and change per row', () => {
    render(<TrendSparklines labels={['S1', 'S2', 'S3']} rows={[{ key: 'a', label: 'Face', values: [50, 60, 75] }]} />)
    expect(screen.getByText('75')).toBeInTheDocument()
    expect(screen.getByText('Up 25')).toBeInTheDocument()
  })
  it('copes with gaps and a single session', () => {
    const { container } = render(<TrendSparklines labels={['S1']} rows={[{ key: 'a', label: 'Face', values: [null] }]} />)
    expect(screen.getByText('–')).toBeInTheDocument()
    expect(container.querySelector('path')).not.toBeNull()
  })
  it('says so when there is no history', () => {
    render(<TrendSparklines labels={[]} rows={[]} />)
    expect(screen.getByText('No earlier sessions')).toBeInTheDocument()
  })
})

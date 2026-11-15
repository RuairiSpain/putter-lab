import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CupView, FaceGauge, PaceBar, StrokeStrip, TempoBars } from '.'

const cup = { cupDiameterMm: 108, ballDiameterMm: 42.67 }

describe('CupView', () => {
  it('counts start lines that would drop', () => {
    render(<CupView points={[{ id: 'a', missMm: 5, valid: true }, { id: 'b', missMm: 90, valid: true }, { id: 'c', missMm: 1, valid: false }]} {...cup} />)
    expect(screen.getByLabelText(/1 of 3 start lines would drop/)).toBeInTheDocument()
  })
  it('selects a stroke on click', () => {
    const onSelect = vi.fn()
    render(<CupView points={[{ id: 'a', missMm: 5, valid: true }]} onSelect={onSelect} {...cup} />)
    fireEvent.click(screen.getByRole('button', { name: /Stroke a, 5 mm left/ }))
    expect(onSelect).toHaveBeenCalledWith('a')
  })
  it('renders with no points', () => {
    render(<CupView points={[]} {...cup} />)
    expect(screen.getByLabelText(/0 of 0/)).toBeInTheDocument()
  })
  it('keeps off-range markers inside the view', () => {
    const { container } = render(<CupView points={[{ id: 'a', missMm: 900, valid: true }]} {...cup} />)
    const g = container.querySelector('g.pl-dot')!
    const x = Number(/translate\(([-\d.]+)/.exec(g.getAttribute('transform')!)![1])
    expect(Math.abs(x)).toBeLessThanOrEqual(120)
  })
})

describe('FaceGauge', () => {
  it('shows the translated face line', () => {
    render(<FaceGauge valueDeg={-0.9} zoneDeg={0.75} />)
    expect(screen.getByText('Face 0.9° right')).toBeInTheDocument()
  })
  it('handles no value and out-of-range values', () => {
    const { rerender, container } = render(<FaceGauge valueDeg={null} zoneDeg={0.75} />)
    expect(screen.getByText('Waiting for a stroke')).toBeInTheDocument()
    expect(container.querySelector('.pl-gauge-needle')).toBeNull()
    rerender(<FaceGauge valueDeg={50} zoneDeg={0.75} />)
    expect(container.querySelector('.pl-gauge-needle')).not.toBeNull()
  })
})

describe('TempoBars', () => {
  it('flags in-range tempo with a symbol and text', () => {
    render(<TempoBars backMs={640} forwardMs={320} band={[1.8, 2.2]} />)
    expect(screen.getByText(/In the 1.8 to 2.2 range/)).toBeInTheDocument()
    expect(screen.getByText(/✓/)).toBeInTheDocument()
  })
  it('handles missing data', () => {
    render(<TempoBars backMs={null} forwardMs={null} band={[1.8, 2.2]} />)
    expect(screen.getByText('No tempo yet')).toBeInTheDocument()
  })
})

describe('PaceBar', () => {
  it('states long and short in words', () => {
    const { rerender } = render(<PaceBar errorM={0.6} />)
    expect(screen.getByText('Would finish 60 cm long')).toBeInTheDocument()
    rerender(<PaceBar errorM={-2.3} />)
    expect(screen.getByText('Would finish 2.3 m short')).toBeInTheDocument()
  })
})

describe('StrokeStrip', () => {
  const items = [
    { id: 'a', label: '1', status: 'good' as const, missMm: 5 },
    { id: 'b', label: '2', status: 'miss' as const, missMm: -70 },
    { id: 'c', label: '3', status: 'invalid' as const, missMm: 0 },
  ]
  it('uses symbols and arrows, not colour alone', () => {
    render(<StrokeStrip items={items} />)
    expect(screen.getByRole('button', { name: '2, misses' })).toHaveTextContent('✗→')
    expect(screen.getByRole('button', { name: '3, invalid' })).toHaveTextContent('!')
  })
  it('marks and reports selection', () => {
    const onSelect = vi.fn()
    render(<StrokeStrip items={items} selectedId="a" onSelect={onSelect} />)
    expect(screen.getByRole('button', { name: '1, drops' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: '2, misses' }))
    expect(onSelect).toHaveBeenCalledWith('b')
  })
  it('shows an empty state', () => {
    render(<StrokeStrip items={[]} />)
    expect(screen.getByText('No strokes yet')).toBeInTheDocument()
  })
})

import { describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { LabGrid } from './LabGrid'
import { FaceStrips, ImpactView, SideView, StrokeTabs } from './StrokeTabs'
import { labTiles } from '../lib/lab'
import { SwingTracker, type SwingMetrics } from '../lib/swing'
import { simulateSwing, type SwingSimOptions } from '../lib/swingSim'

const swing = (o: SwingSimOptions = {}): SwingMetrics => {
  const t = new SwingTracker()
  let m: SwingMetrics | undefined
  for (const s of simulateSwing({ backCm: 21, followCm: 20, arcDeg: 12, ...o })) for (const e of t.push(s.acc, s.gyro, 1 / 200)) if (e.type === 'end') m = e.m
  return m!
}
const ctx = { faults: [], distanceM: 3, rollM: 3, shape: null, wobbleTolDeg: 1 }

describe('LabGrid', () => {
  it('draws one tile per entry with a light and a value', () => {
    const tiles = labTiles(swing(), ctx)
    render(<LabGrid tiles={tiles} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(tiles.length)
    expect(screen.getByText('Face turn')).toBeInTheDocument()
    expect(screen.getByText('Smooth')).toBeInTheDocument()
    expect(document.querySelectorAll('.pl-lab-dot').length).toBe(tiles.length)
  })
  it('marks an uneven face turn as out', () => {
    render(<LabGrid tiles={labTiles(swing({ wobbleDeg: 3 }), ctx)} />)
    expect(screen.getByText('Uneven')).toBeInTheDocument()
    expect(document.querySelector('[data-id="smooth"]')?.getAttribute('data-state')).toBe('out')
  })
})

describe('swing views', () => {
  it('draws the impact, side and face views with descriptions', () => {
    const m = swing()
    const a = render(<ImpactView m={m} distanceM={3} />)
    expect(screen.getByRole('img', { name: /Impact from above/ })).toBeInTheDocument()
    a.unmount()
    const b = render(<SideView m={m} />)
    expect(screen.getByRole('img', { name: /Stroke from the side/ })).toBeInTheDocument()
    b.unmount()
    render(<FaceStrips trace={m.trace} tol={1} />)
    expect(screen.getByRole('img', { name: /Face angle at each moment\. Smooth/ })).toBeInTheDocument()
    expect(document.querySelectorAll('.pl-fs-tick').length).toBeGreaterThan(20)
  })
  it('colours ticks red where the face turn is uneven', () => {
    render(<FaceStrips trace={swing({ wobbleDeg: 3 }).trace} tol={1} />)
    expect(document.querySelectorAll('.pl-fs-tick[data-band="out"]').length).toBeGreaterThan(0)
  })
  it('switches between the four views', () => {
    render(<StrokeTabs m={swing()} distanceM={3} />)
    expect(screen.getAllByRole('tab')).toHaveLength(4)
    for (const name of ['Impact', 'Side', 'Face', 'Above']) {
      act(() => { fireEvent.click(screen.getByRole('tab', { name })) })
      expect(screen.getByRole('tab', { name }).getAttribute('aria-selected')).toBe('true')
      expect(screen.getByRole('tabpanel').querySelector('svg')).not.toBeNull()
    }
  })
  it('moves between views with the arrow keys', () => {
    render(<StrokeTabs m={swing()} distanceM={3} />)
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1, -1])
    act(() => { fireEvent.keyDown(tabs[0], { key: 'ArrowRight' }) })
    expect(screen.getByRole('tab', { name: 'Impact' }).getAttribute('aria-selected')).toBe('true')
    act(() => { fireEvent.keyDown(screen.getByRole('tab', { name: 'Impact' }), { key: 'ArrowLeft' }) })
    act(() => { fireEvent.keyDown(screen.getByRole('tab', { name: 'Above' }), { key: 'End' }) })
    expect(screen.getByRole('tab', { name: 'Face' }).getAttribute('aria-selected')).toBe('true')
  })
  it('says on line, not 0.0 cm left, when the face is square', () => {
    render(<ImpactView m={swing({ twistDeg: 0, pathDeg: 0 })} distanceM={3} />)
    expect(screen.getByText(/sends the ball on line/)).toBeInTheDocument()
  })
  it('keeps a wild angle inside the picture', () => {
    const m = { ...swing(), pathDeg: 60, twistDeg: -60 }
    const { container } = render(<ImpactView m={m} distanceM={3} />)
    const y0 = Number(container.querySelector('.pl-im-path')!.getAttribute('y1'))
    expect(y0).toBeLessThan(190)
    expect(y0).toBeGreaterThan(0)
  })
})

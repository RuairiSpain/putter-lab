import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import fixture from '../fixtures/demo-session.json'
import type { SessionOut } from '../contract/types'
import { setupImpactRows } from '../layouts/selectors'
import { FaceCurve, OverheadPath, ProfileStrips, SetupImpactCard, TimeSeriesPlot } from '.'

const data = fixture as unknown as SessionOut
const one = data.strokes[11]

describe('TimeSeriesPlot', () => {
  it('draws one path per line and handles a flat signal', () => {
    const t = [0, 1, 2, 3]
    const { container } = render(<TimeSeriesPlot title="X" unit="u" xRangeMs={[0, 3]} lines={[{ t, y: [1, 1, 1, 1] }, { t, y: [0, 1, 2, 3], tone: 'ghost' }]} />)
    expect(container.querySelectorAll('path.pl-line')).toHaveLength(2)
    expect(container.innerHTML).not.toContain('NaN')
    const flat = render(<TimeSeriesPlot title="Flat" unit="u" xRangeMs={[0, 3]} lines={[{ t, y: [2, 2, 2, 2] }]} />)
    expect(flat.container.innerHTML).not.toContain('NaN')
  })
  it('renders with no lines', () => {
    const { container } = render(<TimeSeriesPlot title="E" unit="u" xRangeMs={[0, 1]} lines={[]} />)
    expect(container.innerHTML).not.toContain('NaN')
  })
})

describe('ProfileStrips', () => {
  it('stacks three plots, ghosts the others and shows the caption', () => {
    const { container } = render(<ProfileStrips series={one.series} phases={one.phases} others={data.strokes.slice(0, 4).map((s) => s.series)} caption="Smooth. About your usual" />)
    expect(container.querySelectorAll('svg.pl-plot')).toHaveLength(3)
    expect(container.querySelectorAll('path.pl-line-ghost')).toHaveLength(12)
    expect(screen.getByText('Smooth. About your usual')).toBeInTheDocument()
    expect(container.innerHTML).not.toContain('NaN')
  })
})

describe('FaceCurve', () => {
  it('labels the four moments with signed values', () => {
    render(<FaceCurve t_ms={one.series.t_ms} yaw_deg={one.series.face_yaw_deg} phases={one.phases} />)
    for (const w of ['Set-up', 'Top', 'Impact', 'Finish']) expect(screen.getByText(new RegExp(`^${w} [+-]?\\d`))).toBeInTheDocument()
  })
})

describe('OverheadPath', () => {
  it('draws the ball, a speed-coloured path and both direction lines', () => {
    const { container } = render(<OverheadPath series={one.series} phases={one.phases} faceYawImpactDeg={one.metrics.face_yaw_impact_deg} />)
    expect(container.querySelector('circle.pl-oh-ball')).not.toBeNull()
    expect(container.querySelectorAll('path.pl-oh-seg').length).toBeGreaterThan(20)
    expect(container.querySelector('line.pl-oh-face')).not.toBeNull()
    expect(container.querySelector('line.pl-oh-pathdir')).not.toBeNull()
    expect(container.innerHTML).not.toContain('NaN')
    const m = /Sideways scale ×(\d+)/.exec(container.textContent ?? '')
    expect(m).not.toBeNull()
    expect(Number(m![1])).toBeGreaterThanOrEqual(1)
    expect(Number(m![1])).toBeLessThanOrEqual(25)
  })
  it('keeps the picture short and wide with the automatic scale', () => {
    const { container } = render(<OverheadPath series={one.series} phases={one.phases} faceYawImpactDeg={0} others={data.strokes.slice(0, 11).map((s) => s.series)} />)
    const [, , w, h] = container.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number)
    expect(h / w).toBeLessThan(0.6)
  })
  it('uses an explicit scale when given', () => {
    render(<OverheadPath series={one.series} phases={one.phases} faceYawImpactDeg={0} exaggeration={7} />)
    expect(screen.getByText(/Sideways scale ×7/)).toBeInTheDocument()
  })
  it('works at true scale', () => {
    const { container } = render(<OverheadPath series={one.series} phases={one.phases} faceYawImpactDeg={0} exaggeration={1} />)
    expect(container.innerHTML).not.toContain('NaN')
  })
})

describe('setup vs impact', () => {
  it('rows read the series at impact and agree with the engine metrics', () => {
    for (const s of data.strokes) {
      const rows = setupImpactRows(s, data.setup)
      expect(rows.map((r) => r.key)).toEqual(['yaw', 'loft', 'twist'])
      expect(rows[0].impact).toBeCloseTo(s.metrics.face_yaw_impact_deg, 1)
      expect(rows[1].impact).toBeCloseTo(s.metrics.loft_change_deg, 1)
      expect(rows[2].impact).toBeCloseTo(s.metrics.lie_change_deg, 1)
    }
  })
  it('grades yaw against the zone and respects invalid strokes', () => {
    const base = setupImpactRows(one, data.setup)
    const zone = base[0].zone!
    const mk = (v: number, valid = true) => setupImpactRows({ ...one, valid, series: { ...one.series, face_yaw_deg: one.series.face_yaw_deg.map(() => v) } }, data.setup)[0].tone
    expect(mk(zone * 0.5)).toBe('good')
    expect(mk(zone * 1.2)).toBe('near')
    expect(mk(-zone * 2)).toBe('miss')
    expect(mk(0, false)).toBe('invalid')
  })
  it('card shows symbols with the tone and one line per axis', () => {
    render(<SetupImpactCard rows={setupImpactRows(one, data.setup).map((r, i) => ({ ...r, tone: (['good', 'near', 'neutral'] as const)[i] }))} />)
    expect(screen.getByText('Open or closed')).toBeInTheDocument()
    expect(screen.getByText('Loft')).toBeInTheDocument()
    expect(screen.getByText('Twist')).toBeInTheDocument()
    expect(document.querySelectorAll('.pl-delta-row')).toHaveLength(3)
    expect(screen.getByText(/^✓ /)).toBeInTheDocument()
  })
  it('keeps off-scale values on the track', () => {
    const rows = setupImpactRows(one, data.setup).map((r) => ({ ...r, impact: 50, top: -50 }))
    const { container } = render(<SetupImpactCard rows={rows} />)
    const xs = [...container.querySelectorAll('circle.pl-delta-imp')].map((c) => Number(c.getAttribute('cx')))
    xs.forEach((x) => { expect(x).toBeGreaterThanOrEqual(30); expect(x).toBeLessThanOrEqual(270) })
  })
})

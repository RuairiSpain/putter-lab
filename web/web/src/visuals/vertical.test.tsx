import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { heightScale, liftLine } from '../lib/vertical'
import { VerticalPath } from './index'

const n = 60
const t_ms = Array.from({ length: n }, (_, i) => -400 + i * 8)
const x_mm = t_ms.map((t) => (t < -150 ? (-150 - t) * -0.5 : (t + 150) * 0.6))
const z_mm = x_mm.map((x) => (x * x) / 2600)
const phases = { start_ms: -400, top_ms: -150, impact_ms: 0, end_ms: 80 }

describe('vertical lib', () => {
  it('words the lift', () => {
    expect(liftLine(14.2)).toBe('The head lifts 14 mm at the top of the backswing.')
    expect(liftLine(0.4)).toMatch(/stays level/)
    expect(liftLine(-4)).toMatch(/4 mm below set-up height/)
  })
  it('scales height within limits', () => {
    expect(heightScale(10, 250)).toBe(3); expect(heightScale(0.1, 250)).toBe(30); expect(heightScale(1000, 10)).toBe(1); expect(heightScale(0.5, 5000)).toBe(40)
  })
})

describe('VerticalPath', () => {
  it('states the scale, the accuracy and the lift', () => {
    render(<VerticalPath series={{ t_ms, x_mm, z_mm }} phases={phases} liftTopMm={12} />)
    expect(screen.getByRole('img', { name: /Side view/ })).toBeTruthy()
    expect(screen.getByText(/lifts 12 mm/)).toBeTruthy()
    expect(screen.getByText(/±3 mm/)).toBeTruthy()
  })
  it('draws a flat stroke without errors', () => {
    render(<VerticalPath series={{ t_ms, x_mm, z_mm: z_mm.map(() => 0) }} phases={phases} liftTopMm={0} others={[{ t_ms, x_mm, z_mm }]} />)
    expect(screen.getByText(/stays level/)).toBeTruthy()
  })
})

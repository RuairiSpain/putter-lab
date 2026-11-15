import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { gapLine, handsLine, hasGrip, slowLine, slowTone, steadyLine, styleOf } from '../lib/grip'
import { GripCard } from './index'

describe('grip lib', () => {
  it('classifies the stroke style at the zone edges', () => {
    expect(styleOf(0.1)).toBe('wrist'); expect(styleOf(0.2)).toBe('rock'); expect(styleOf(0.7)).toBe('rock'); expect(styleOf(0.71)).toBe('push')
  })
  it('words the hands line, including a negative ratio and no rotation', () => {
    expect(handsLine(0.35, 8.8)).toBe('Hands travel 35% as far as the head. Shoulder rock. The shaft rotates 8.8°.')
    expect(handsLine(-0.3, 0.4)).toMatch(/^Hands travel 0% .*barely rotates/)
  })
  it('flags slow hands and loose sensors', () => {
    expect(slowTone(3)).toBe('good'); expect(slowTone(10)).toBe('near'); expect(slowTone(16)).toBe('miss')
    expect(slowLine(22)).toMatch(/slowed 22%/); expect(slowLine(0)).toMatch(/kept speeding up/)
    expect(gapLine(0.3)).toMatch(/agree/); expect(gapLine(2)).toMatch(/disagree by 2.0°/)
  })
  it('needs five strokes to judge steadiness', () => {
    expect(steadyLine([0.3, 0.4])).toMatch(/Needs 5/)
    expect(steadyLine([0.35, 0.35, 0.36, 0.35, 0.34])).toMatch(/steady: ratio 0.35/)
    expect(steadyLine([0.2, 0.5, 0.3, 0.6, 0.25])).toMatch(/varies a lot/)
  })
  it('detects a grip stroke', () => {
    expect(hasGrip({ metrics: { handle_head_ratio: 0.3 } })).toBe(true)
    expect(hasGrip({ metrics: {} })).toBe(false)
  })
})

describe('GripCard', () => {
  it('shows the sentence, two rows and the caption', () => {
    render(<GripCard ratio={0.35} others={[0.34, 0.36, 0.35, 0.37]} swingDeg={8.8} lossPct={0} gapDeg={0.3} />)
    expect(screen.getAllByText(/Hands travel 35%/).length).toBeGreaterThan(0)
    expect(screen.getByText(/kept speeding up/)).toBeTruthy()
    expect(screen.getByText(/agree to 0.3°/)).toBeTruthy()
    expect(screen.getByText(/Zone edges are design choices/)).toBeTruthy()
  })
  it('survives off-scale values', () => {
    render(<GripCard ratio={-0.4} others={[1.5]} swingDeg={20} lossPct={30} gapDeg={5} />)
    expect(screen.getByText(/Sensors disagree/)).toBeTruthy()
  })
})

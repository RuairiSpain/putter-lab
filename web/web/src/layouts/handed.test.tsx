import { afterEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render } from '@testing-library/react'
import { StrokeView } from './StrokeView'
import { SideView, StrokeTabs } from './StrokeTabs'
import { SwingTracker, type SwingMetrics } from '../lib/swing'
import { simulateSwing } from '../lib/swingSim'
import { setTuning, resetTuning, tv } from '../settings/tuning'
import { SETTINGS } from '../settings/schema'

const swing = (): SwingMetrics => {
  const t = new SwingTracker()
  let m: SwingMetrics | undefined
  for (const s of simulateSwing({ backCm: 21, followCm: 20, arcDeg: 12 })) for (const e of t.push(s.acc, s.gyro, 1 / 200)) if (e.type === 'end') m = e.m
  return m!
}
const xs = (el: Element | null) => (el?.getAttribute('points') ?? '').trim().split(/\s+/).map((p) => Number(p.split(',')[0]))
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
const hand = (left: boolean) => setTuning({ leftHanded: left ? 1 : 0 })
afterEach(() => resetTuning())

describe('handedness', () => {
  it('defaults to right-handed', () => {
    expect(SETTINGS.find((s) => s.key === 'leftHanded')?.default).toBe(0)
    expect(tv('leftHanded')).toBe(0)
  })
  const ys = (el: Element | null) => (el?.getAttribute('points') ?? '').trim().split(/\s+/).map((p) => Number(p.split(',')[1]))
  const top = (left: boolean) => {
    if (left) hand(true)
    const m = swing()
    const { container } = render(<StrokeView trace={m.trace} topTwistDeg={m.topTwistDeg} twistDeg={m.twistDeg} backS={m.backS} fwdS={m.fwdS} />)
    return container
  }
  it('right-handed from above: target on the left, back swing right, forward swing left, arc below the line', () => {
    const c = top(false)
    const ball = Number(c.querySelector('.pl-st-ball')!.getAttribute('cx'))
    const line = Number(c.querySelector('.pl-st-target')!.getAttribute('y1'))
    expect(mean(xs(c.querySelector('.pl-st-back')))).toBeGreaterThan(ball)
    expect(mean(xs(c.querySelector('.pl-st-follow')))).toBeLessThan(ball)
    expect(mean(ys(c.querySelector('.pl-st-back')))).toBeGreaterThan(line)
    expect(c.textContent).toContain('← hole')
  })
  it('left-handed from above: same target side and swing direction, arc above the line', () => {
    const c = top(true)
    const ball = Number(c.querySelector('.pl-st-ball')!.getAttribute('cx'))
    const line = Number(c.querySelector('.pl-st-target')!.getAttribute('y1'))
    expect(mean(xs(c.querySelector('.pl-st-back')))).toBeGreaterThan(ball)
    expect(mean(xs(c.querySelector('.pl-st-follow')))).toBeLessThan(ball)
    expect(mean(ys(c.querySelector('.pl-st-back')))).toBeLessThan(line)
    expect(c.textContent).toContain('← hole')
  })
  it('side view has the back swing on the right for both hands', () => {
    const m = swing()
    const r = render(<SideView m={m} />)
    expect(mean(xs(r.container.querySelector('.pl-st-back')))).toBeGreaterThan(170)
    r.unmount(); hand(true)
    const l = render(<SideView m={m} />)
    expect(mean(xs(l.container.querySelector('.pl-st-back')))).toBeGreaterThan(170)
  })
  it('impact view flips vertically with hand and keeps the target on the left', () => {
    const m = swing()
    const a = render(<StrokeTabs m={m} distanceM={2} />)
    act(() => { fireEvent.click(a.getByRole('tab', { name: 'Impact' })) })
    expect(a.container.querySelector('[data-hand="right"]')).not.toBeNull()
    a.unmount(); hand(true)
    const b = render(<StrokeTabs m={m} distanceM={2} />)
    act(() => { fireEvent.click(b.getByRole('tab', { name: 'Impact' })) })
    expect(b.container.querySelector('[data-hand="left"]')).not.toBeNull()
  })
})

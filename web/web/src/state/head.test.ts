import { act } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { reference, useAlign } from './alignStore'
import { useHead } from './headStore'

beforeEach(() => { act(() => { useHead.getState().clear(); useAlign.getState().reset(); reference.clear() }) })

describe('head sensor and the tap reference', () => {
  it('takes the reference from the head yaw at the tap, then reports position', () => {
    act(() => { useAlign.setState({ phase: 'aligning', tap: 'waiting' }) })
    act(() => { useHead.getState().simStill(1); useHead.getState().simTurn(4, 0.4, 1) })
    const yawAtTap = useHead.getState().yawDeg
    act(() => { useAlign.getState().simulateTap() })
    expect(reference.captured).toBe(true)
    expect(reference.delta(yawAtTap)).toBeCloseTo(0, 5)
    act(() => { useHead.getState().simTurn(-0.2, 0.2, 1) })
    expect(Math.abs(useHead.getState().delta ?? 99)).toBeLessThan(0.3)
    expect(useHead.getState().band).toBe('good')
  })
  it('shows out of position when the face is turned away', () => {
    act(() => { useAlign.setState({ phase: 'aligning', tap: 'waiting' }) })
    act(() => { useHead.getState().simStill(1); useAlign.getState().simulateTap() })
    act(() => { useHead.getState().simTurn(3, 0.4, 1) })
    expect(useHead.getState().delta).toBeGreaterThan(2.5)
    expect(useHead.getState().band).toBe('out')
  })
})

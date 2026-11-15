import { beforeEach, describe, expect, it } from 'vitest'
import { useSettings } from '../settings/store'
import { overall, strokeChecks } from './readiness'

const s = (valid = true, flags: { code: string; level: string }[] = [], grip = false) =>
  ({ valid, flags, metrics: grip ? { handle_head_ratio: 0.3 } : {} }) as never

beforeEach(() => { window.localStorage.clear(); useSettings.getState().resetAll() })

describe('strokeChecks', () => {
  it('waits when there are no strokes', () => {
    expect(strokeChecks([])[0].level).toBe('pending')
  })
  it('counts progress towards the stroke minimum', () => {
    expect(strokeChecks([s(), s()])[0].detail).toMatch(/2 of 5/)
    expect(strokeChecks(Array(5).fill(s()))[0].level).toBe('pass')
  })
  it('grades the accepted share', () => {
    const lv = (valid: number, n: number) => strokeChecks(Array.from({ length: n }, (_, i) => s(i < valid)))[1].level
    expect(lv(5, 5)).toBe('pass')
    expect(lv(3, 5)).toBe('warn')
    expect(lv(1, 5)).toBe('fail')
  })
  it('flags a loose grip sensor only when grip data exists', () => {
    expect(strokeChecks(Array(5).fill(s())).find((c) => c.id === 'grip')).toBeUndefined()
    const loose = strokeChecks([...Array(3).fill(s(true, [{ code: 'grip_rigid', level: 'warn' }], true)), s(true, [], true), s(true, [], true)])
    expect(loose.find((c) => c.id === 'grip')?.level).toBe('fail')
  })
  it('reports error flags and rolls up the worst level', () => {
    const c = strokeChecks(Array(5).fill(s(true, [{ code: 'x', level: 'error' }])))
    expect(c.find((x) => x.id === 'errors')?.level).toBe('fail')
    expect(overall(c)).toBe('fail')
    expect(overall([{ level: 'pass' }, { level: 'pending' }])).toBe('pending')
  })
  it('follows the strokes-needed setting', () => {
    useSettings.getState().set('minStrokes', 8)
    expect(strokeChecks(Array(5).fill(s()))[0].level).toBe('pending')
  })
})

import { describe, expect, it } from 'vitest'
import { extent, indexAt, linePath, median, niceTicks, valueAt } from './series'
import { loftLine, smoothLine, turnLine, twistLine } from './translate'

describe('series helpers', () => {
  const t = [-30, -20, -10, 0, 10]
  it('finds the nearest sample', () => {
    expect(indexAt(t, 0)).toBe(3)
    expect(indexAt(t, -14)).toBe(2)
    expect(indexAt(t, -16)).toBe(1)
    expect(indexAt(t, -100)).toBe(0)
    expect(indexAt(t, 100)).toBe(4)
    expect(valueAt(t, [5, 6, 7, 8, 9], 1)).toBe(8)
  })
  it('extent, median', () => {
    expect(extent([3, -1, 7])).toEqual([-1, 7])
    expect(median([5, 1, 3])).toBe(3)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBe(0)
  })
  it('niceTicks gives round steps inside the range', () => {
    const k = niceTicks(-980, 440, 6)
    expect(k.every((v) => v >= -980 && v <= 440)).toBe(true)
    expect(k.length).toBeLessThanOrEqual(7)
    expect(k).toContain(0)
    expect(niceTicks(0, 0)).toEqual([0])
  })
  it('linePath starts with M and respects stride', () => {
    const d = linePath([0, 1, 2, 3], [0, 1, 2, 3], (v) => v, (v) => v, 2)
    expect(d).toBe('M0.0 0.0L2.0 2.0')
  })
})

describe('translation of the new axes', () => {
  it('face turn, loft and twist, with the data sign convention', () => {
    expect(turnLine(0.6)).toBe('Turned 0.6° left since set-up')
    expect(turnLine(-0.6)).toBe('Turned 0.6° right since set-up')
    expect(turnLine(0)).toBe('Back to the set-up angle')
    expect(loftLine(0.8, 4.3)).toBe('Added 0.8° of loft. Dynamic loft 4.3°')
    expect(loftLine(-0.5, 3.0)).toBe('Removed 0.5° of loft. Dynamic loft 3.0°')
    expect(twistLine(1.2)).toBe('Left side 1.2° higher than at set-up')
    expect(twistLine(-1.2)).toBe('Right side 1.2° higher than at set-up')
    expect(twistLine(0)).toBe('No twist')
  })
  it('smoothness is relative to the player and flags stutter first', () => {
    expect(smoothLine(8, 8, 1)).toBe('Smooth. About your usual')
    expect(smoothLine(6, 8, 1)).toBe('Smoother than usual (25% less jerk)')
    expect(smoothLine(10, 8, 1)).toBe('Jerkier than usual (25% more jerk)')
    expect(smoothLine(8, 8, 2)).toContain('Stutter')
    expect(smoothLine(8, 0, 1)).toContain('more strokes')
  })
})

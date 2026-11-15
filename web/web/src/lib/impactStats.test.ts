import { describe, expect, it } from 'vitest'

import { faceWords, rotationWords } from './impactStats'
describe('open and closed', () => {
  it('left of the target is closed for a right-hander and open for a left-hander', () => {
    expect(faceWords(1.2)).toBe('1.2° closed')
    expect(faceWords(-1.2)).toBe('1.2° open')
    expect(faceWords(1.2, true)).toBe('1.2° open')
    expect(faceWords(-1.2, true)).toBe('1.2° closed')
    expect(faceWords(0.01)).toBe('square')
  })
  it('words a turning face', () => {
    expect(rotationWords(20)).toBe('closing')
    expect(rotationWords(-20)).toBe('opening')
    expect(rotationWords(20, true)).toBe('opening')
    expect(rotationWords(0.4)).toBe('')
  })
})

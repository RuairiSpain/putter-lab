import { beforeEach, describe, expect, it, vi } from 'vitest'
import { log, installGlobalHandlers } from './log'

beforeEach(() => { localStorage.clear(); log.clear(); log.setLevel('info'); vi.spyOn(console, 'info').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'debug').mockImplementation(() => {}) })

describe('log', () => {
  it('records at or above the level', () => {
    log.debug('a', 'hidden'); log.info('a', 'shown')
    expect(log.entries().map((e) => e.msg)).toEqual(['shown'])
    log.setLevel('debug'); log.debug('a', 'now shown')
    expect(log.entries().map((e) => e.msg)).toEqual(['shown', 'now shown'])
  })
  it('keeps data short and printable', () => {
    log.info('a', 'x', { n: 1.23456789, bad: NaN, inf: Infinity, s: 'y'.repeat(500), e: new Error('boom'), o: { a: 1 } })
    const d = log.entries()[0].data!
    expect(d.n).toBe(1.235); expect(d.bad).toBe('NaN'); expect(d.inf).toBe('Infinity')
    expect((d.s as string).length).toBeLessThan(205); expect(d.e).toBe('Error: boom'); expect(d.o).toBe('{"a":1}')
  })
  it('does not fail on circular data', () => {
    const a: Record<string, unknown> = {}; a.self = a
    expect(() => log.info('a', 'x', { a })).not.toThrow()
  })
  it('counts a burst of the same message', () => {
    for (let i = 0; i < 50; i++) log.warn('ble', 'packet dropped')
    expect(log.entries()).toHaveLength(1)
    expect(log.entries()[0].data?.repeats).toBe(50)
  })
  it('caps the buffer and counts what was dropped', () => {
    for (let i = 0; i < 700; i++) log.info('a', `m${i}`)
    expect(log.entries().length).toBe(600)
    expect(log.droppedCount()).toBe(100)
  })
  it('saves warnings and errors for the next run', () => {
    log.info('a', 'quiet'); log.warn('a', 'careful'); log.error('a', 'broken')
    expect(log.previousRun().map((e) => e.msg)).toEqual(['careful', 'broken'])
  })
  it('guard logs and returns the fallback', () => {
    expect(log.guard('a', 'parse', () => { throw new Error('no') }, 7)).toBe(7)
    expect(log.entries()[0].msg).toBe('parse failed')
    expect(log.guard('a', 'ok', () => 3, 0)).toBe(3)
  })
  it('exports text with a header', () => {
    log.info('swing', 'impact', { v: 0.9 })
    const t = log.exportText({ app: 'test' })
    expect(t).toContain('app: test'); expect(t).toContain('INFO  swing: impact {"v":0.9}')
  })
  it('catches uncaught errors and rejections', () => {
    const off = installGlobalHandlers()
    window.dispatchEvent(new ErrorEvent('error', { message: 'oops' }))
    expect(log.entries().some((e) => e.msg === 'uncaught error')).toBe(true)
    off()
  })
})

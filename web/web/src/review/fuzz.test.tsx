import { afterEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render } from '@testing-library/react'
import { StrokeTabs } from '../layouts/StrokeTabs'
import { LabGrid } from '../layouts/LabGrid'
import { labTiles } from '../lib/lab'
import { SwingTracker, type SwingMetrics } from '../lib/swing'
import { simulateSwing } from '../lib/swingSim'
import { resetTuning, setTuning } from '../settings/tuning'

const rnd = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
afterEach(() => resetTuning())

describe('fuzz the swing to screen path', () => {
  it('never throws and never draws NaN', () => {
    const r = rnd(7)
    const u = (a: number, b: number) => a + (b - a) * r()
    let ended = 0, ignored = 0
    const bad: string[] = []
    for (let n = 0; n < 120; n++) {
      const o = { backCm: u(3, 40), followCm: u(3, 40), backS: u(0.3, 2), fwdS: u(0.15, 1), arcDeg: u(0, 30), twistDeg: u(-8, 8), pathDeg: u(-8, 8), wobbleDeg: r() < 0.3 ? u(0, 5) : 0, bounceCm: r() < 0.3 ? u(0, 5) : 0, noise: r() < 0.7, gyroBiasDps: u(0, 1.5), seed: n + 1 }
      const t = new SwingTracker()
      let m: SwingMetrics | undefined
      try {
        for (const s of simulateSwing(o)) for (const e of t.push(s.acc, s.gyro, 1 / 200)) { if (e.type === 'end') m = e.m; if (e.type === 'ignored') ignored++ }
      } catch (e) { bad.push(`tracker threw ${(e as Error).message} ${JSON.stringify(o)}`); continue }
      if (!m) continue
      ended++
      for (const left of [0, 1]) {
        setTuning({ leftHanded: left })
        try {
          const tiles = labTiles(m, { faults: [], distanceM: 2, rollM: 2, shape: null, wobbleTolDeg: 1 })
          const a = render(<LabGrid tiles={tiles} />)
          if (/NaN|Infinity|undefined/.test(a.container.innerHTML)) bad.push(`LabGrid NaN ${JSON.stringify(o)}`)
          a.unmount()
          const b = render(<StrokeTabs m={m} distanceM={2} />)
          for (const name of ['Above', 'Impact', 'Side', 'Face']) {
            act(() => { fireEvent.click(b.getByRole('tab', { name })) })
            if (/NaN|Infinity|undefined/.test(b.container.innerHTML)) bad.push(`${name} NaN left=${left} ${JSON.stringify(o)}`)
          }
          b.unmount()
        } catch (e) { bad.push(`render threw ${(e as Error).message} ${JSON.stringify(o)}`) }
      }
    }
    expect(ended).toBeGreaterThan(40)
    expect(bad.slice(0, 5)).toEqual([])
  }, 120000)
})

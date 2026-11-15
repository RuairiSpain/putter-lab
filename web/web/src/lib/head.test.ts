import { describe, expect, it } from 'vitest'
import { HeadTracker } from './headYaw'

const DT = 1 / 200
/** A sensor sitting level with a gyro bias. Turns about the vertical axis by `turnDeg` over `turnS` seconds. */
function run(opts: { still1: number; turnDeg: number; turnS: number; still2: number; bias?: [number, number, number]; tiltDeg?: number }) {
  const t = new HeadTracker()
  const bias = opts.bias ?? [0, 0, 0]
  const tilt = ((opts.tiltDeg ?? 0) * Math.PI) / 180
  // Sensor X is the face normal and Z is up. A tilt of the sensor about Y moves gravity into X.
  const acc: [number, number, number] = [Math.sin(tilt), 0, Math.cos(tilt)]
  const out: { y: number; still: boolean }[] = []
  const step = (rate: number) => { const s = t.push(acc, [bias[0], bias[1], rate + bias[2]], DT); out.push({ y: s.yawDeg, still: s.still }) }
  for (let i = 0; i < opts.still1 / DT; i++) step(0)
  const n = Math.round(opts.turnS / DT)
  for (let i = 0; i < n; i++) step(opts.turnDeg / opts.turnS)
  for (let i = 0; i < opts.still2 / DT; i++) step(0)
  return out
}
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180

describe('HeadTracker', () => {
  it('measures a turn about the vertical axis', () => {
    const o = run({ still1: 1, turnDeg: 12, turnS: 0.5, still2: 1 })
    const start = o[Math.round(0.9 / DT)].y
    const end = o[o.length - 1].y
    expect(wrap(end - start)).toBeCloseTo(12, 0)
  })
  it('turns left as positive', () => {
    const o = run({ still1: 1, turnDeg: -7, turnS: 0.4, still2: 1 })
    expect(wrap(o[o.length - 1].y - o[Math.round(0.9 / DT)].y)).toBeLessThan(-6)
  })
  it('learns the gyro bias while still, so the angle does not creep', () => {
    const o = run({ still1: 1, turnDeg: 0, turnS: 0.01, still2: 30, bias: [0.2, -0.3, 0.4] })
    const drift = Math.abs(wrap(o[o.length - 1].y - o[Math.round(1 / DT)].y))
    expect(drift).toBeLessThan(0.1)
  })
  it('reports still and moving', () => {
    const o = run({ still1: 1, turnDeg: 20, turnS: 0.5, still2: 1 })
    expect(o[Math.round(0.5 / DT)].still).toBe(true)
    expect(o[Math.round(1.25 / DT)].still).toBe(false)
    expect(o[o.length - 1].still).toBe(true)
  })
  it('keeps yaw steady when the sensor sits tilted', () => {
    const o = run({ still1: 1, turnDeg: 0, turnS: 0.01, still2: 3, tiltDeg: 8 })
    expect(Math.abs(wrap(o[o.length - 1].y - o[Math.round(1 / DT)].y))).toBeLessThan(0.1)
  })
  it('is not ready until the sensor has been still', () => {
    const t = new HeadTracker()
    expect(t.push([0, 0, 1], [0, 0, 100], DT).ready).toBe(false)
  })
})

describe('HeadTracker tilt correction', () => {
  it('pulls a wrong tilt towards gravity and does not run away', () => {
    const t = new HeadTracker()
    for (let i = 0; i < 400; i++) t.push([0, 0, 1], [0, 0, 0], DT)
    // The sensor is now tipped 5 degrees. Gravity moves into X.
    const tip: [number, number, number] = [Math.sin(0.0873), 0, Math.cos(0.0873)]
    for (let i = 0; i < 2000; i++) t.push(tip, [0, 0, 0], DT)
    const up = t.worldAcc(tip)
    expect(Math.hypot(up[0], up[1], up[2])).toBeLessThan(0.05)
  })
})

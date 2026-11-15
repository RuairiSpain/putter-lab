import { describe, expect, it } from 'vitest'
import { gen, track } from './physicsHarness'

const impact = (s: Parameters<typeof track>[0]) => (track(s).find((e) => e.type === 'impact') as { m: { impactMs: number; backCm: number } } | undefined)?.m

describe('physics review: slow smooth strokes', () => {
  const cases: [string, object][] = [
    ['15 cm in 0.7 s', {}],
    ['10 cm in 0.9 s', { B: 0.1, tb: 0.9, T: 0.9, F: 0.1 }],
    ['8 cm in 1.0 s', { B: 0.08, tb: 1.0, T: 1.0, F: 0.08 }],
  ]
  for (const [name, o] of cases) {
    it(`${name}: impact speed within 4% of the truth`, () => {
      const g = gen({ shm: false, accNoiseG: 0.005, gyroNoiseDps: 0.1, pitchDegAtBack: 4, ...o })
      const m = impact(g.samples)
      expect(m).toBeDefined()
      expect(Math.abs(m!.impactMs / g.truth.impactMs - 1)).toBeLessThan(0.04)
    })
  }
})

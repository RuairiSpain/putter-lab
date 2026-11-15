import { describe, expect, it } from 'vitest'
import faulty from '../fixtures/faulty.json'
import { analyseCapture, type Capture } from './analyse'
import { defaultConfig } from './config'

interface Case { name: string; capture: Capture; expected: { valid: boolean; codes: string[]; metrics: Record<string, number> } }

describe('BLE faults: the TypeScript timebase agrees with Python', () => {
  for (const c of faulty as unknown as Case[]) {
    it(c.name, () => {
      const r = analyseCapture(c.capture, defaultConfig({ distanceM: 2, sensorToFaceM: c.capture.sensorToFaceM }))
      expect(Boolean(r.quality.valid)).toBe(c.expected.valid)
      expect(r.flags.map((f) => f.code).sort()).toEqual(c.expected.codes)
      if (c.expected.valid) {
        expect(Math.abs(r.metrics.face_yaw_impact_deg - c.expected.metrics.face_yaw_impact_deg)).toBeLessThan(0.03)
        expect(Math.abs(r.metrics.path_angle_impact_deg - c.expected.metrics.path_angle_impact_deg)).toBeLessThan(0.03)
        expect(Math.abs(r.metrics.impact_speed_m_s - c.expected.metrics.impact_speed_m_s)).toBeLessThan(0.01)
        expect(Math.abs(r.metrics.tempo_ratio - c.expected.metrics.tempo_ratio)).toBeLessThan(0.03)
      }
    })
  }
})

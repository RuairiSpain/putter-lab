/** Every tunable lives here. Mirrors putterlab/config.py. */
export const G = 9.80665
export const FT = 0.3048
export const CUP_DIAMETER_M = 0.108
export const BALL_DIAMETER_M = 0.04267

export interface Config {
  rateHz: number
  kp: number
  useLeverArm: boolean
  robustTime: boolean
  putter: { staticLoftDeg: number; sensorToFaceM: [number, number, number] }
  green: { stimpFt: number; releaseSpeedMs: number }
  shot: { distanceM: number; impactRatio: number; faceWeight: number }
  detect: { stillGyroDps: number; stillAccG: number; minStillS: number; onsetPadS: number; endStillS: number; endGyroDps: number; endAccMs2: number }
  bands: { tempo: [number, number]; dynamicLoftDeg: [number, number]; decelAtImpactMs2: number; paceToleranceM: number; gripGapWarnDeg: number; handleLossWarnPct: number }
}

export function defaultConfig(over: { distanceM?: number; stimpFt?: number; sensorToFaceM?: [number, number, number] } = {}): Config {
  return {
    rateHz: 200, kp: 0, useLeverArm: true, robustTime: true,
    putter: { staticLoftDeg: 3.5, sensorToFaceM: over.sensorToFaceM ?? [0.08, 0, 0] },
    green: { stimpFt: over.stimpFt ?? 10, releaseSpeedMs: 1.95 },
    shot: { distanceM: over.distanceM ?? 3, impactRatio: 1.65, faceWeight: 0.83 },
    detect: { stillGyroDps: 4, stillAccG: 0.04, minStillS: 0.5, onsetPadS: 0.05, endStillS: 0.2, endGyroDps: 4, endAccMs2: 0.35 },
    bands: { tempo: [1.8, 2.2], dynamicLoftDeg: [3, 4], decelAtImpactMs2: -0.5, paceToleranceM: 0.5, gripGapWarnDeg: 1.5, handleLossWarnPct: 15 },
  }
}

/** Returns a copy of cfg with the overrides applied. Unknown names throw, so a typo cannot pass silently. */
export function applyOverrides(cfg: Config, over: Record<string, unknown> | undefined): Config {
  const out = structuredClone(cfg) as unknown as Record<string, unknown>
  const walk = (target: Record<string, unknown>, o: Record<string, unknown>, path: string) => {
    for (const [k, v] of Object.entries(o)) {
      const here = path ? `${path}.${k}` : k
      if (!(k in target)) throw new Error(`Unknown setting: ${here}`)
      const cur = target[k]
      if (Array.isArray(cur)) {
        if (!Array.isArray(v) || v.length !== cur.length || v.some((x) => typeof x !== 'number')) throw new Error(`Bad value for ${here}`)
        target[k] = [...v]
      } else if (cur && typeof cur === 'object') {
        if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`Bad value for ${here}`)
        walk(cur as Record<string, unknown>, v as Record<string, unknown>, here)
      } else if (typeof cur === 'boolean') {
        if (typeof v !== 'boolean') throw new Error(`Bad value for ${here}`)
        target[k] = v
      } else {
        if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Bad value for ${here}`)
        target[k] = v
      }
    }
  }
  walk(out, over ?? {}, '')
  return out as unknown as Config
}

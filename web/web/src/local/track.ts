import type { Phases } from './phases'

export interface Track {
  t: number[]
  pos: number[][]
  vel: number[][]
  yaw: number[]
  pitch: number[]
  roll: number[]
  aWorld: number[][]
  phases: Phases
  quality: Record<string, number | boolean>
}

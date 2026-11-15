/** The putter's face angle against the angle it had at the tap. Yaw only. Position does not matter. */
import { tv } from '../settings/tuning'

export type Band = 'good' | 'near' | 'out'

const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180

export class AlignReference {
  private ref: number | null = null
  private stillSince: number | null = null

  get captured(): boolean { return this.ref !== null }

  /** Record the head yaw (degrees) at the tap. That angle is square to the start line. */
  capture(yawDeg: number): void {
    this.ref = yawDeg
    this.stillSince = null
  }

  clear(): void { this.ref = null; this.stillSince = null }

  /** Signed angle from the reference. Positive is turned left. Null before the tap. */
  delta(yawDeg: number): number | null {
    return this.ref == null ? null : wrap(yawDeg - this.ref)
  }

  /** Band for the flash. Needs the putter still for a moment inside the angle. */
  check(yawDeg: number, t: number, still: boolean): { delta: number | null; band: Band } {
    const d = this.delta(yawDeg)
    if (d == null) return { delta: null, band: 'out' }
    const a = Math.abs(d)
    const inside = a <= tv('alignTolDeg')
    if (!inside || !still) this.stillSince = null
    else if (this.stillSince == null) this.stillSince = t
    const held = this.stillSince != null && t - this.stillSince >= tv('alignStillS')
    if (!held) return { delta: d, band: 'out' }
    return { delta: d, band: a <= tv('alignGoodDeg') ? 'good' : 'near' }
  }
}

import { tv } from '../settings/tuning'

/** True when the player putts left-handed. Right-handed is the default. */
export const isLeftHanded = (): boolean => tv('leftHanded') >= 0.5

/**
 * How the views from above are laid out. The target and hole are on the left for both hands, so the backswing moves
 * right and the forward swing moves left for everyone. Hand only changes which side of the target line the arc bows to:
 * a right-hander's arc bows below the line, a left-hander's above it.
 */
export interface TopLayout { flipX: true; flipY: boolean }
export const topLayout = (leftHanded: boolean): TopLayout => ({ flipX: true, flipY: leftHanded })

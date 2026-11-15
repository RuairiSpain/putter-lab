/** The phone's own motion sensors, through the browser or the webview. Not yet tried on a real phone. */
import type { MotionSample } from './alignFlow'

export const motionAvailable = (): boolean => typeof window !== 'undefined' && 'DeviceMotionEvent' in window

/**
 * Starts listening. iOS asks for permission and reports gravity with the opposite sign to Android, so the sign is
 * flipped there to match the W3C convention used by the rest of the code (face up reads +g on z).
 */
export async function startPhoneMotion(onSample: (s: MotionSample) => void): Promise<() => void> {
  const DM = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent
  if (DM?.requestPermission) {
    const r = await DM.requestPermission()
    if (r !== 'granted') throw new Error('Motion access was refused.')
  }
  const flip = /iPhone|iPad|iPod/.test(navigator.userAgent) ? -1 : 1
  const t0 = performance.now()
  const h = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity
    const r = e.rotationRate
    if (!a || a.x == null || a.y == null || a.z == null) return
    onSample({
      t: (performance.now() - t0) / 1000,
      acc: [flip * a.x, flip * a.y, flip * a.z],
      gyro: [r?.beta ?? 0, r?.gamma ?? 0, r?.alpha ?? 0],
    })
  }
  window.addEventListener('devicemotion', h)
  return () => window.removeEventListener('devicemotion', h)
}

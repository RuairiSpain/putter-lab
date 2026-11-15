/** A BLE link to one sensor. Implementations: Web Bluetooth, Capacitor, and a simulated one for tests. */
export interface BleLink {
  readonly label: string
  /** Subscribe to notifications. The handler gets the raw bytes of each notification. `onLost` is called if the sensor drops out. */
  start(onData: (bytes: Uint8Array) => void, onLost?: (why: string) => void): Promise<void>
  stop(): Promise<void>
  /** Write a command to the sensor, if the link supports it. */
  write?(bytes: Uint8Array): Promise<void>
}

export type Clock = () => number
/** Seconds on a monotonic clock. */
export const monotonicSeconds: Clock = () => performance.now() / 1000

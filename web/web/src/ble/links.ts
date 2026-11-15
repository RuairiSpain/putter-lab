import type { BleLink } from './transport'
import { log } from '../lib/log'
import { NOTIFY_CHAR, NOTIFY_SERVICE, SCAN_PREFIXES, setupCommands, WRITE_CHAR } from './witmotion'

// ---------------------------------------------------------------- Web Bluetooth (desktop Chrome, Chrome on Android)
interface WbChar { value?: DataView; startNotifications(): Promise<WbChar>; stopNotifications(): Promise<WbChar>; writeValueWithoutResponse?(v: BufferSource): Promise<void>; addEventListener(t: string, f: (e: Event) => void): void; removeEventListener(t: string, f: (e: Event) => void): void }
interface WbServer { connected: boolean; disconnect(): void; getPrimaryService(u: string): Promise<{ getCharacteristic(u: string): Promise<WbChar> }> }
interface WbDevice { name?: string; gatt?: { connect(): Promise<WbServer> }; addEventListener?(t: string, f: (e: Event) => void): void; removeEventListener?(t: string, f: (e: Event) => void): void }
interface WbNav { bluetooth?: { requestDevice(o: unknown): Promise<WbDevice> } }

export const webBluetoothAvailable = (): boolean => typeof navigator !== 'undefined' && !!(navigator as unknown as WbNav).bluetooth

/** Must be created from a user gesture, because the browser shows its own device picker. */
export async function pickWebBluetooth(label: string, configure = false): Promise<BleLink> {
  const nav = navigator as unknown as WbNav
  if (!nav.bluetooth) throw new Error('Web Bluetooth is not available in this browser')
  const device = await nav.bluetooth.requestDevice({ filters: SCAN_PREFIXES.map((namePrefix) => ({ namePrefix })), optionalServices: [NOTIFY_SERVICE] })
  let server: WbServer | undefined
  let ch: WbChar | undefined
  let handler: ((e: Event) => void) | undefined
  let lost: ((e: Event) => void) | undefined
  return {
    label: `${label} (${device.name ?? 'sensor'})`,
    async start(onData, onLost) {
      if (!device.gatt) throw new Error('This sensor has no Bluetooth service.')
      lost = () => { log.warn('ble', 'sensor disconnected', { label }); onLost?.('The sensor disconnected.') }
      device.addEventListener?.('gattserverdisconnected', lost)
      server = await device.gatt.connect()
      const svc = await server.getPrimaryService(NOTIFY_SERVICE)
      ch = await svc.getCharacteristic(NOTIFY_CHAR)
      if (configure) {
        // Setting the rate is best effort. Some models lack the write characteristic. The rate meter catches a wrong rate.
        try {
          const w = await svc.getCharacteristic(WRITE_CHAR)
          for (const c of setupCommands()) await w.writeValueWithoutResponse?.(c as BufferSource)
        } catch (e) { log.warn('ble', 'sensor setup write failed', { err: e instanceof Error ? e : String(e) }) }
      }
      handler = (e) => {
        const v = (e.target as unknown as WbChar).value!
        onData(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)))
      }
      ch.addEventListener('characteristicvaluechanged', handler)
      await ch.startNotifications()
    },
    async stop() {
      if (lost) device.removeEventListener?.('gattserverdisconnected', lost)
      if (ch && handler) ch.removeEventListener('characteristicvaluechanged', handler)
      try { await ch?.stopNotifications() } catch { /* already gone */ }
      try { server?.disconnect() } catch { /* already gone */ }
    },
  }
}

// ---------------------------------------------------------------- Capacitor (native iOS and Android)
/** The parts of @capacitor-community/bluetooth-le's BleClient this app uses. Not run against real hardware yet. */
export interface BleClientLike {
  initialize(): Promise<void>
  requestDevice(o: { namePrefix?: string; services?: string[]; optionalServices?: string[] }): Promise<{ deviceId: string; name?: string }>
  connect(deviceId: string, onDisconnect?: (id: string) => void): Promise<void>
  disconnect(deviceId: string): Promise<void>
  startNotifications(deviceId: string, service: string, characteristic: string, cb: (v: DataView) => void): Promise<void>
  stopNotifications(deviceId: string, service: string, characteristic: string): Promise<void>
  writeWithoutResponse?(deviceId: string, service: string, characteristic: string, v: DataView): Promise<void>
}

let nativeClient: BleClientLike | undefined
/** The Capacitor shell calls this once at start-up with the plugin's BleClient. */
export const registerBleClient = (c: BleClientLike): void => { nativeClient = c }
export const nativeBleAvailable = (): boolean => !!nativeClient

export async function pickNative(label: string, configure = false): Promise<BleLink> {
  const c = nativeClient
  if (!c) throw new Error('No native BLE client registered')
  await c.initialize()
  const dev = await c.requestDevice({ namePrefix: SCAN_PREFIXES[0], optionalServices: [NOTIFY_SERVICE] })
  return {
    label: `${label} (${dev.name ?? dev.deviceId})`,
    async start(onData, onLost) {
      await c.connect(dev.deviceId, () => { log.warn('ble', 'sensor disconnected', { label }); onLost?.('The sensor disconnected.') })
      if (configure && c.writeWithoutResponse) {
        try {
          for (const cmd of setupCommands()) await c.writeWithoutResponse(dev.deviceId, NOTIFY_SERVICE, WRITE_CHAR, new DataView(cmd.buffer as ArrayBuffer))
        } catch (e) { log.warn('ble', 'sensor setup write failed', { err: e instanceof Error ? e : String(e) }) }
      }
      await c.startNotifications(dev.deviceId, NOTIFY_SERVICE, NOTIFY_CHAR, (v) => onData(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength))))
    },
    async stop() {
      try { await c.stopNotifications(dev.deviceId, NOTIFY_SERVICE, NOTIFY_CHAR) } catch { /* already gone */ }
      try { await c.disconnect(dev.deviceId) } catch { /* already gone */ }
    },
  }
}

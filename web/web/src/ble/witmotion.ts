/** WitMotion BLE 5.0 packet parser and constants. Mirrors putterlab/protocol.py. Verify the UUIDs for your model. */
export const ACC_SCALE = 16 / 32768
export const GYR_SCALE = 2000 / 32768
export const ANG_SCALE = 180 / 32768
export const PACKET_LEN = 20
export const NOTIFY_SERVICE = '0000ffe5-0000-1000-8000-00805f9a34fb'
export const NOTIFY_CHAR = '0000ffe4-0000-1000-8000-00805f9a34fb'
export const WRITE_CHAR = '0000ffe9-0000-1000-8000-00805f9a34fb'
export const SCAN_PREFIXES = ['WT', 'BWT']

export interface Sample { acc: [number, number, number]; gyro: [number, number, number] }
export interface ParserStats { packets: number; skippedBytes: number; falseHeaders: number }

const UNLOCK = [0xff, 0xaa, 0x69, 0x88, 0xb5]
const SAVE = [0xff, 0xaa, 0x00, 0x00, 0x00]
const RATE: Record<number, number> = { 200: 0x0b, 100: 0x09, 50: 0x08 }
const BW: Record<number, number> = { 256: 0x00, 188: 0x01, 98: 0x02, 42: 0x03 }

export function setupCommands(rateHz: 200 | 100 | 50 = 200, bandwidthHz: 256 | 188 | 98 | 42 = 98): Uint8Array[] {
  return [UNLOCK, [0xff, 0xaa, 0x03, RATE[rateHz], 0x00], UNLOCK, [0xff, 0xaa, 0x1f, BW[bandwidthHz], 0x00], SAVE].map((c) => Uint8Array.from(c))
}

/**
 * Reassembles 20-byte packets from a BLE byte stream. Packets can be split across notifications, bytes can be
 * dropped, and the header bytes can appear inside data. A packet is accepted only when the next byte is the 0x55
 * that starts another packet. The last packet is released by flush().
 */
export class WitMotionParser {
  private buf: number[] = []
  stats: ParserStats = { packets: 0, skippedBytes: 0, falseHeaders: 0 }

  feed(data: ArrayLike<number>): Sample[] {
    for (let i = 0; i < data.length; i++) this.buf.push(data[i])
    return this.drain(false)
  }

  flush(): Sample[] {
    return this.drain(true)
  }

  private findHeader(): number {
    const b = this.buf
    for (let i = 0; i < b.length - 1; i++) if (b[i] === 0x55 && b[i + 1] === 0x61) return i
    return -1
  }

  private drain(final: boolean): Sample[] {
    const out: Sample[] = []
    const b = this.buf, st = this.stats
    for (;;) {
      const i = this.findHeader()
      if (i < 0) {
        const keep = b.length && b[b.length - 1] === 0x55 ? 1 : 0
        st.skippedBytes += b.length - keep
        b.splice(0, b.length - keep)
        break
      }
      if (i) { st.skippedBytes += i; b.splice(0, i) }
      if (b.length < PACKET_LEN) break
      if (b.length > PACKET_LEN) {
        if (b[PACKET_LEN] !== 0x55) { b.shift(); st.falseHeaders++; continue }
      } else if (!final) break
      const dv = new DataView(Uint8Array.from(b.slice(2, PACKET_LEN)).buffer)
      const v = Array.from({ length: 9 }, (_, k) => dv.getInt16(2 * k, true))
      b.splice(0, PACKET_LEN)
      st.packets++
      out.push({ acc: [v[0] * ACC_SCALE, v[1] * ACC_SCALE, v[2] * ACC_SCALE], gyro: [v[3] * GYR_SCALE, v[4] * GYR_SCALE, v[5] * GYR_SCALE] })
    }
    if (b.length > 4096) b.splice(0, b.length - PACKET_LEN)
    return out
  }
}

/** Encode one sample as a packet. Used by the simulated transport and tests. */
export function encodeSample(s: Sample): Uint8Array {
  const q = (v: number, sc: number) => Math.max(-32768, Math.min(32767, Math.round(v / sc)))
  const out = new Uint8Array(PACKET_LEN)
  out[0] = 0x55; out[1] = 0x61
  const dv = new DataView(out.buffer)
  const vals = [...s.acc.map((v) => q(v, ACC_SCALE)), ...s.gyro.map((v) => q(v, GYR_SCALE)), 0, 0, 0]
  vals.forEach((v, k) => dv.setInt16(2 + 2 * k, v, true))
  return out
}

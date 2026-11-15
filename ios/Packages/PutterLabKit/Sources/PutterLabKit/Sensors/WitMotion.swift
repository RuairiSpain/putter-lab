import Foundation

/// WitMotion BLE 5.0 packet parser and constants. Verify the UUIDs for your sensor model.
public enum WitMotion {
    public static let accScale = 16.0 / 32768.0
    public static let gyrScale = 2000.0 / 32768.0
    public static let packetLen = 20
    public static let notifyService = "FFE5"
    public static let notifyChar = "FFE4"
    public static let writeChar = "FFE9"
    public static let fullService = "0000ffe5-0000-1000-8000-00805f9a34fb"
    public static let scanPrefixes = ["WT", "BWT"]

    static let unlock: [UInt8] = [0xff, 0xaa, 0x69, 0x88, 0xb5]
    static let save: [UInt8] = [0xff, 0xaa, 0x00, 0x00, 0x00]
    static let rateCode: [Int: UInt8] = [200: 0x0b, 100: 0x09, 50: 0x08]
    static let bandwidthCode: [Int: UInt8] = [256: 0x00, 188: 0x01, 98: 0x02, 42: 0x03]

    /// Commands that set the output rate and filter bandwidth, then save.
    public static func setupCommands(rateHz: Int = 200, bandwidthHz: Int = 98) -> [Data] {
        let r = rateCode[rateHz] ?? 0x0b
        let b = bandwidthCode[bandwidthHz] ?? 0x02
        return [unlock, [0xff, 0xaa, 0x03, r, 0x00], unlock, [0xff, 0xaa, 0x1f, b, 0x00], save].map { Data($0) }
    }

    public static func isSensorName(_ name: String?) -> Bool {
        guard let name else { return false }
        return scanPrefixes.contains { name.hasPrefix($0) }
    }

    /// Encode one sample as a packet. Used by the simulated transport and tests.
    public static func encode(acc: V3, gyro: V3) -> Data {
        func q(_ v: Double, _ sc: Double) -> Int16 { Int16(max(-32768, min(32767, jsRound(v / sc)))) }
        var bytes = [UInt8](repeating: 0, count: packetLen)
        bytes[0] = 0x55; bytes[1] = 0x61
        let vals: [Int16] = [q(acc.x, accScale), q(acc.y, accScale), q(acc.z, accScale),
                             q(gyro.x, gyrScale), q(gyro.y, gyrScale), q(gyro.z, gyrScale), 0, 0, 0]
        for (k, v) in vals.enumerated() {
            let u = UInt16(bitPattern: v)
            bytes[2 + 2 * k] = UInt8(u & 0xff)
            bytes[3 + 2 * k] = UInt8(u >> 8)
        }
        return Data(bytes)
    }
}

public struct ParserStats: Equatable, Sendable {
    public var packets = 0
    public var skippedBytes = 0
    public var falseHeaders = 0
}

public struct RawSample: Equatable, Sendable {
    public var acc: V3
    public var gyro: V3
    public init(acc: V3, gyro: V3) { self.acc = acc; self.gyro = gyro }
}

/// Reassembles 20-byte packets from a BLE byte stream. Packets can be split across notifications, bytes can be
/// dropped, and the header bytes can appear inside data. A packet is accepted only when the next byte is the 0x55
/// that starts another packet. The last packet is released by `flush()`.
public final class WitMotionParser {
    private var buf: [UInt8] = []
    public private(set) var stats = ParserStats()
    public init() {}

    public func feed(_ data: Data) -> [RawSample] { feed(bytes: [UInt8](data)) }
    public func feed(bytes: [UInt8]) -> [RawSample] { buf.append(contentsOf: bytes); return drain(final: false) }
    public func flush() -> [RawSample] { drain(final: true) }

    private func findHeader() -> Int {
        if buf.count < 2 { return -1 }
        for i in 0..<(buf.count - 1) where buf[i] == 0x55 && buf[i + 1] == 0x61 { return i }
        return -1
    }

    private func drain(final: Bool) -> [RawSample] {
        var out: [RawSample] = []
        let n = WitMotion.packetLen
        while true {
            let i = findHeader()
            if i < 0 {
                let keep = (!buf.isEmpty && buf[buf.count - 1] == 0x55) ? 1 : 0
                stats.skippedBytes += buf.count - keep
                buf.removeFirst(buf.count - keep)
                break
            }
            if i > 0 { stats.skippedBytes += i; buf.removeFirst(i) }
            if buf.count < n { break }
            if buf.count > n {
                if buf[n] != 0x55 { buf.removeFirst(); stats.falseHeaders += 1; continue }
            } else if !final { break }
            var v = [Double](repeating: 0, count: 9)
            for k in 0..<9 {
                let lo = UInt16(buf[2 + 2 * k]), hi = UInt16(buf[3 + 2 * k])
                v[k] = Double(Int16(bitPattern: lo | (hi << 8)))
            }
            buf.removeFirst(n)
            stats.packets += 1
            out.append(RawSample(acc: V3(v[0], v[1], v[2]) * WitMotion.accScale, gyro: V3(v[3], v[4], v[5]) * WitMotion.gyrScale))
        }
        if buf.count > 4096 { buf.removeFirst(buf.count - n) }
        return out
    }
}

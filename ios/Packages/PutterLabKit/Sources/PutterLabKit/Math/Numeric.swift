import Foundation

public typealias V3 = SIMD3<Double>

public let gravity = 9.80665
public let feetToMetres = 0.3048

@inline(__always) public func deg(_ r: Double) -> Double { r * 180 / .pi }
@inline(__always) public func rad(_ d: Double) -> Double { d * .pi / 180 }

/// JavaScript Math.round: halves go up.
@inline(__always) public func jsRound(_ x: Double) -> Double { (x + 0.5).rounded(.down) }

public func clamp(_ v: Double, _ lo: Double, _ hi: Double) -> Double { min(hi, max(lo, v)) }

/// Wrap an angle to -180...180.
public func wrap180(_ d: Double) -> Double {
    let m = (d + 180).truncatingRemainder(dividingBy: 360)
    return ((m + 360).truncatingRemainder(dividingBy: 360)) - 180
}

public func mean(_ v: [Double]) -> Double { v.isEmpty ? 0 : v.reduce(0, +) / Double(v.count) }

/// Sample standard deviation.
public func sd(_ v: [Double]) -> Double {
    if v.count < 2 { return 0 }
    let m = mean(v)
    return (v.reduce(0) { $0 + ($1 - m) * ($1 - m) } / Double(v.count - 1)).squareRoot()
}

/// Median, the mean of the two middle values for an even count. NaN when empty.
public func median(_ v: [Double]) -> Double {
    if v.isEmpty { return .nan }
    let s = v.sorted()
    let m = s.count / 2
    return s.count % 2 == 1 ? s[m] : (s[m - 1] + s[m]) / 2
}

/// Format with a fixed number of decimals, like JavaScript toFixed.
public func fixed(_ x: Double, _ digits: Int = 1) -> String { String(format: "%.\(digits)f", x) }
public func f1(_ x: Double) -> String { fixed(x, 1) }
public func f2(_ x: Double) -> String { fixed(x, 2) }

/// Mulberry-style generator used by the simulators so runs repeat.
public struct SeededRandom {
    private var s: UInt32
    public init(seed: UInt32) { s = seed == 0 ? 1 : seed }
    /// Uniform in 0..<1.
    public mutating func next() -> Double {
        s = s &* 1664525 &+ 1013904223
        return Double(s) / 4294967296.0
    }
    public mutating func gauss() -> Double {
        let a = max(1e-12, next())
        let b = next()
        return (-2 * log(a)).squareRoot() * cos(2 * .pi * b)
    }
}

import Foundation

/// Putting arc: how far the putter face turns between address and the top of the backswing.
public struct SwingShape: Codable, Equatable, Sendable {
    /// The golfer's usual arc angle, degrees.
    public var arcDeg: Double
    /// Swing to swing spread when measured, degrees. Nil when set by hand.
    public var spreadDeg: Double?
    /// Swings it was measured from. 0 when set by hand.
    public var n: Int
    public init(arcDeg: Double, spreadDeg: Double? = nil, n: Int = 0) { self.arcDeg = arcDeg; self.spreadDeg = spreadDeg; self.n = n }
}

public enum ArcVerdict: Equatable, Sendable {
    case ok(arcDeg: Double)
    case off(arcDeg: Double, flatter: Bool)
}

public enum Arc {
    public static let maxDeg = 24.0
    public static let step = 3.0
    /// 0, 3, 6, ... 24.
    public static let steps: [Double] = (0...8).map { Double($0) * 3 }
    /// Practice swings needed before an arc can be saved.
    public static let minSwings = 5

    public static func arcOf(_ topTwistDeg: Double) -> Double { abs(topTwistDeg) }

    public static func nearestTemplate(_ arcDeg: Double) -> Double {
        clamp(jsRound(arcDeg / step) * step, 0, maxDeg)
    }

    /// Median arc of the swings and a robust spread (1.4826 times the median absolute deviation).
    public static func fit(_ arcs: [Double]) -> SwingShape? {
        let ok = arcs.filter { $0.isFinite && $0 >= 0 && $0 <= 60 }
        if ok.count < minSwings { return nil }
        let m = median(ok)
        let spread = 1.4826 * median(ok.map { abs($0 - m) })
        return SwingShape(arcDeg: jsRound(m * 10) / 10, spreadDeg: jsRound(spread * 10) / 10, n: ok.count)
    }

    public static func normalise(_ s: SwingShape?) -> SwingShape? {
        guard var s, s.arcDeg.isFinite, s.arcDeg >= 0, s.arcDeg <= 60 else { return nil }
        if let sp = s.spreadDeg, !(sp.isFinite && sp >= 0) { s.spreadDeg = nil }
        if s.n < 0 { s.n = 0 }
        return s
    }

    public static func judge(topTwistDeg: Double, shape: SwingShape, tolDeg: Double) -> ArcVerdict {
        let a = arcOf(topTwistDeg)
        return abs(a - shape.arcDeg) > tolDeg ? .off(arcDeg: a, flatter: a < shape.arcDeg) : .ok(arcDeg: a)
    }
}

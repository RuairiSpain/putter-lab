import Foundation

public struct CalibRow: Codable, Equatable, Identifiable, Sendable {
    public var id = UUID()
    public var headMs: Double
    public var rollM: Double
    public init(headMs: Double, rollM: Double) { self.headMs = headMs; self.rollM = rollM }
}

public struct RatioFit: Sendable {
    public var ratio: Double
    public var n: Int
    /// Typical error of the fitted model against your putts, metres.
    public var rmsM: Double
    public var maxErrM: Double
    public var predicted: [Double]
}

/// Fits the ball-to-head speed ratio to real putts. Roll is proportional to the square of the ratio, so the best
/// fit is a least squares line through the origin on that square.
public enum RollCalib {
    public static let minPutts = 3
    public static func fitRatio(_ rows: [CalibRow], stimpFt: Double = Tuning.v("stimpFt")) -> RatioFit? {
        let use = rows.filter { $0.headMs > 0.05 && $0.rollM > 0 }
        if use.count < minPutts { return nil }
        let rs = Tuning.v("releaseSpeedMs")
        let a = rs * rs / (2 * stimpFt * feetToMetres)
        let u = use.map { $0.headMs * $0.headMs / (2 * a) }
        var num = 0.0, den = 0.0
        for (i, r) in use.enumerated() { num += r.rollM * u[i]; den += u[i] * u[i] }
        let k = num / den
        let predicted = u.map { k * $0 }
        let err = use.enumerated().map { predicted[$0.offset] - $0.element.rollM }
        return RatioFit(ratio: k.squareRoot(), n: use.count,
                        rmsM: (err.reduce(0) { $0 + $1 * $1 } / Double(err.count)).squareRoot(),
                        maxErrM: err.map { abs($0) }.max() ?? 0, predicted: predicted)
    }
}

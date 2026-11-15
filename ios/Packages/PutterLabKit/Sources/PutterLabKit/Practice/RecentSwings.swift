import Foundation

/// A short record of one swing, kept for the last-12 strip and the consistency score.
public struct SwingDot: Equatable, Identifiable, Sendable {
    public var id: Int
    public var inRange: Bool
    public var faceDeg: Double
    public var tempo: Double
    public init(id: Int, inRange: Bool, faceDeg: Double, tempo: Double) {
        self.id = id; self.inRange = inRange; self.faceDeg = faceDeg; self.tempo = tempo
    }
}

public enum Consistency {
    /// 100 when every value is the same, falling to 0 when the spread reaches `tolerance`.
    /// The spread is the sample standard deviation. Needs three values.
    public static func score(_ values: [Double], tolerance: Double) -> Double? {
        guard values.count >= 3, tolerance > 0 else { return nil }
        let mean = values.reduce(0, +) / Double(values.count)
        let variance = values.reduce(0) { $0 + ($1 - mean) * ($1 - mean) } / Double(values.count - 1)
        return 100 * (1 - min(1, variance.squareRoot() / tolerance))
    }
}

import Foundation

public enum AlignBand: String, Sendable { case good, near, out }

/// The putter's face angle against the angle it had at the tap. Yaw only. Position does not matter.
public final class AlignReference {
    private var ref: Double?
    private var stillSince: Double?
    public init() {}
    public var captured: Bool { ref != nil }
    /// Record the head yaw (degrees) at the tap. That angle is square to the start line.
    public func capture(yawDeg: Double) { ref = yawDeg; stillSince = nil }
    public func clear() { ref = nil; stillSince = nil }
    /// Signed angle from the reference. Positive is turned left. Nil before the tap.
    public func delta(_ yawDeg: Double) -> Double? { ref.map { wrap180(yawDeg - $0) } }
    /// Band for the flash. Needs the putter still for a moment inside the angle.
    public func check(yawDeg: Double, t: Double, still: Bool) -> (delta: Double?, band: AlignBand) {
        guard let d = delta(yawDeg) else { return (nil, .out) }
        let a = abs(d)
        let inside = a <= Tuning.v("alignTolDeg")
        if !inside || !still { stillSince = nil } else if stillSince == nil { stillSince = t }
        let held = stillSince.map { t - $0 >= Tuning.v("alignStillS") } ?? false
        if !held { return (d, .out) }
        return (d, a <= Tuning.v("alignGoodDeg") ? .good : .near)
    }
}

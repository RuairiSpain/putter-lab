import Foundation

public enum ImpactStats {
    /// Face turning rate at the ball, degrees per second. Positive is turning left. Slope over the last 0.1 s.
    public static func closureRateDps(_ trace: [TracePoint], impactS: Double) -> Double {
        let pts = trace.filter { $0.t >= impactS - 0.1 && $0.t <= impactS + 1e-6 && $0.yawDeg.isFinite }
        if pts.count < 3 { return 0 }
        let n = Double(pts.count)
        let mt = pts.reduce(0) { $0 + $1.t } / n
        let my = pts.reduce(0) { $0 + $1.yawDeg } / n
        var num = 0.0, den = 0.0
        for p in pts { num += (p.t - mt) * (p.yawDeg - my); den += (p.t - mt) * (p.t - mt) }
        return den > 0 ? num / den : 0
    }

    /// How far left (positive) of the hole a ball sent along the face angle would finish, cm.
    public static func offlineAtHoleCm(faceDeg: Double, distanceM: Double) -> Double {
        distanceM * 100 * tan(rad(faceDeg))
    }

    public static func sideWords(_ d: Double) -> String {
        abs(d) < 0.05 ? "square" : "\(f1(abs(d)))° \(d > 0 ? "left" : "right")"
    }
    public static func upDownWords(_ v: Double, unit: String) -> String {
        abs(v) < 0.05 ? "level" : "\(f1(abs(v)))\(unit) \(v > 0 ? "up" : "down")"
    }
    /// Open or closed, as a golfer says it. Left of target is closed for a right-hander, open for a left-hander.
    public static func faceWords(_ d: Double, leftHanded: Bool = false) -> String {
        if abs(d) < 0.05 { return "square" }
        let closed = leftHanded ? d < 0 : d > 0
        return "\(f1(abs(d)))° \(closed ? "closed" : "open")"
    }
    public static func rotationWords(_ dps: Double, leftHanded: Bool = false) -> String {
        if abs(dps) < 1 { return "" }
        let closing = leftHanded ? dps < 0 : dps > 0
        return closing ? "closing" : "opening"
    }
}

public struct TopLayout: Equatable, Sendable { public var flipX = true; public var flipY: Bool }

public enum Handedness {
    public static func isLeftHanded() -> Bool { Tuning.v("leftHanded") >= 0.5 }
    /// Target and hole on the left for both hands. Hand only flips the vertical axis.
    public static func topLayout(leftHanded: Bool) -> TopLayout { TopLayout(flipY: leftHanded) }
}

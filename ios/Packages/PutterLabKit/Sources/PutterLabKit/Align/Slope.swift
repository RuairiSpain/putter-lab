import Foundation

public struct Tilt: Equatable, Sendable { public var x: Double, y: Double; public init(x: Double, y: Double) { self.x = x; self.y = y } }

public struct SlopeSolution: Equatable, Sendable {
    /// Slope along the line to the hole, in percent. Positive is uphill towards the hole.
    public var alongPct: Double
    /// Slope across the line, in percent. Positive means the ground rises to the right, looking at the hole.
    public var crossPct: Double
    /// Size of the fixed offset, in degrees.
    public var offsetDeg: Double
    /// Total slope, in percent.
    public var totalPct: Double
}

public enum SlopeError: Error, LocalizedError {
    case turnTooSmall
    public var errorDescription: String? { "The turn between readings is too small." }
}

/// Green slope from a phone lying face down, read twice with a turn between.
/// In the phone's frame each reading is the ground slope turned by the phone's heading, plus a fixed offset c.
/// Turning the phone by psi gives r2 = R(-psi) s + c, so s = (I - R(-psi))^-1 (r1 - r2) and c = r1 - s.
/// Phone axes: x to the right of the screen, y to the top (the camera end), z out of the screen.
public enum Slope {
    /// Tilt of the phone axes from one accelerometer sample (any units). Positive y means the top edge is higher.
    public static func tiltOf(_ ax: Double, _ ay: Double, _ az: Double) -> Tilt {
        let n = (ax * ax + ay * ay + az * az).squareRoot()
        let d = n == 0 ? 1 : n
        return Tilt(x: ax / d, y: ay / d)
    }

    static func pct(_ sine: Double) -> Double { 100 * sine / max(1e-12, 1 - sine * sine).squareRoot() }

    public static func solve(_ r1: Tilt, _ r2: Tilt, turnDeg: Double, faceDown: Bool = true) throws -> SlopeSolution {
        let c = cos(rad(turnDeg)), s = sin(rad(turnDeg))
        let det = 2 - 2 * c
        if det < 0.25 { throw SlopeError.turnTooSmall }
        let dx = r1.x - r2.x, dy = r1.y - r2.y
        let sx = ((1 - c) * dx + s * dy) / det
        let sy = (-s * dx + (1 - c) * dy) / det
        let cx = r1.x - sx, cy = r1.y - sy
        let cross = faceDown ? -sx : sx
        return SlopeSolution(alongPct: pct(sy), crossPct: pct(cross),
                             offsetDeg: deg(asin(min(1, (cx * cx + cy * cy).squareRoot()))),
                             totalPct: pct(min(1, (sx * sx + sy * sy).squareRoot())))
    }

    public static func words(alongPct: Double, crossPct: Double) -> [String] {
        let a = abs(alongPct), c = abs(crossPct)
        let along = a < 0.1 ? "Level along the line" : "\(f1(a))% \(alongPct > 0 ? "uphill" : "downhill")"
        let cross = c < 0.1 ? "Level across the line" : "\(f1(c))% across, higher on the \(crossPct > 0 ? "right" : "left")"
        return [along, cross]
    }
}

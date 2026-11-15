import Foundation

/// A slope measured at a distance from the ball along the line.
public struct SlopePoint: Equatable, Sendable {
    public var xM: Double, alongPct: Double, crossPct: Double
    public init(xM: Double, alongPct: Double, crossPct: Double) { self.xM = xM; self.alongPct = alongPct; self.crossPct = crossPct }
}

public struct PlanIn: Sendable {
    public var distanceM: Double
    public var stimpFt: Double
    public var alongPct: Double
    public var crossPct: Double
    public var profile: [SlopePoint]?
    public init(distanceM: Double, stimpFt: Double, alongPct: Double, crossPct: Double, profile: [SlopePoint]? = nil) {
        self.distanceM = distanceM; self.stimpFt = stimpFt; self.alongPct = alongPct; self.crossPct = crossPct; self.profile = profile
    }
}

public struct Plan: Equatable, Sendable {
    public var feasible: Bool
    /// Positive means aim to the right of the hole.
    public var aimRightDeg: Double
    /// Where to aim, across the line at the hole. Positive is right.
    public var offsetCm: Double
    public var ballSpeedMs: Double
    /// Flat-green distance that needs the same speed.
    public var playsLikeM: Double
    public var note: String
}

/// Aim and pace from the slope, as an estimate. The ball is rolled forward in time on a plane with the slope under
/// the phone. Real greens vary along the putt, so treat the result as a starting point.
public enum PuttPlanner {
    static let dt = 0.003

    private struct Pt { var x: Double, al: Double, cr: Double }
    private struct Roll { var yAtHole: Double; var xStop: Double }

    private static func roll(_ v: Double, _ aim: Double, _ dist: Double, _ a: Double, _ pull: (Double) -> (Double, Double)) -> Roll {
        var x = 0.0, y = 0.0
        var vx = v * cos(aim), vy = v * sin(aim)
        var yAtHole = Double.nan
        for _ in 0..<6000 {
            let sp = (vx * vx + vy * vy).squareRoot()
            if sp < 0.01 { return Roll(yAtHole: yAtHole, xStop: x) }
            let (gAlong, gCross) = pull(x)
            vx += (-a * vx / sp - gAlong) * dt
            vy += (-a * vy / sp + gCross) * dt
            let px = x
            x += vx * dt
            y += vy * dt
            if yAtHole.isNaN && x >= dist {
                yAtHole = y - (vy * dt) * ((x - dist) / max(1e-9, x - px))
            }
        }
        return Roll(yAtHole: yAtHole, xStop: .infinity)
    }

    public static func plan(_ p: PlanIn) -> Plan {
        func fail(_ note: String) -> Plan { Plan(feasible: false, aimRightDeg: 0, offsetCm: 0, ballSpeedMs: 0, playsLikeM: 0, note: note) }
        let rs = Tuning.v("releaseSpeedMs")
        let a = rs * rs / (2 * p.stimpFt * feetToMetres)
        let rf = Tuning.v("rollFactor")
        func grav(_ pct: Double) -> Double { rf * gravity * (pct / 100) / (1 + (pct / 100) * (pct / 100)).squareRoot() }
        // Uphill slows the ball. Ground rising to the right pulls the ball left.
        let src = (p.profile?.isEmpty == false) ? p.profile! : [SlopePoint(xM: 0, alongPct: p.alongPct, crossPct: p.crossPct)]
        let pts = src.sorted { $0.xM < $1.xM }.map { Pt(x: $0.xM, al: grav($0.alongPct), cr: grav($0.crossPct)) }
        if pts.contains(where: { ($0.al * $0.al + $0.cr * $0.cr).squareRoot() > a * 0.9 }) {
            return fail("The slope is too steep for this estimate.")
        }
        let pull: (Double) -> (Double, Double) = { x in
            if x <= pts[0].x { return (pts[0].al, pts[0].cr) }
            let last = pts[pts.count - 1]
            if x >= last.x { return (last.al, last.cr) }
            var i = 1
            while pts[i].x < x { i += 1 }
            let f = (x - pts[i - 1].x) / max(1e-9, pts[i].x - pts[i - 1].x)
            return (pts[i - 1].al + f * (pts[i].al - pts[i - 1].al), pts[i - 1].cr + f * (pts[i].cr - pts[i - 1].cr))
        }
        let target = p.distanceM + Tuning.v("finishPastM")
        func speedFor(_ aim: Double) -> Double? {
            var lo = 0.2, hi = 6.0
            if roll(lo, aim, p.distanceM, a, pull).xStop > target { return nil }
            for _ in 0..<26 {
                let v = (lo + hi) / 2
                if roll(v, aim, p.distanceM, a, pull).xStop < target { lo = v } else { hi = v }
            }
            return (lo + hi) / 2
        }
        func missAt(_ aim: Double) -> (y: Double, v: Double)? {
            guard let v = speedFor(aim) else { return nil }
            return (roll(v, aim, p.distanceM, a, pull).yAtHole, v)
        }
        var lo = rad(-15), hi = rad(15)
        guard let mLo = missAt(lo), let mHi = missAt(hi), mLo.y < 0, mHi.y > 0 else {
            return fail("No aim line reaches the hole on this slope.")
        }
        for _ in 0..<26 {
            let mid = (lo + hi) / 2
            guard let m = missAt(mid) else { return fail("No aim line reaches the hole on this slope.") }
            if m.y < 0 { lo = mid } else { hi = mid }
        }
        let aim = (lo + hi) / 2
        guard let m = missAt(aim) else { return fail("No aim line reaches the hole on this slope.") }
        // The simulation has y positive to the left. Report right as positive.
        return Plan(feasible: true, aimRightDeg: -deg(aim), offsetCm: -100 * p.distanceM * tan(aim),
                    ballSpeedMs: m.v, playsLikeM: max(0, m.v * m.v / (2 * a) - Tuning.v("finishPastM")),
                    note: "An estimate from the slope under the phone. Real greens vary along the putt.")
    }

    public static func words(_ p: Plan) -> [String] {
        if !p.feasible { return [p.note] }
        let side = abs(p.aimRightDeg) < 0.2 ? "" : (p.aimRightDeg > 0 ? "right" : "left")
        return [
            side.isEmpty ? "Aim at the hole. No break."
                : "Aim \(f1(abs(p.aimRightDeg)))° \(side) of the hole, about \(fixed(abs(p.offsetCm), 0)) cm \(side) at the hole.",
            "Plays like \(f1(p.playsLikeM)) m on a flat green.",
        ]
    }

    /// How far a ball rolls on a flat green after a stroke with this head speed at impact. Distance is v² / 2a.
    public static func rollDistanceM(headSpeedMs: Double, stimpFt: Double = Tuning.v("stimpFt")) -> Double {
        let rs = Tuning.v("releaseSpeedMs")
        let a = rs * rs / (2 * stimpFt * feetToMetres)
        let v = headSpeedMs * Tuning.v("impactRatio")
        return v * v / (2 * a)
    }

    /// The head speed at impact that rolls a ball this far on a flat green. The reverse of `rollDistanceM`.
    public static func headSpeedForRollM(_ rollM: Double, stimpFt: Double = Tuning.v("stimpFt")) -> Double {
        let rs = Tuning.v("releaseSpeedMs")
        let a = rs * rs / (2 * stimpFt * feetToMetres)
        return (2 * a * max(rollM, 0)).squareRoot() / Tuning.v("impactRatio")
    }
}

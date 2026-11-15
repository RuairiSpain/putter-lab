import Foundation

public struct SwingSimOptions: Sendable {
    public var backCm = 15.0
    /// Backswing time, s.
    public var backS = 0.7
    /// Time from the top of the backswing to the address position, s.
    public var fwdS = 0.35
    public var followCm: Double?
    /// Face angle at impact against address, degrees. Positive is left.
    public var twistDeg = 0.0
    /// Face turn at the top of the backswing, degrees. 0 is a straight stroke.
    public var arcDeg = 0.0
    /// A one-off flick of the face during the forward swing, peak size in degrees.
    public var wobbleDeg = 0.0
    /// Direction the head moves at impact against the address line, degrees.
    public var pathDeg = 0.0
    /// Rise and fall of the head over the swing, cm.
    public var bounceCm = 0.5
    public var leadS = 1.2
    public var tailS = 1.0
    public var noise = false
    public var gyroBiasDps = 0.0
    public var seed: UInt32 = 1
    public init() {}
}

public struct SimSample: Sendable { public var acc: V3; public var gyro: V3 }

/// A simulated putting swing on a level head sensor at 200 Hz. Sensor X is the face normal, Z is up.
public enum SwingSim {
    public static let rateHz = 200.0

    private struct Mulberry {
        var a: UInt32
        mutating func next() -> Double {
            a = a &+ 0x6d2b79f5
            var t = a
            t = (t ^ (t >> 15)) &* (t | 1)
            t ^= t &+ ((t ^ (t >> 7)) &* (t | 61))
            return Double(t ^ (t >> 14)) / 4294967296.0
        }
        mutating func gauss() -> Double {
            let u = next()
            return (-2 * log(u == 0 ? 1e-9 : u)).squareRoot() * cos(2 * .pi * next())
        }
    }

    public static func simulate(_ o: SwingSimOptions = SwingSimOptions()) -> [SimSample] {
        let B = o.backCm / 100
        let tb = o.backS, tf = o.fwdS
        let Ft = (o.followCm ?? o.backCm) / 100
        let twist = o.twistDeg, arc = o.arcDeg, wobble = o.wobbleDeg, pathImp = o.pathDeg
        let bounce = o.bounceCm / 100
        let dt = 1 / rateHz
        var rand = Mulberry(a: o.seed)
        func nz(_ s: Double) -> Double { o.noise ? rand.gauss() * s : 0 }
        let bias = o.gyroBiasDps
        // Velocity profiles are half sine bells, so speed is zero at the top and at the end of the follow-through.
        let vp = B * .pi / (2 * tb)
        let vi = B * .pi / (2 * tf)
        let tft = Ft * .pi / (2 * vi)
        let total = tb + tf + tft
        func accAlong(_ t: Double) -> Double {
            if t < tb { return -vp * (.pi / tb) * cos(.pi * t / tb) }
            if t < tb + tf { return vi * (.pi / (2 * tf)) * cos(.pi / 2 * ((t - tb) / tf)) }
            let w = t - tb - tf
            return -vi * (.pi / (2 * tft)) * sin(.pi / 2 * (w / tft))
        }
        func speed(_ t: Double) -> Double {
            if t < tb { return -vp * sin(.pi * t / tb) }
            if t < tb + tf { return vi * sin(.pi / 2 * ((t - tb) / tf)) }
            return vi * cos(.pi / 2 * ((t - tb - tf) / tft))
        }
        func smooth(_ u: Double) -> Double { u * u * (3 - 2 * u) }
        func pathAt(_ t: Double) -> Double {
            t <= tb ? arc * smooth(t / tb) : (t < tb + tf ? arc + (pathImp - arc) * smooth((t - tb) / tf) : pathImp)
        }
        func twistAt(_ t: Double) -> Double {
            if t <= tb { return 0 }
            let u = min(1, (t - tb) / tf)
            let bump = (u > 0.35 && u < 0.65) ? wobble * sin((u - 0.35) / 0.3 * .pi) : 0
            return twist * smooth(u) + bump
        }
        func yawAt(_ t: Double) -> Double { pathAt(t) + twistAt(t) }

        var out: [SimSample] = []
        func still(_ s: Double) {
            let k = Int(jsRound(s * rateHz))
            for _ in 0..<max(0, k) {
                out.append(SimSample(acc: V3(nz(0.002), nz(0.002), 1 + nz(0.002)), gyro: V3(nz(0.1), nz(0.1), bias + nz(0.1))))
            }
        }
        still(o.leadS)
        let n = Int(jsRound(total * rateHz))
        var prevYaw = 0.0
        for i in 0..<max(0, n) {
            let t = Double(i) * dt
            let a = accAlong(t)
            // On a curved path the acceleration has a part across the path, speed times turn rate.
            let phiRate = (pathAt(t + dt) - pathAt(t)) / dt * (.pi / 180)
            let across = speed(t) * phiRate
            let eps = twistAt(t) * .pi / 180
            let w = 2 * .pi / total
            let az = (bounce / 2) * w * w * cos(w * t)
            let y = yawAt(t)
            let rate = (y - prevYaw) / dt
            prevYaw = y
            let ax = (a * cos(eps) + across * sin(eps)) / gravity + nz(0.002)
            let ay = (-a * sin(eps) + across * cos(eps)) / gravity + nz(0.002)
            let az2 = 1 + az / gravity + nz(0.002)
            out.append(SimSample(acc: V3(ax, ay, az2), gyro: V3(nz(0.1), nz(0.1), rate + bias + nz(0.1))))
        }
        still(o.tailS)
        return out
    }
}

import Foundation

/// Streams the head sensor into a face angle (yaw). Gyro integration, a bias learned while still,
/// and a gravity pull on tilt while still. Yaw has no reference of its own, so only differences matter.
/// Acceleration is in g and rotation rate in degrees per second. The sensor X axis points along the face normal.
public final class HeadTracker {
    public struct State { public var yawDeg: Double; public var still: Bool; public var ready: Bool }

    /// Quaternion as (w, x, y, z).
    typealias Q = SIMD4<Double>

    private var q: Q?
    private var bias = V3(0, 0, 0)
    private var stillFor = 0.0
    private var accBuf: [V3] = []
    private var gyBuf: [V3] = []

    /// Rotation rate below which the putter counts as still, degrees per second.
    public var stillDps = 3.0
    /// Seconds still before the bias is learned and the tilt pulled to gravity.
    public var settleS = 0.3
    public private(set) var yawDeg = 0.0
    public private(set) var still = false
    /// Stops the gravity pull and bias learning. Set during a swing.
    public var freeze = false
    /// Stops only the gravity pull. Set while waiting for a swing.
    public var freezeTilt = false

    public init() {}

    static func mul(_ a: Q, _ b: Q) -> Q {
        Q(a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
          a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
          a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
          a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0])
    }
    static func norm(_ q: Q) -> Q {
        let n = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).squareRoot()
        let d = n == 0 ? 1 : n
        return Q(q[0] / d, q[1] / d, q[2] / d, q[3] / d)
    }
    /// Rotate a body-frame vector into the world frame.
    static func rot(_ q: Q, _ v: V3) -> V3 {
        let w = q[0], x = q[1], y = q[2], z = q[3]
        return V3(
            (1 - 2 * (y * y + z * z)) * v.x + 2 * (x * y - w * z) * v.y + 2 * (x * z + w * y) * v.z,
            2 * (x * y + w * z) * v.x + (1 - 2 * (x * x + z * z)) * v.y + 2 * (y * z - w * x) * v.z,
            2 * (x * z - w * y) * v.x + 2 * (y * z + w * x) * v.y + (1 - 2 * (x * x + y * y)) * v.z)
    }
    static func rotInv(_ q: Q, _ v: V3) -> V3 { rot(Q(q[0], -q[1], -q[2], -q[3]), v) }
    static func cross(_ a: V3, _ b: V3) -> V3 {
        V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
    }
    static func len(_ v: V3) -> Double { (v.x * v.x + v.y * v.y + v.z * v.z).squareRoot() }
    static func expQ(_ w: V3, _ dt: Double) -> Q {
        let l = len(w)
        let ang = l * dt
        if ang < 1e-12 { return Q(1, 0, 0, 0) }
        let s = sin(ang / 2) / l
        return Q(cos(ang / 2), w.x * s, w.y * s, w.z * s)
    }
    private func initFrom(_ up: V3) -> Q {
        let z = V3(0, 0, 1)
        let l = HeadTracker.len(up)
        let u = up / (l == 0 ? 1 : l)
        let ax = HeadTracker.cross(u, z)
        let s = HeadTracker.len(ax)
        let c = u.z
        let ang = atan2(s, c)
        if s < 1e-9 { return c > 0 ? Q(1, 0, 0, 0) : Q(0, 1, 0, 0) }
        let half = ang / 2
        return HeadTracker.norm(Q(cos(half), ax.x / s * sin(half), ax.y / s * sin(half), ax.z / s * sin(half)))
    }
    private func meanOf(_ v: [V3]) -> V3 {
        if v.isEmpty { return V3(0, 0, 0) }
        var s = V3(0, 0, 0)
        for x in v { s += x }
        return s / Double(v.count)
    }

    @discardableResult
    public func push(acc: V3, gyro: V3, dt: Double) -> State {
        // One bad sample would poison the orientation for good, so it is dropped.
        let finite = acc.x.isFinite && acc.y.isFinite && acc.z.isFinite && gyro.x.isFinite && gyro.y.isFinite && gyro.z.isFinite
        if !finite || !(dt > 0) || !dt.isFinite { return State(yawDeg: yawDeg, still: still, ready: q != nil) }
        let moving = HeadTracker.len(gyro) > stillDps
        still = !moving
        if moving {
            stillFor = 0; accBuf.removeAll(keepingCapacity: true); gyBuf.removeAll(keepingCapacity: true)
        } else {
            stillFor += dt
            accBuf.append(acc); gyBuf.append(gyro)
            if accBuf.count > 400 { accBuf.removeFirst(); gyBuf.removeFirst() }
        }
        let settled = !moving && !freeze && stillFor >= settleS
        if q == nil {
            if settled {
                q = initFrom(accBuf.reduce(V3(0, 0, 0), +))
                bias = meanOf(gyBuf)
            }
            return State(yawDeg: yawDeg, still: still, ready: q != nil)
        }
        guard var cur = q else { return State(yawDeg: yawDeg, still: still, ready: false) }
        if settled {
            bias = meanOf(gyBuf)
            if !freezeTilt {
                let up = HeadTracker.rotInv(cur, V3(0, 0, 1))
                let meas = meanOf(Array(accBuf.suffix(20)))
                let mn = HeadTracker.len(meas)
                let err = HeadTracker.cross(meas / (mn == 0 ? 1 : mn), up)
                cur = HeadTracker.norm(HeadTracker.mul(cur, HeadTracker.expQ(err, 0.5 * dt * 10)))
            }
        }
        let w = V3(rad(gyro.x - bias.x), rad(gyro.y - bias.y), rad(gyro.z - bias.z))
        cur = HeadTracker.norm(HeadTracker.mul(cur, HeadTracker.expQ(w, dt)))
        q = cur
        let n = HeadTracker.rot(cur, V3(1, 0, 0))
        yawDeg = deg(atan2(n.y, n.x))
        return State(yawDeg: yawDeg, still: still, ready: true)
    }

    /// Acceleration in the world frame with gravity removed, in m/s². Zero until the sensor has settled.
    public func worldAcc(_ acc: V3) -> V3 {
        guard let q else { return V3(0, 0, 0) }
        let w = HeadTracker.rot(q, acc)
        return V3(w.x * gravity, w.y * gravity, (w.z - 1) * gravity)
    }

    public func reset() {
        freeze = false; freezeTilt = false; q = nil; bias = V3(0, 0, 0)
        stillFor = 0; accBuf = []; gyBuf = []; yawDeg = 0
    }
}

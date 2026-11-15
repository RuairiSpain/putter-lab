import Foundation

/// Metrics available at the moment of impact.
public struct ImpactMetrics: Equatable, Sendable {
    public var backCm = 0.0
    public var backS = 0.0
    public var fwdS = 0.0
    /// Back time divided by forward time.
    public var tempo = 0.0
    /// Peak speed in the backswing, m/s.
    public var backPeakMs = 0.0
    /// Speed as the putter passes the address position, m/s.
    public var impactMs = 0.0
    /// Face angle against address at that moment. Positive is turned left.
    public var twistDeg = 0.0
    /// Face turn at the top of the backswing. Its size is the arc angle.
    public var topTwistDeg = 0.0
    /// Direction the head moves at impact against the address line. Positive is left. An estimate.
    public var pathDeg = 0.0
    /// Head height at impact against address, cm.
    public var zImpactCm = 0.0
    /// Angle of head movement up (positive) or down at impact, degrees.
    public var attackDeg = 0.0
    public init() {}
}

public struct SwingMetrics: Equatable, Sendable {
    public var impact: ImpactMetrics
    public var followCm = 0.0
    /// Rise and fall of the head over the swing, cm.
    public var vertCm = 0.0
    public var strokeS = 0.0
    /// Highest the head gets in the follow-through, cm.
    public var followPeakCm = 0.0
    public var trace: [TracePoint] = []
    public init(impact: ImpactMetrics) { self.impact = impact }

    // Convenience pass-throughs.
    public var backCm: Double { impact.backCm }
    public var backS: Double { impact.backS }
    public var fwdS: Double { impact.fwdS }
    public var tempo: Double { impact.tempo }
    public var backPeakMs: Double { impact.backPeakMs }
    public var impactMs: Double { impact.impactMs }
    public var twistDeg: Double { impact.twistDeg }
    public var topTwistDeg: Double { impact.topTwistDeg }
    public var pathDeg: Double { impact.pathDeg }
    public var zImpactCm: Double { impact.zImpactCm }
    public var attackDeg: Double { impact.attackDeg }
}

public enum SwingEvent: Equatable, Sendable {
    case ready
    case start
    case impact(ImpactMetrics)
    case end(SwingMetrics)
    case ignored(String)
}

public enum SwingState: String, Sendable { case settling, ready, swinging }

private enum Phase { case back, fwd, follow }

/// Finds practice swings in the head sensor stream, one sample at a time, and measures them.
/// The putter sits still at address. From the first movement, acceleration along the face direction is integrated
/// to speed and distance. Speed resets at every address. Figures are good to a centimetre or two at best.
public final class SwingTracker {
    private let head = HeadTracker()
    public private(set) var state: SwingState = .settling
    private var stillT = 0.0
    private var sum = V3(0, 0, 0)
    private var n = 0
    private var bias = V3(0, 0, 0)
    private var ring: [Double] = []
    private var pre: [V3] = []
    private var topTwist = 0.0
    private var vLat = 0.0, vAl = 0.0, zFollow = 0.0
    private var trace: [TracePoint] = []
    private var tick = 0
    private var yaw0 = 0.0, t = 0.0, v = 0.0, x = 0.0, vz = 0.0, z = 0.0, zMax = 0.0, zMin = 0.0
    private var wentBack = false
    private var phase: Phase = .back
    private var minX = 0.0, backPeak = 0.0, tTop = 0.0
    private var impact: ImpactMetrics?
    private var maxX = 0.0
    private var endStill = 0.0

    /// Samples kept from before the start, 0.4 s at 200 Hz.
    static let pre = 80
    static let ringN = 50
    static let addressS = 0.5
    static let maxSwingS = 5.0

    public init() {}
    public var yawDeg: Double { head.yawDeg }

    public func reset() {
        pre = []; head.reset(); head.freeze = false; head.freezeTilt = false
        state = .settling; stillT = 0; sum = V3(0, 0, 0); n = 0; ring = []
    }

    public func push(acc: V3, gyro: V3, dt: Double) -> [SwingEvent] {
        var out: [SwingEvent] = []
        let s = head.push(acc: acc, gyro: gyro, dt: dt)
        if !s.ready { return out }
        let aw = head.worldAcc(acc)
        ring.append(s.yawDeg)
        if ring.count > SwingTracker.ringN { ring.removeFirst() }

        if state == .settling {
            if !s.still { stillT = 0; sum = V3(0, 0, 0); n = 0; return out }
            stillT += dt
            sum += aw
            n += 1
            if stillT >= SwingTracker.addressS {
                bias = sum / Double(n)
                state = .ready
                head.freezeTilt = true
                out.append(.ready)
            }
            return out
        }
        if state == .ready {
            pre.append(aw)
            if pre.count > SwingTracker.pre { pre.removeFirst() }
            let dev = HeadTracker.len(aw - bias)
            let moving = !s.still || dev > Tuning.v("swingStartMs2")
            if !moving {
                // Follow slow drift in the still reading, but not the first part of a slow start.
                if dev > 0.1 { return out }
                let k = min(1, dt / 0.5)
                bias += (aw - bias) * k
                return out
            }
            begin()
            out.append(.start)
            // Replay the quiet lead-in so a slow start is timed and integrated from where it really began.
            let from = onsetIndex()
            var ev: [SwingEvent] = []
            if from < pre.count {
                for i in from..<pre.count {
                    ev += swing(pre[i], yaw: s.yawDeg, still: i == pre.count - 1 ? s.still : false, dt: dt)
                }
            }
            pre = []
            return out + ev
        }
        return out + swing(aw, yaw: s.yawDeg, still: s.still, dt: dt)
    }

    /// Where the movement began: the last sample before the deviation rose above the quiet level.
    private func onsetIndex() -> Int {
        var i = pre.count - 1
        while i > 0 {
            if HeadTracker.len(pre[i - 1] - bias) <= 0.1 { break }
            i -= 1
        }
        return max(0, i)
    }

    private func begin() {
        yaw0 = ring.first ?? head.yawDeg
        state = .swinging
        head.freeze = true
        t = 0; v = 0; x = 0; vz = 0; z = 0; zMax = 0; zMin = 0
        wentBack = false; phase = .back; minX = 0; backPeak = 0; tTop = 0
        impact = nil; maxX = 0; endStill = 0; topTwist = 0; vLat = 0; vAl = 0; zFollow = 0
        trace = []; tick = 0
    }

    private func swing(_ aw: V3, yaw: Double, still: Bool, dt: Double) -> [SwingEvent] {
        var out: [SwingEvent] = []
        let a = aw - bias
        // The putter moves along the way the face points. For an arcing stroke that direction turns with the face.
        let along = a.x * cos(rad(yaw)) + a.y * sin(rad(yaw))
        // The same acceleration in the address frame gives the direction the head really moves: the path.
        let y0 = rad(yaw0)
        vAl += (a.x * cos(y0) + a.y * sin(y0)) * dt
        vLat += (-a.x * sin(y0) + a.y * cos(y0)) * dt
        t += dt
        v += along * dt
        x += v * dt
        vz += a.z * dt
        z += vz * dt
        zMax = max(zMax, z)
        zMin = min(zMin, z)

        switch phase {
        case .back:
            if x < minX { minX = x }
            if -v > backPeak { backPeak = -v }
            if x < -0.01 { wentBack = true }
            if wentBack && v >= 0 { phase = .fwd; tTop = t; topTwist = wrap180(yaw - yaw0) }
        case .fwd:
            if x >= 0 {
                let backCm = -minX * 100
                if backCm < Tuning.v("swingMinBackCm") { return finish(.ignored("Swing too small.")) }
                let backS = tTop
                let fwdS = t - tTop
                var m = ImpactMetrics()
                m.backCm = backCm; m.backS = backS; m.fwdS = fwdS
                m.tempo = fwdS > 0 ? backS / fwdS : 0
                m.backPeakMs = backPeak; m.impactMs = v
                m.twistDeg = wrap180(yaw - yaw0); m.topTwistDeg = topTwist
                m.pathDeg = deg(atan2(vLat, abs(vAl) < 1e-6 ? 1e-6 : vAl))
                m.zImpactCm = z * 100
                m.attackDeg = deg(atan2(vz, abs(v) < 1e-6 ? 1e-6 : v))
                impact = m
                phase = .follow
                maxX = x
                zFollow = z
                out.append(.impact(m))
            }
        case .follow:
            maxX = max(maxX, x)
            zFollow = max(zFollow, z)
        }

        let ph = phase == .back ? 0 : (phase == .fwd ? 1 : 2)
        if tick % 4 == 0 && trace.count < 400 {
            trace.append(TracePoint(t: t, xCm: x * 100, zCm: z * 100, yawDeg: wrap180(yaw - yaw0), ph: ph))
        }
        tick += 1

        let quiet = still && HeadTracker.len(a) < 0.3
        endStill = quiet ? endStill + dt : 0
        if endStill >= Tuning.v("swingEndStillS") || t > SwingTracker.maxSwingS {
            if phase == .follow, let imp = impact {
                let strokeS = t - endStill
                var m = SwingMetrics(impact: imp)
                m.followCm = maxX * 100
                m.vertCm = (zMax - zMin) * 100
                m.strokeS = strokeS
                m.followPeakCm = zFollow * 100
                m.trace = trace.filter { $0.t <= strokeS + 0.1 }
                return out + finish(.end(m))
            }
            return out + finish(.ignored(t > SwingTracker.maxSwingS ? "Swing took too long." : "No forward swing found."))
        }
        return out
    }

    private func finish(_ e: SwingEvent) -> [SwingEvent] {
        state = .settling
        head.freeze = false
        head.freezeTilt = false
        stillT = 0; sum = V3(0, 0, 0); n = 0
        return [e]
    }
}

import Foundation

/// Acceleration includes gravity, in m/s². Rotation rate is in °/s about the phone's own axes.
public struct MotionSample: Sendable {
    public var t: Double
    public var acc: V3
    public var gyro: V3
    public init(t: Double, acc: V3, gyro: V3) { self.t = t; self.acc = acc; self.gyro = gyro }
}

public enum FlowStage: String, Sendable { case first, turn, done, failed }
public enum FlowEvent: String, Sendable { case firstDone, secondDone, failed }

public struct FlowResult: Sendable { public var solution: SlopeSolution; public var turnDeg: Double; public var first: Tilt; public var second: Tilt }

/// The face-down slope routine. Feed it phone motion samples. It waits for the phone to lie still and flat, takes a
/// reading, signals, waits for the turn, takes a second reading, signals and solves. It never needs the screen.
public final class AlignFlow {
    public private(set) var stage: FlowStage = .first
    public private(set) var message = "Place the phone face down on the green, camera end towards the hole."
    public private(set) var result: FlowResult?
    private var first: Tilt?
    private var psi = 0.0
    private var lastT: Double?
    private var stillSince: Double?
    private var psiAtStill = 0.0
    private var buf: [Tilt] = []
    /// Keeps a rejection message on screen until the phone moves again.
    private var sticky = false
    public init() {}

    public func reset() {
        stage = .first; result = nil; first = nil; psi = 0; lastT = nil; stillSince = nil; buf = []; sticky = false
        message = "Place the phone face down on the green, camera end towards the hole."
    }

    private func restartRun(_ msg: String? = nil) {
        stillSince = nil; buf = []
        if let msg { message = msg; sticky = false }
    }

    public func push(_ s: MotionSample) -> [FlowEvent] {
        if stage == .done || stage == .failed { return [] }
        let dt = lastT.map { min(0.2, max(0, s.t - $0)) } ?? 0
        lastT = s.t
        if stage == .turn { psi += s.gyro.z * dt }
        let ax = s.acc.x, ay = s.acc.y, az = s.acc.z
        let mag = (ax * ax + ay * ay + az * az).squareRoot()
        let rate = (s.gyro.x * s.gyro.x + s.gyro.y * s.gyro.y + s.gyro.z * s.gyro.z).squareRoot()
        let waiting = stage == .first ? "Hold the phone still on the green." : "Turn the phone about half a turn, then hold it still."
        if mag < 0.85 * gravity || mag > 1.15 * gravity { restartRun(waiting); return [] }
        if az >= 0 { restartRun("The phone must lie face down."); return [] }
        let tilt = Slope.tiltOf(ax, ay, az)
        if deg(asin(min(1, (tilt.x * tilt.x + tilt.y * tilt.y).squareRoot()))) > Tuning.v("phoneFlatMaxDeg") {
            restartRun("The phone is not lying flat. Move it to level ground."); return []
        }
        if rate > Tuning.v("phoneStillDps") { restartRun(waiting); return [] }
        if stillSince == nil { stillSince = s.t; psiAtStill = psi; buf = [] }
        let held = s.t - (stillSince ?? s.t)
        let stable = Tuning.v("phoneStableS")
        if held >= min(0.5, stable / 3) { buf.append(tilt) }
        if held < stable { if !sticky { message = "Hold still. Measuring." }; return [] }
        // A full hold. Average it and check it was steady.
        let n = Double(max(1, buf.count))
        let mx = buf.reduce(0) { $0 + $1.x } / n
        let my = buf.reduce(0) { $0 + $1.y } / n
        let vx = buf.reduce(0) { $0 + ($1.x - mx) * ($1.x - mx) } / max(1, n - 1)
        let vy = buf.reduce(0) { $0 + ($1.y - my) * ($1.y - my) } / max(1, n - 1)
        let sdDeg = deg(asin(min(1, (vx + vy).squareRoot())))
        let reading = Tilt(x: mx, y: my)
        restartRun()
        if sdDeg > Tuning.v("phoneSteadyDeg") { message = "The reading was not steady. Hold the phone still."; sticky = true; return [] }
        if stage == .first {
            first = reading; stage = .turn; psi = 0
            message = "First reading done. Turn the phone about half a turn."
            return [.firstDone]
        }
        // Second reading.
        let turn = psiAtStill
        if abs(turn) < Tuning.v("phoneMinTurnDeg") {
            message = "Turn the phone further. It has turned \(fixed(abs(turn), 0))°."; sticky = true; return []
        }
        guard let f = first, let solution = try? Slope.solve(f, reading, turnDeg: turn) else {
            stage = .failed; message = "The two readings disagree. The phone may have rocked. Try again."; return [.failed]
        }
        if solution.offsetDeg > Tuning.v("phoneOffsetMaxDeg") {
            stage = .failed
            message = "The two readings disagree. The phone may have rocked. Try again."
            return [.failed]
        }
        result = FlowResult(solution: solution, turnDeg: turn, first: f, second: reading)
        stage = .done
        message = "Slope measured."
        return [.secondDone]
    }
}

public enum TapResult: Sendable { case tap, moved }

/// Finds the putter tap in a still phone: a jolt that does not turn the phone.
public final class TapDetector {
    private var base = 0.0
    private var primed = false
    private var lastT: Double?
    private var psi = 0.0
    private var tapAt: Double?
    private var psiAtTap = 0.0
    public init() {}

    /// Returns `.tap` on a clean tap, `.moved` when the tap turned the phone, otherwise nil.
    public func push(_ s: MotionSample) -> TapResult? {
        let dt = lastT.map { min(0.2, max(0, s.t - $0)) } ?? 0
        lastT = s.t
        psi += s.gyro.z * dt
        let m = (s.acc.x * s.acc.x + s.acc.y * s.acc.y + s.acc.z * s.acc.z).squareRoot()
        if !primed { base = m; primed = true }
        let dev = abs(m - base)
        base += 0.02 * (m - base)
        if tapAt == nil && dev > Tuning.v("tapSpikeMs2") { tapAt = s.t; psiAtTap = psi - s.gyro.z * dt }
        if let at = tapAt, s.t - at >= 0.4 {
            let turned = abs(psi - psiAtTap)
            tapAt = nil
            return turned > Tuning.v("tapMoveDeg") ? .moved : .tap
        }
        return nil
    }
}

public struct PhoneSimOptions: Sendable {
    public var alongPct = 0.0
    /// Ground rising to the right, in percent.
    public var crossPct = 0.0
    public var offsetDeg: (Double, Double) = (0, 0)
    public var turnDeg = 180.0
    public var holdS = 2.2
    public var rateHz = 60.0
    public var noise = 0.004
    public var rockDeg = 0.0
    public var seed: UInt32 = 7
    public init() {}
}

/// Synthetic phone motion for the demo and the tests. Face down, read, turn, read.
public enum PhoneSim {
    public static func simulate(_ o: PhoneSimOptions) -> [MotionSample] {
        let hz = o.rateHz, hold = o.holdS, turn = o.turnDeg, noise = o.noise
        var r = SeededRandom(seed: o.seed)
        let sx = -sin(atan(o.crossPct / 100))
        let sy = sin(atan(o.alongPct / 100))
        let cx = sin(rad(o.offsetDeg.0)), cy = sin(rad(o.offsetDeg.1))
        var out: [MotionSample] = []
        var t = 0.0, psi = 0.0
        func frame(_ rate: Double, _ rock: Double = 0) {
            let c = cos(rad(psi)), s = sin(rad(psi))
            var x = c * sx + s * sy + cx
            var y = -s * sx + c * sy + cy
            if rock != 0 { x += sin(rad(rock)) * sin(t * 40); y += sin(rad(rock)) * cos(t * 37) }
            let z = -max(0, 1 - x * x - y * y).squareRoot()
            let a = V3(gravity * x + noise * r.gauss(), gravity * y + noise * r.gauss(), gravity * z + noise * r.gauss())
            let g = V3(0.05 * r.gauss(), 0.05 * r.gauss(), rate + 0.05 * r.gauss())
            out.append(MotionSample(t: t, acc: a, gyro: g))
            t += 1 / hz
        }
        for _ in 0..<Int((hold * hz).rounded(.up)) { frame(0) }
        let turnS = 1.2
        let nTurn = Int(jsRound(turnS * hz))
        for _ in 0..<nTurn { frame(turn / turnS); psi += turn / Double(nTurn) }
        psi = turn
        for _ in 0..<Int((hold * hz).rounded(.up)) { frame(0, o.rockDeg) }
        return out
    }
}

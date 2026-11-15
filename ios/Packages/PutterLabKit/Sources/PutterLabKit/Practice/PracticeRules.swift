import Foundation

/// Which sound plays. Three for the swing itself, one for the shape of the stroke.
public enum AlertSound: String, CaseIterable, Sendable { case face, tempo, speed, long, short, path }

public enum FaultMetric: String, Sendable {
    case face, arc, wobble, tempo, time, speed, long, short, backSpeed, back, follow, height
}

public struct Fault: Equatable, Identifiable, Sendable {
    public var id: String { metric.rawValue }
    public var metric: FaultMetric
    public var sound: AlertSound
    /// What is wrong, in a few words.
    public var label: String
    public var value: String
    public var range: String
}

/// The golfer's own recent good swings. Targets exist once enough swings are in.
public final class Baseline {
    private struct Row { var impact: Double; var back: Double; var backSpeed: Double }
    public enum Key { case impact, back, backSpeed }
    private var rows: [Row] = []
    private var keep: Int { max(5, Int(jsRound(Tuning.v("baselineSwings")))) }
    public init() {}
    public var count: Int { rows.count }
    public var ready: Bool { Double(rows.count) >= Tuning.v("baselineSwings") }
    public func add(_ m: ImpactMetrics) {
        rows.append(Row(impact: m.impactMs, back: m.backCm, backSpeed: m.backPeakMs))
        if rows.count > keep { rows.removeFirst() }
    }
    public func reset() { rows = [] }
    public func target(_ k: Key) -> Double? {
        guard ready else { return nil }
        let v: [Double]
        switch k {
        case .impact: v = rows.map(\.impact)
        case .back: v = rows.map(\.back)
        case .backSpeed: v = rows.map(\.backSpeed)
        }
        return median(v)
    }
}

public struct JudgeOptions {
    public var distanceM: Double
    public var metronomeMs: Double?
    public var baseline: Baseline
    /// The golfer's saved arc. No arc alert without it.
    public var shape: SwingShape?
    public init(distanceM: Double, metronomeMs: Double? = nil, baseline: Baseline, shape: SwingShape? = nil) {
        self.distanceM = distanceM; self.metronomeMs = metronomeMs; self.baseline = baseline; self.shape = shape
    }
}

public enum PracticeRules {
    /// A start-line error of this angle moves the ball this far off line at the hole. The limit keeps it in the window.
    public static func faceLimitDeg(distanceM: Double) -> Double {
        deg(atan(Tuning.v("faceWindowCm") / 100 / max(distanceM, 0.1)))
    }

    /// Speed, tempo and face twist. The only three judged with a ball in position, plus arc and distance when set.
    public static func judgeImpact(_ m: ImpactMetrics, _ o: JudgeOptions, leftHanded: Bool = false) -> [Fault] {
        var out: [Fault] = []
        let lim = faceLimitDeg(distanceM: o.distanceM)
        if abs(m.twistDeg) > lim {
            // Left of target is closed for a right-hander, open for a left-hander.
            let closed = leftHanded ? m.twistDeg < 0 : m.twistDeg > 0
            out.append(Fault(metric: .face, sound: .face, label: "Face \(closed ? "closed" : "open")",
                             value: "\(f1(abs(m.twistDeg)))°", range: "within \(f1(lim))°"))
        }
        if let shape = o.shape {
            let v = Arc.judge(topTwistDeg: m.topTwistDeg, shape: shape, tolDeg: Tuning.v("arcTolDeg"))
            if case let .off(arcDeg, flatter) = v {
                out.append(Fault(metric: .arc, sound: .path, label: flatter ? "Arc flatter than yours" : "Arc rounder than yours",
                                 value: "\(f1(arcDeg))°", range: "\(f1(shape.arcDeg))° ± \(f1(Tuning.v("arcTolDeg")))°"))
            }
        }
        let rt = Tuning.v("tempoRatio")
        let rtol = Tuning.v("tempoRatioTol")
        if abs(m.tempo - rt) > rtol {
            out.append(Fault(metric: .tempo, sound: .tempo, label: m.tempo > rt ? "Forward swing too quick" : "Forward swing too slow",
                             value: "\(f1(m.tempo)) : 1", range: "\(f1(rt)) ± \(f2(rtol)) : 1"))
        }
        if let ms = o.metronomeMs, ms > 0 {
            let want = ms / 1000
            let tol = Tuning.v("tempoTimeTolPct") / 100
            if abs(m.backS - want) / want > tol {
                out.append(Fault(metric: .time, sound: .tempo, label: m.backS > want ? "Backswing too slow" : "Backswing too quick",
                                 value: "\(f2(m.backS)) s", range: "\(f2(want)) s ± \(fixed(Tuning.v("tempoTimeTolPct"), 0))%"))
            }
        }
        if Tuning.v("distanceCheck") >= 0.5 {
            let roll = PuttPlanner.rollDistanceM(headSpeedMs: m.impactMs)
            let err = roll - o.distanceM
            let tol = Tuning.v("distanceTolM")
            // Half a millimetre of slack keeps an error of exactly the tolerance from being lost to rounding.
            if abs(err) >= tol - 0.0005 {
                out.append(Fault(metric: err > 0 ? .long : .short, sound: err > 0 ? .long : .short,
                                 label: err > 0 ? "Ball would finish long" : "Ball would finish short",
                                 value: "\(f1(roll)) m (\(err > 0 ? "+" : "")\(f1(err)))", range: "\(f1(o.distanceM)) m ± \(f1(tol))"))
            }
        }
        let t: Double? = Tuning.v("distanceCheck") >= 0.5 ? nil : o.baseline.target(.impact)
        if let t, t != 0 {
            let tol = Tuning.v("speedTolPct") / 100
            if abs(m.impactMs - t) / t > tol {
                out.append(Fault(metric: .speed, sound: .speed, label: m.impactMs > t ? "Too fast" : "Too slow",
                                 value: "\(f2(m.impactMs)) m/s", range: "\(f2(t)) m/s ± \(fixed(Tuning.v("speedTolPct"), 0))%"))
            }
        }
        return out
    }

    /// The rest of the swing. Judged only with no ball.
    public static func judgeStroke(_ m: SwingMetrics, _ o: JudgeOptions) -> [Fault] {
        var out: [Fault] = []
        let wob = StrokePath.analyseFace(m.trace, tolDeg: Tuning.v("faceWobbleDeg"))
        if !wob.ok {
            out.append(Fault(metric: .wobble, sound: .face,
                             label: "Face turned unevenly in the \(wob.phase == "back" ? "backswing" : "forward swing")",
                             value: "\(f1(wob.maxDeg))° off a smooth turn", range: "within \(f1(Tuning.v("faceWobbleDeg")))°"))
        }
        let tol = Tuning.v("backLenTolPct") / 100
        if let tb = o.baseline.target(.back), tb != 0, abs(m.backCm - tb) / tb > tol {
            out.append(Fault(metric: .back, sound: .path, label: m.backCm > tb ? "Backswing too long" : "Backswing too short",
                             value: "\(f1(m.backCm)) cm", range: "\(f1(tb)) cm ± \(fixed(Tuning.v("backLenTolPct"), 0))%"))
        }
        if let ts = o.baseline.target(.backSpeed), ts != 0, abs(m.backPeakMs - ts) / ts > Tuning.v("speedTolPct") / 100 {
            out.append(Fault(metric: .backSpeed, sound: .speed, label: m.backPeakMs > ts ? "Backswing too fast" : "Backswing too slow",
                             value: "\(f2(m.backPeakMs)) m/s", range: "\(f2(ts)) m/s ± \(fixed(Tuning.v("speedTolPct"), 0))%"))
        }
        let r = m.backCm > 0 ? m.followCm / m.backCm : 0
        if r < Tuning.v("followRatioMin") || r > Tuning.v("followRatioMax") {
            out.append(Fault(metric: .follow, sound: .path,
                             label: r < Tuning.v("followRatioMin") ? "Follow-through too short" : "Follow-through too long",
                             value: "\(f1(m.followCm)) cm (\(f2(r)) × back)",
                             range: "\(f2(Tuning.v("followRatioMin"))) to \(f2(Tuning.v("followRatioMax"))) × back"))
        }
        if m.vertCm > Tuning.v("vertMaxCm") {
            out.append(Fault(metric: .height, sound: .path, label: "Head moved up and down",
                             value: "\(f1(m.vertCm)) cm", range: "under \(f1(Tuning.v("vertMaxCm"))) cm"))
        }
        return out
    }
}

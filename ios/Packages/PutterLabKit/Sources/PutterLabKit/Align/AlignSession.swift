import Foundation
import Observation

public enum AlignPhase: String, Sendable { case measuring, plan, aligning }
public enum AlignUnits: String, Codable, CaseIterable, Sendable { case m, ft }
/// One reading at the ball, or several along the putt.
public enum AlignPoints: String, Codable, CaseIterable, Sendable { case one, multi }
public enum TapState: String, Sendable { case waiting, ok, moved }

public struct Spot: Identifiable, Equatable, Sendable {
    public enum Kind: String, Sendable { case ball, far, mid }
    public var id: Kind
    public var label: String
    /// Distance from the ball along the line, in metres.
    public var xM: Double
    public var solution: SlopeSolution?
    public var turnDeg: Double?
}

/// The phone's motion sensor. The app target implements this with CoreMotion.
@MainActor
public protocol PhoneMotionSource: AnyObject {
    var available: Bool { get }
    func start(_ handler: @escaping @MainActor (MotionSample) -> Void) throws
    func stop()
}

private struct SavedAlign: Codable { var units: AlignUnits = .m; var points: AlignPoints = .one }

/// The Align flow: read the slope with the phone face down, build a putt plan, then line the putter up with a tap.
@MainActor
@Observable
public final class AlignSession {
    public static let storageKey = "putterlab.align.v1"

    public private(set) var stage: FlowStage = .first
    public private(set) var phase: AlignPhase = .measuring
    public private(set) var message = "Place the phone face down on the green, camera end towards the hole."
    public private(set) var slope: SlopeSolution?
    public private(set) var turnDeg: Double?
    public private(set) var plan: Plan?
    /// Multi-point only: what a single reading at the ball would have given.
    public private(set) var ballOnlyPlan: Plan?
    public private(set) var spots: [Spot] = []
    public private(set) var active = 0
    public private(set) var tap: TapState = .waiting
    public private(set) var listening = false
    public private(set) var error: String?
    public var units: AlignUnits = .m { didSet { persist() } }
    public private(set) var points: AlignPoints = .one

    @ObservationIgnored private let flow = AlignFlow()
    @ObservationIgnored private var taps = TapDetector()
    @ObservationIgnored private let head: HeadSensor
    @ObservationIgnored private let motion: PhoneMotionSource
    @ObservationIgnored private let cues: CueOutput
    @ObservationIgnored private let store: KeyValueStoring
    @ObservationIgnored private var pointNote: String?
    @ObservationIgnored private var lastMotionAt = Date.distantPast
    @ObservationIgnored private var motionGen = 0
    @ObservationIgnored private var loading = true

    public init(head: HeadSensor, motion: PhoneMotionSource, cues: CueOutput, store: KeyValueStoring) {
        self.head = head; self.motion = motion; self.cues = cues; self.store = store
        if let d = store.data(forKey: AlignSession.storageKey), let s = try? JSONDecoder().decode(SavedAlign.self, from: d) {
            units = s.units; points = s.points
        }
        spots = AlignSession.defaultSpots(Tuning.v("distanceM"))
        loading = false
        syncView()
    }

    private func persist() {
        if loading { return }
        store.set(try? JSONEncoder().encode(SavedAlign(units: units, points: points)), forKey: AlignSession.storageKey)
    }

    /// The ball, and a point 2 m from the hole. A third point is added on request.
    public static func defaultSpots(_ distance: Double, withMid: Bool = false) -> [Spot] {
        let far = max(distance - 2, 0.5)
        var s: [Spot] = [
            Spot(id: .ball, label: "At the ball", xM: 0),
            Spot(id: .far, label: "2 m from the hole", xM: jsRound(far * 100) / 100),
        ]
        if withMid { s.append(Spot(id: .mid, label: "Middle, or the steepest spot", xM: jsRound(far / 2 * 100) / 100)) }
        return s
    }

    /// True when two measured points differ enough that a third reading would help.
    public static func wantsThird(_ spots: [Spot]) -> Bool {
        guard spots.count == 2, let a = spots[0].solution, let b = spots[1].solution else { return false }
        return max(abs(a.alongPct - b.alongPct), abs(a.crossPct - b.crossPct)) > Tuning.v("multiSuggestPct")
    }

    public var hasMid: Bool { spots.contains { $0.id == .mid } }
    public var motionAvailable: Bool { motion.available }

    private func syncView() {
        stage = flow.stage
        message = pointNote ?? flow.message
        slope = flow.result?.solution
        turnDeg = flow.result?.turnDeg
    }

    private func plansFor(_ spots: [Spot]) {
        let done = spots.filter { $0.solution != nil }
        guard let ball = done.first(where: { $0.id == .ball }) ?? done.first, let bs = ball.solution else { return }
        let dist = Tuning.v("distanceM"), stimp = Tuning.v("stimpFt")
        let one = PuttPlanner.plan(PlanIn(distanceM: dist, stimpFt: stimp, alongPct: bs.alongPct, crossPct: bs.crossPct))
        if points == .one { plan = one; ballOnlyPlan = nil; return }
        let profile = done.compactMap { s in s.solution.map { SlopePoint(xM: s.xM, alongPct: $0.alongPct, crossPct: $0.crossPct) } }
        plan = PuttPlanner.plan(PlanIn(distanceM: dist, stimpFt: stimp, alongPct: bs.alongPct, crossPct: bs.crossPct, profile: profile))
        ballOnlyPlan = one
    }

    private func handle(_ events: [FlowEvent]) {
        for e in events {
            switch e {
            case .firstDone: cues.beep(1); cues.buzz(ms: 60); pointNote = nil
            case .secondDone: cues.beep(2); cues.buzz(ms: 120)
            case .failed: cues.beep(3); cues.buzz(ms: 250)
            }
        }
        guard flow.stage == .done, let result = flow.result else { syncView(); return }
        if points == .one {
            spots = spots.enumerated().map { i, s in
                var s = s; if i == 0 { s.solution = result.solution; s.turnDeg = result.turnDeg }; return s
            }
            syncView()
            phase = .aligning
            plansFor(spots)
            return
        }
        // Multi point: keep this reading, then ask for the next one.
        spots = spots.enumerated().map { i, s in
            var s = s; if i == active { s.solution = result.solution; s.turnDeg = result.turnDeg }; return s
        }
        flow.reset()
        if let next = spots.firstIndex(where: { $0.solution == nil }) {
            pointNote = "Point stored. Next: \(spots[next].label.lowercased()). Lay the phone face down there."
            active = next
            syncView()
        } else {
            pointNote = nil
            syncView()
            phase = .plan
            message = "All points measured."
            plansFor(spots)
        }
    }

    private func feed(_ s: MotionSample) {
        if phase == .plan { return }
        if phase == .aligning {
            if let t = taps.push(s), tap == .waiting {
                tap = t == .tap ? .ok : .moved
                // The angle at the tap is the reference. Without a head stream it is zero.
                if t == .tap { captureReference() }
            }
            return
        }
        handle(flow.push(s))
    }

    private func captureReference() {
        guard let y = head.currentYaw else {
            tap = .waiting
            message = "The head sensor has not settled. Rest the putter still, then tap again."
            plog.warn("align", "tap before head sensor ready")
            return
        }
        head.reference.capture(yawDeg: y)
        cues.beep(1); cues.buzz(ms: 60)
        plog.info("align", "tap reference set", ["yaw": y])
    }

    private func fresh(withMid: Bool) {
        pointNote = nil
        syncView()
        phase = .measuring; plan = nil; ballOnlyPlan = nil; tap = .waiting; error = nil; active = 0
        spots = AlignSession.defaultSpots(Tuning.v("distanceM"), withMid: points == .multi && withMid)
    }

    // MARK: Controls

    public func setPoints(_ p: AlignPoints) {
        reset()
        points = p
        persist()
        fresh(withMid: false)
    }

    public func setSpotX(_ i: Int, _ xM: Double) {
        guard spots.indices.contains(i), spots[i].id != .ball else { return }
        spots[i].xM = xM
        if phase == .plan { plansFor(spots) }
    }

    public func addMid() {
        if hasMid || spots.count < 2 { return }
        let ball = spots[0], far = spots[1]
        spots.append(Spot(id: .mid, label: "Middle, or the steepest spot", xM: jsRound((ball.xM + far.xM) / 2 * 100) / 100))
        // Back to measuring so the new point gets its reading.
        pointNote = nil
        flow.reset()
        active = spots.firstIndex(where: { $0.solution == nil }) ?? 0
        phase = .measuring; plan = nil; ballOnlyPlan = nil; tap = .waiting
        syncView()
    }

    public func removeMid() {
        spots.removeAll { $0.id == .mid }
        active = 0
        if spots.allSatisfy({ $0.solution != nil }) { phase = .plan; plansFor(spots) }
    }

    public func measureAgain(_ i: Int) {
        guard spots.indices.contains(i) else { return }
        pointNote = nil
        flow.reset()
        head.reference.clear()
        spots[i].solution = nil; spots[i].turnDeg = nil
        active = i; phase = .measuring; plan = nil; ballOnlyPlan = nil; tap = .waiting
        syncView()
    }

    public func backAtBall() {
        if phase != .plan { return }
        taps = TapDetector()
        let ball = spots.first { $0.id == .ball }
        phase = .aligning; slope = ball?.solution; turnDeg = ball?.turnDeg; tap = .waiting
    }

    public func start() {
        stop()
        motionGen += 1
        let mine = motionGen
        flow.reset(); taps = TapDetector()
        fresh(withMid: hasMid)
        if !motion.available { error = "This device has no motion sensor. Use the simulation."; plog.warn("align", "no motion sensor"); return }
        do {
            try motion.start { [weak self] m in self?.lastMotionAt = Date(); self?.feed(m) }
            lastMotionAt = .distantPast
            listening = true
            plog.info("align", "phone motion started")
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 2_500_000_000)
                guard let self, mine == self.motionGen, self.lastMotionAt == .distantPast, self.listening else { return }
                self.error = "No motion data is arriving from this device. Use the simulation."
                plog.warn("align", "no motion events")
            }
        } catch {
            plog.warn("align", "phone motion failed", ["err": "\(error)"])
            self.error = error.localizedDescription
        }
    }

    public func stop() {
        motionGen += 1
        motion.stop()
        listening = false
    }

    public func runSim(_ o: PhoneSimOptions) {
        if phase != .measuring { return }
        stop()
        flow.reset(); taps = TapDetector()
        error = nil
        for s in PhoneSim.simulate(o) { feed(s) }
    }

    /// After a tap that moved the phone, listen for another one.
    public func retryTap() { if tap == .moved { tap = .waiting } }

    public func simulateTap(moved: Bool = false) {
        if phase != .aligning { return }
        tap = moved ? .moved : .ok
        if !moved { captureReference() }
    }

    public func reset() {
        stop()
        flow.reset(); taps = TapDetector(); head.reference.clear()
        fresh(withMid: hasMid)
    }
}

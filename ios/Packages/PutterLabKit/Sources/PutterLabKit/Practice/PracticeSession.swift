import Foundation
import Observation

public enum Drill: String, CaseIterable, Identifiable, Sendable {
    case free, ladder
    public var id: String { rawValue }
    public var label: String { self == .free ? "Free practice" : "Ladder drill" }
}

public enum PracticePhase: String, Sendable { case off, connecting, settling, ready, swinging }

public struct CalibRowState: Identifiable, Equatable, Sendable {
    public var id: Int
    public var headMs: Double
    public var rollM: Double?
}

public struct LastSwing: Equatable, Sendable {
    public var n: Int
    public var m: ImpactMetrics
    /// Set once the follow-through has been measured too.
    public var full: SwingMetrics?
    public var faults: [Fault]
    public var ball: Bool
    /// True while speed and length targets are still being learned.
    public var learning: Bool
}

public struct PracticeTarget: Equatable, Sendable {
    public var impactMs: Double?
    public var backCm: Double?
}

private struct SavedPractice: Codable {
    var ballPresent = true
    var metronomeOn = true
    var intervalMs = 700.0
    var sound: TickSound = .wood
    var speak = true
    var volume = 0.8
    var shape: SwingShape?
}

/// What was true when the swing began, so a mode switch mid-swing cannot count it twice.
private struct SwingContext { var ball: Bool; var drill: Drill; var calibrating: Bool; var measuring: Bool }

/// The practice session: connects the sensor stream to the swing tracker, judges each swing, plays the cues and
/// keeps the session record. A port of the web app's practice store.
@MainActor
@Observable
public final class PracticeSession {
    public static let intervalMin = 300.0
    public static let intervalMax = 2000.0
    public static let storageKey = "putterlab.practice.v1"
    public static let learnSwings = 3

    // Observable state
    public private(set) var running = false
    public private(set) var phase: PracticePhase = .off
    public var ballPresent = true { didSet { persist() } }
    public private(set) var shape: SwingShape?
    public private(set) var measuringArc = false
    /// Arc angle of each measured swing, degrees.
    public private(set) var arcSwings: [Double] = []
    public var metronomeOn = true { didSet { persist(); metronomeChanged() } }
    public private(set) var intervalMs = 700.0
    public var sound: TickSound = .wood { didSet { persist(); currentSound = sound } }
    public private(set) var message = "Press Start, then rest the putter still at address."
    public private(set) var last: LastSwing?
    public private(set) var swings = 0
    /// The last 12 swings of this session, oldest first.
    public private(set) var recent: [SwingDot] = []
    public private(set) var inRange = 0
    public private(set) var faultCounts: [String: Int] = [:]
    public private(set) var history: [SessionRecord] = []
    public private(set) var drill: Drill = .free
    public private(set) var ladder = LadderState()
    public private(set) var ladderLast: (attempt: Attempt, event: LadderEvent)?
    public var speak = true { didSet { persist() } }
    public private(set) var volume = 0.8
    public private(set) var calibrating = false
    public private(set) var calib: [CalibRowState] = []
    public private(set) var learned = 0
    public private(set) var target = PracticeTarget()

    // Dependencies
    @ObservationIgnored public let head: HeadSensor
    @ObservationIgnored private let settings: SettingsModel
    @ObservationIgnored private let store: KeyValueStoring
    @ObservationIgnored private let cues: CueOutput

    @ObservationIgnored private let tracker = SwingTracker()
    @ObservationIgnored private let baseline = Baseline()
    @ObservationIgnored private let stats = SessionStats()
    @ObservationIgnored private var sessionId: Double?
    @ObservationIgnored private var token: Int?
    @ObservationIgnored private var ctx: SwingContext?
    @ObservationIgnored private var calibId = 0
    @ObservationIgnored private var currentSound: TickSound = .wood
    @ObservationIgnored private var metronome: Metronome?
    @ObservationIgnored private var loading = true
    @ObservationIgnored private var tickBridge: TickBridge?

    public init(head: HeadSensor, settings: SettingsModel, store: KeyValueStoring, cues: CueOutput) {
        self.head = head; self.settings = settings; self.store = store; self.cues = cues
        let saved = PracticeSession.load(store)
        ballPresent = saved.ballPresent; metronomeOn = saved.metronomeOn
        intervalMs = PracticeSession.clampMs(saved.intervalMs)
        sound = saved.sound; currentSound = saved.sound
        speak = saved.speak; volume = saved.volume; shape = Arc.normalise(saved.shape)
        history = PracticeHistory.load(store)
        cues.setVolume(volume)
        let bridge = TickBridge(cues: cues) { [weak self] in self?.currentSound ?? .wood }
        tickBridge = bridge
        metronome = Metronome(io: bridge)
        loading = false
    }

    // MARK: Persistence

    static func clampMs(_ ms: Double) -> Double { min(intervalMax, max(intervalMin, (ms / 10).rounded() * 10)) }

    private static func load(_ store: KeyValueStoring) -> SavedPractice {
        guard let d = store.data(forKey: storageKey), var v = try? JSONDecoder().decode(SavedPractice.self, from: d) else { return SavedPractice() }
        if !(v.volume >= 0 && v.volume <= 1) { v.volume = 0.8 }
        return v
    }
    private func persist() {
        if loading { return }
        let s = SavedPractice(ballPresent: ballPresent, metronomeOn: metronomeOn, intervalMs: intervalMs, sound: sound,
                              speak: speak, volume: volume, shape: shape)
        store.set(try? JSONEncoder().encode(s), forKey: PracticeSession.storageKey)
    }

    // MARK: Helpers

    public var bpm: Int { Int(jsRound(60000 / intervalMs)) }
    private func targets() -> PracticeTarget { PracticeTarget(impactMs: baseline.target(.impact), backCm: baseline.target(.back)) }
    private func judgeOptions() -> JudgeOptions {
        JudgeOptions(distanceM: Tuning.v("distanceM"), metronomeMs: metronomeOn ? intervalMs : nil, baseline: baseline, shape: shape)
    }
    private var leftHanded: Bool { Handedness.isLeftHanded() }

    /// Sounds for the faults, each kind once, in a fixed order, one after another.
    private func alertFor(_ faults: [Fault]) {
        let order: [AlertSound] = [.face, .tempo, .speed, .long, .short, .path]
        let kinds = order.filter { k in faults.contains { $0.sound == k } }
        for (i, k) in kinds.enumerated() { cues.playAlert(k, delayS: Double(i) * 0.45) }
        cues.buzz(ms: kinds.count > 1 ? 200 : 100)
    }

    // MARK: Scoring

    /// Record a scored swing, play the sounds, then let it count towards the target.
    private func score(_ m: ImpactMetrics, full: SwingMetrics?, faults: [Fault]) {
        let wasLearning = !baseline.ready
        if !faults.isEmpty { alertFor(faults) }
        // Early swings set the target whatever they look like. After that only clean swings move it.
        if wasLearning || faults.isEmpty { baseline.add(m) }
        var counts = faultCounts
        for f in faults { counts[f.metric.rawValue, default: 0] += 1 }
        if sessionId == nil { sessionId = (Date().timeIntervalSince1970 * 1000).rounded() }
        stats.add(m, ball: ballPresent)
        swings += 1
        if faults.isEmpty { inRange += 1 }
        faultCounts = counts
        learned = baseline.count
        target = targets()
        last = LastSwing(n: swings, m: m, full: full, faults: faults, ball: ballPresent, learning: wasLearning)
        recent.append(SwingDot(id: swings, inRange: faults.isEmpty, faceDeg: m.twistDeg, tempo: m.tempo))
        if recent.count > 12 { recent.removeFirst(recent.count - 12) }
        saveHistory()
    }

    /// Saved after every swing, so nothing is lost if the screen is closed without pressing Stop.
    private func saveHistory() {
        guard let id = sessionId else { return }
        let rec = stats.record(id: id, swings: swings, inRange: inRange, faultCounts: faultCounts,
                               distanceM: Tuning.v("distanceM"), intervalMs: metronomeOn ? intervalMs : nil)
        history = PracticeHistory.upsert(history, rec)
        PracticeHistory.save(history, to: store)
    }

    private func announce(_ rung: Int) {
        if speak { cues.say("Rung \(rung + 1). \(f1(Ladder.rungDistanceM(rung))) metres.") }
    }

    private func ladderScore(_ impactMs: Double) {
        let rollM = PuttPlanner.rollDistanceM(headSpeedMs: impactMs)
        if ladder.done { message = "Ladder complete. Restart to go again."; return }
        let r = Ladder.step(ladder, rollM: rollM)
        ladder = r.state
        ladderLast = (r.attempt, r.event)
        plog.info("ladder", "step", ["event": r.event.rawValue, "rung": r.state.rung, "rollM": rollM])
        switch r.event {
        case .done: cues.playClimb(finished: true); cues.buzz(ms: 200); if speak { cues.say("Ladder complete.") }
        case .climb: cues.playClimb(finished: false); cues.buzz(ms: 60); announce(r.state.rung)
        case .long, .dropLong: cues.playAlert(.long, delayS: 0); cues.buzz(ms: 100); if r.event == .dropLong { announce(r.state.rung) }
        case .short, .dropShort: cues.playAlert(.short, delayS: 0); cues.buzz(ms: 100); if r.event == .dropShort { announce(r.state.rung) }
        }
    }

    private func onEvent(_ e: SwingEvent) {
        let c = ctx ?? SwingContext(ball: ballPresent, drill: drill, calibrating: calibrating, measuring: measuringArc)
        switch e {
        case .ready:
            phase = .ready; message = "Ready. Swing when you like."
        case .start:
            ctx = SwingContext(ball: ballPresent, drill: drill, calibrating: calibrating, measuring: measuringArc)
            phase = .swinging; message = ""
        case .impact(let m):
            plog.debug("swing", "impact", ["impactMs": m.impactMs, "backCm": m.backCm])
            if c.measuring {
                let arc = Arc.arcOf(m.topTwistDeg)
                arcSwings = Array((arcSwings + [arc]).suffix(20))
                plog.info("arc", "measured", ["arc": arc, "n": arcSwings.count])
                return
            }
            if c.calibrating { calibId += 1; calib.append(CalibRowState(id: calibId, headMs: m.impactMs, rollM: nil)); return }
            if c.drill == .ladder { ladderScore(m.impactMs); return }
            // With a ball in position the impact metrics are judged now, so the sound comes at impact.
            if c.ball { score(m, full: nil, faults: PracticeRules.judgeImpact(m, judgeOptions(), leftHanded: leftHanded)) }
        case .end(let m):
            ctx = nil
            if c.measuring || c.calibrating || c.drill == .ladder { phase = .settling; message = "Hold still for the next swing."; return }
            if c.ball {
                if var l = last, l.full == nil { l.full = m; last = l }
            } else {
                let o = judgeOptions()
                score(m.impact, full: m, faults: PracticeRules.judgeImpact(m.impact, o, leftHanded: leftHanded) + PracticeRules.judgeStroke(m, o))
            }
            phase = .settling; message = "Hold still for the next swing."
        case .ignored(let why):
            ctx = nil
            plog.debug("swing", "ignored", ["why": why])
            phase = .settling; message = "\(why) Hold still."
        }
    }

    // MARK: Start and stop

    public var canStart: Bool { head.source != .none }

    public func start() {
        if running || phase == .connecting { return }
        cues.unlock()
        if head.source == .none {
            message = "Connect the head sensor first, or use the simulated putter."
            return
        }
        tracker.reset()
        ctx = nil
        if let t = token { head.unsubscribe(t) }
        token = head.subscribe { [weak self] acc, gyro, dt in
            guard let self else { return }
            for e in self.tracker.push(acc: acc, gyro: gyro, dt: dt) { self.onEvent(e) }
        }
        cues.holdScreenOn(true)
        if metronomeOn { metronome?.start(intervalMs: intervalMs) }
        plog.info("practice", "start", ["source": head.source.rawValue, "ball": ballPresent, "drill": drill.rawValue])
        running = true
        phase = .settling
        message = head.source == .sim ? message : "Hold the putter still at address."
    }

    public func stop() {
        if let t = token { head.unsubscribe(t); token = nil }
        ctx = nil
        metronome?.stop()
        // Measuring switches alerts off, so it must not outlive the session. The swings taken so far stay for saving.
        if measuringArc { measuringArc = false }
        cues.holdScreenOn(false)
        if running { plog.info("practice", "stop", ["swings": swings]) }
        running = false; phase = .off
        message = "Stopped. Press Start to carry on."
    }

    /// The sensor came back after a drop. The swing in progress, if any, is gone, so start from a settled state.
    public func sensorReconnected() {
        guard running else { return }
        tracker.reset(); ctx = nil
        phase = .settling; message = "Sensor reconnected. Hold the putter still."
    }

    /// Called by the app when the sensor drops out for good while practising.
    public func sensorLost() {
        if running {
            plog.warn("practice", "sensor lost, stopping")
            stop()
            message = "Sensor lost. Reconnect it, then press Start."
        }
    }

    // MARK: Controls

    private func metronomeChanged() {
        if loading || !running { return }
        if metronomeOn { metronome?.start(intervalMs: intervalMs) } else { metronome?.stop() }
    }
    public func setIntervalMs(_ ms: Double) {
        let v = PracticeSession.clampMs(ms)
        intervalMs = v; persist()
        metronome?.setInterval(ms: v)
    }
    public func previewSound(_ s: TickSound) {
        sound = s
        if let t = cues.now { cues.scheduleTick(s, at: t + 0.02) }
    }
    public func useLastBackswing() { if let l = last { setIntervalMs(l.m.backS * 1000) } }
    public func resetTarget() { baseline.reset(); learned = 0; target = targets() }
    public func clearSession() {
        baseline.reset(); stats.reset(); sessionId = nil
        swings = 0; inRange = 0; faultCounts = [:]; learned = 0; target = targets(); last = nil; recent = []
    }
    public func clearHistory() { history = []; store.set(nil, forKey: PracticeHistory.key) }
    public func setDrill(_ d: Drill) {
        drill = d; ladder = LadderState(); ladderLast = nil
        if d == .ladder && running { announce(0) }
    }
    public func restartLadder() { ladder = LadderState(); ladderLast = nil; if running { announce(0) } }
    public func setVolume(_ v: Double) {
        let x = min(1, max(0, v.isFinite ? v : 0.8))
        volume = x; cues.setVolume(x); persist()
    }
    public func testAlert(_ k: AlertSound) { cues.unlock(); cues.playAlert(k, delayS: 0); cues.buzz(ms: 60) }

    // MARK: Arc

    public func startArcMeasure() {
        measuringArc = true; arcSwings = []
        message = "Measuring your arc. Alerts are off. Swing as you normally do."
        plog.info("arc", "measure start")
    }
    public func stopArcMeasure() { measuringArc = false; arcSwings = [] }
    /// Saves the median of the measured swings. Returns a message if there are too few.
    public func saveMeasuredArc() -> String? {
        guard let s = Arc.fit(arcSwings) else { return "Take at least \(Arc.minSwings) swings first." }
        shape = s; measuringArc = false; arcSwings = []
        persist()
        plog.info("arc", "saved", ["arcDeg": s.arcDeg, "n": s.n])
        return nil
    }
    /// Sets the arc by hand, or clears it with nil.
    public func setArc(_ arcDeg: Double?) {
        shape = arcDeg.map { SwingShape(arcDeg: min(60, max(0, $0)), spreadDeg: nil, n: 0) }
        persist()
        plog.info("arc", "set by hand", ["arcDeg": arcDeg.map { "\($0)" } ?? "none"])
    }

    // MARK: Roll calibration

    public func startCalibration() {
        if measuringArc { measuringArc = false; arcSwings = [] }
        calibrating = true; calib = []; message = "Calibrating. Alerts are off."
    }
    public func stopCalibration() { calibrating = false; calib = [] }
    public func setCalibRoll(_ id: Int, _ m: Double?) { calib = calib.map { $0.id == id ? CalibRowState(id: $0.id, headMs: $0.headMs, rollM: m) : $0 } }
    public func removeCalib(_ id: Int) { calib.removeAll { $0.id == id } }
    /// Fits the ratio and saves it to settings. Returns an error message, or nil on success.
    public func applyCalibration() -> String? {
        let rows = calib.compactMap { r -> CalibRow? in
            guard let m = r.rollM, m > 0 else { return nil }
            return CalibRow(headMs: r.headMs, rollM: m)
        }
        guard let fit = RollCalib.fitRatio(rows) else { return "Enter the roll distance for at least 3 putts." }
        if let err = settings.set("impactRatio", jsRound(fit.ratio * 100) / 100) { return "\(err) Check the distances, then try again." }
        calibrating = false; calib = []
        return nil
    }

    // MARK: Simulated swings

    /// Simulated swing that would roll this far on the current green.
    public func simRoll(_ m: Double) {
        let b = PuttPlanner.headSpeedForRollM(m) * 2 * 0.35 / .pi * 100
        var o = SwingSimOptions(); o.backCm = b; o.followCm = b
        simSwing(o)
    }
    public func simSwing(_ o: SwingSimOptions = SwingSimOptions()) {
        if !running { return }
        head.simFeed(SwingSim.simulate(o))
    }
}

/// Bridges the metronome's clock and tick calls to the cue output.
@MainActor
private final class TickBridge: TickIo {
    let cues: CueOutput
    let sound: () -> TickSound
    init(cues: CueOutput, sound: @escaping () -> TickSound) { self.cues = cues; self.sound = sound }
    func now() -> Double { cues.now ?? ProcessInfo.processInfo.systemUptime }
    func tick(at: Double) { cues.scheduleTick(sound(), at: at) }
}

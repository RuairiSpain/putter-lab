import Foundation
import Observation

public enum HeadSource: String, Sendable { case none, ble, sim }

/// A connected Bluetooth sensor. The app target implements this with CoreBluetooth.
@MainActor
public protocol SensorLink: AnyObject {
    var label: String { get }
    /// Begin notifications. `onData` is called on the main actor with raw bytes.
    func start(onData: @escaping @MainActor (Data) -> Void, onLost: @escaping @MainActor (String) -> Void) async throws
    func stop() async
    /// Re-establish the same sensor after an unexpected drop. Throws if it cannot be reached.
    func reconnect() async throws
}

public typealias SampleListener = @MainActor (_ acc: V3, _ gyro: V3, _ dt: Double) -> Void

/// The head sensor as a live face angle. The source is a real Bluetooth link or a simulated putter.
@MainActor
@Observable
public final class HeadSensor {
    /// Below this packet rate the integration is too coarse to trust.
    public static let minRateHz = 150.0
    static let simRateHz = 200.0

    public private(set) var source: HeadSource = .none
    public private(set) var status = "No head sensor connected."
    public private(set) var connecting = false
    /// True while the app is trying to win back a sensor that dropped out.
    public private(set) var reconnecting = false
    public private(set) var ready = false
    public private(set) var yawDeg = 0.0
    public private(set) var still = false
    public private(set) var delta: Double?
    public private(set) var band: AlignBand = .out
    /// Measured packet rate of a Bluetooth sensor, or nil until known.
    public private(set) var rateHz: Int?
    /// True when the measured rate is below the minimum. Scoring is refused.
    public private(set) var lowRate = false
    public var label: String { link?.label ?? "" }

    @ObservationIgnored public let reference = AlignReference()
    @ObservationIgnored private let tracker = HeadTracker()
    @ObservationIgnored private var parser = WitMotionParser()
    @ObservationIgnored private var link: SensorLink?
    @ObservationIgnored private var clock = 0.0
    @ObservationIgnored private var gen = 0
    @ObservationIgnored private let meter = RateMeter()
    @ObservationIgnored private var dt = 1 / HeadSensor.simRateHz
    @ObservationIgnored private var lastRateSet = 0.0
    @ObservationIgnored private var lastRateLog = 0.0
    @ObservationIgnored private var listeners: [Int: SampleListener] = [:]
    @ObservationIgnored private var nextToken = 0
    /// The latest values, updated for every sample. The observable copies above are refreshed at about 30 Hz,
    /// so a screen watching them is not redrawn 200 times a second.
    @ObservationIgnored private var liveYaw = 0.0
    @ObservationIgnored private var liveReady = false
    @ObservationIgnored private var liveStill = false
    @ObservationIgnored private var liveDelta: Double?
    @ObservationIgnored private var liveBand: AlignBand = .out
    @ObservationIgnored private var lastPublish = -1.0
    @ObservationIgnored private var reconnectTask: Task<Void, Never>?
    static let publishIntervalS = 1.0 / 30
    static let defaultReconnectDelaysMs: [UInt64] = [300, 1000, 2500]
    @ObservationIgnored var reconnectDelaysMs = HeadSensor.defaultReconnectDelaysMs

    public init() {}

    /// Face angle for the Align flow. Nil when there is no sensor or it has not settled.
    public var currentYaw: Double? { source == .none ? 0 : (liveReady ? liveYaw : nil) }

    private func step(_ acc: V3, _ gyro: V3) {
        for fn in listeners.values { fn(acc, gyro, dt) }
        let s = tracker.push(acc: acc, gyro: gyro, dt: dt)
        clock += dt
        let r = s.ready ? reference.check(yawDeg: s.yawDeg, t: clock, still: s.still) : (delta: nil, band: AlignBand.out)
        liveReady = s.ready; liveYaw = s.yawDeg; liveStill = s.still; liveDelta = r.delta; liveBand = r.band
        // State changes reach the screen at once. The steady stream of angles is thinned.
        if s.ready != ready || s.still != still || r.band != band || clock - lastPublish >= HeadSensor.publishIntervalS {
            publish()
        }
    }

    /// Copy the live values to the observable properties. Only values that changed are written.
    private func publish() {
        lastPublish = clock
        if ready != liveReady { ready = liveReady }
        if still != liveStill { still = liveStill }
        if band != liveBand { band = liveBand }
        if delta != liveDelta { delta = liveDelta }
        if yawDeg != liveYaw { yawDeg = liveYaw }
    }

    private func resetState() {
        tracker.reset(); clock = 0; dt = 1 / HeadSensor.simRateHz; meter.reset(); reference.clear()
        liveReady = false; liveYaw = 0; liveStill = false; liveDelta = nil; liveBand = .out; lastPublish = -1
    }
    private func idle(_ message: String) {
        source = .none; ready = false; yawDeg = 0; still = false; delta = nil; band = .out
        liveReady = false; liveYaw = 0; liveStill = false; liveDelta = nil; liveBand = .out
        rateHz = nil; lowRate = false; connecting = false; reconnecting = false; status = message
    }

    /// Receive every sample, from Bluetooth or the simulator. Returns a token for `unsubscribe`.
    @discardableResult
    public func subscribe(_ fn: @escaping SampleListener) -> Int {
        nextToken += 1; listeners[nextToken] = fn; return nextToken
    }
    public func unsubscribe(_ token: Int) { listeners.removeValue(forKey: token) }

    /// Use a sensor the caller has already picked.
    public func attach(_ started: SensorLink) async {
        if connecting { return }
        gen += 1
        let mine = gen
        reconnectTask?.cancel(); reconnectTask = nil
        if source == .sim { clear() }
        connecting = true
        // A second sensor replaces the first. Release the old link so its connection and closures end.
        if link != nil { await drop() }
        let t0 = ProcessInfo.processInfo.systemUptime
        do {
            link = started
            parser = WitMotionParser()
            resetState()
            try await started.start(onData: { [weak self] bytes in self?.receive(bytes, from: started) },
                                    onLost: { [weak self] why in self?.lost(why, from: started) })
            if mine != gen { await started.stop(); if link === started { link = nil }; return }
            plog.info("head", "connected", ["label": started.label, "ms": (ProcessInfo.processInfo.systemUptime - t0) * 1000])
            source = .ble; connecting = false
            status = "Connected. Rest the putter still to start."
        } catch {
            // A newer attempt or a disconnect owns the state now. Only clean up when this attempt is still current.
            await started.stop()
            if mine == gen {
                plog.error("head", "connect failed", ["err": "\(error)"])
                link = nil
                idle("Could not connect: \(error.localizedDescription)")
            }
        }
    }

    private func receive(_ bytes: Data, from started: SensorLink) {
        guard link === started else { return }
        let samples = parser.feed(bytes)
        let now = ProcessInfo.processInfo.systemUptime * 1000
        meter.add(samples.count, nowMs: now)
        if let hz = meter.rateHz() {
            dt = 1 / min(400, max(20, hz))
            if now - lastRateSet > 1000 {
                lastRateSet = now
                let low = hz < HeadSensor.minRateHz
                if low != lowRate || rateHz == nil { rateHz = Int(jsRound(hz)); lowRate = low }
            }
            if now - lastRateLog > 5000 {
                lastRateLog = now
                plog.info("ble", "rate", ["hz": hz, "packets": parser.stats.packets, "skipped": parser.stats.skippedBytes, "falseHeaders": parser.stats.falseHeaders])
            }
        }
        for s in samples { step(s.acc, s.gyro) }
    }

    private func lost(_ why: String, from started: SensorLink) {
        guard link === started, !reconnecting else { return }
        plog.warn("head", "sensor lost", ["why": why])
        resetState()
        ready = false; still = false; delta = nil; band = .out; yawDeg = 0
        reconnecting = true
        status = "Sensor dropped out. Reconnecting."
        let mine = gen
        reconnectTask = Task { [weak self] in await self?.winBack(started, generation: mine) }
    }

    /// Try again a few times with growing gaps. A sensor that was knocked out of range or woke late usually returns.
    private func winBack(_ started: SensorLink, generation mine: Int) async {
        for (i, ms) in reconnectDelaysMs.enumerated() {
            try? await Task.sleep(nanoseconds: ms * 1_000_000)
            guard !Task.isCancelled, mine == gen, link === started else { return }
            do {
                try await started.reconnect()
                guard !Task.isCancelled, mine == gen, link === started else { return }
                parser = WitMotionParser()
                resetState()
                reconnecting = false
                status = "Reconnected. Rest the putter still to start."
                plog.info("head", "reconnected", ["attempt": i + 1])
                return
            } catch {
                plog.warn("head", "reconnect failed", ["attempt": i + 1, "err": "\(error)"])
            }
        }
        guard mine == gen, link === started else { return }
        link = nil
        await started.stop()
        guard mine == gen else { return }
        idle("Sensor lost. Move the putter close and connect again.")
    }

    private func drop() async {
        let l = link
        link = nil
        await l?.stop()
    }

    public func disconnect() async {
        gen += 1
        reconnectTask?.cancel(); reconnectTask = nil
        await drop()
        resetState()
        plog.info("head", "disconnected")
        idle("No head sensor connected.")
    }

    public func clear() { resetState(); idle("No head sensor connected.") }

    // MARK: Simulated putter

    private func simSteps(_ rateDps: Double, _ seconds: Double) {
        let n = Int(jsRound(seconds * HeadSensor.simRateHz))
        if n > 0 { for _ in 0..<n { step(V3(0, 0, 1), V3(0, 0, rateDps)) } }
        publish()
    }
    private func enterSim() -> Bool {
        if source == .ble { return false }
        if source == .none { resetState(); source = .sim; status = "Simulated putter." }
        return true
    }
    /// Simulated putter: sits still for `stillS`.
    public func simStill(_ stillS: Double) { if enterSim() { simSteps(0, stillS) } }
    /// Simulated putter: turns by `deg` (positive left) over `turnS`, then sits still for `stillS`.
    public func simTurn(_ deg: Double, turnS: Double = 0.4, stillS: Double = 0.8) {
        guard enterSim() else { return }
        simSteps(deg / turnS, turnS)
        simSteps(0, stillS)
    }
    /// Simulated putter: feed ready-made samples.
    public func simFeed(_ samples: [SimSample]) {
        guard enterSim() else { return }
        for x in samples { step(x.acc, x.gyro) }
        publish()
    }
}

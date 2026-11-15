import Foundation

@MainActor
public protocol TickIo: AnyObject {
    /// Audio clock, seconds.
    func now() -> Double
    func tick(at: Double)
}

/// Schedules ticks ahead on the audio clock, so a busy screen does not make them uneven. Call from the main thread.
@MainActor
public final class Metronome {
    private var timer: Timer?
    private var next = 0.0
    private var gapS = 0.7
    private weak var io: TickIo?
    private let lookaheadS: Double
    public init(io: TickIo, lookaheadS: Double = 0.2) { self.io = io; self.lookaheadS = lookaheadS }

    public var running: Bool { timer != nil }

    public func start(intervalMs: Double) {
        stop()
        if intervalMs.isFinite && intervalMs >= 100 { gapS = intervalMs / 1000 }
        guard let io else { return }
        next = io.now() + 0.05
        pump()
        let t = Timer(timeInterval: 0.05, repeats: true) { [weak self] _ in self?.pump() }
        RunLoop.main.add(t, forMode: .common)
        timer = t
    }
    /// Change the interval. The next tick keeps its time and the ones after follow the new gap.
    public func setInterval(ms: Double) { if ms.isFinite && ms >= 100 { gapS = ms / 1000 } }
    public func stop() { timer?.invalidate(); timer = nil }

    func pump() {
        guard let io else { return }
        let now = io.now()
        // A throttled timer must not release the missed ticks all at once.
        if next < now - 0.1 { next = now + 0.05 }
        let limit = now + lookaheadS
        while next < limit { io.tick(at: next); next += gapS }
    }
}

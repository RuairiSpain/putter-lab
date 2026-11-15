import Foundation

/// Measures the real packet rate of a sensor from arrival times. Packets arrive in bursts, so the rate is packets
/// over elapsed time across a sliding window. The integration step must match this rate or speed and distance
/// come out wrong in proportion.
public final class RateMeter {
    private var marks: [(t: Double, total: Double)] = []
    private var total = 0.0
    private let windowMs: Double
    public init(windowMs: Double = 2000) { self.windowMs = windowMs }

    public func add(_ n: Int, nowMs: Double) {
        if !(n > 0) || !nowMs.isFinite { return }
        total += Double(n)
        marks.append((nowMs, total))
        let cut = nowMs - windowMs
        while marks.count > 2 && marks[1].t < cut { marks.removeFirst() }
    }
    /// Packets per second, or nil until about half a second of data has been seen.
    public func rateHz() -> Double? {
        guard marks.count >= 2, let a = marks.first, let b = marks.last else { return nil }
        let dt = (b.t - a.t) / 1000
        if dt < 0.5 { return nil }
        return (b.total - a.total) / dt
    }
    public func reset() { marks = []; total = 0 }
}

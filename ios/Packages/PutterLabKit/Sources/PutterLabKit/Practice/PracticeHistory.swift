import Foundation

/// A saved practice session. One record per session, updated after every swing, so leaving the screen loses nothing.
public struct SessionRecord: Codable, Identifiable, Equatable, Sendable {
    /// Start time, milliseconds since 1970. Also the id.
    public var id: Double
    public var swings: Int
    public var inRange: Int
    public var ballSwings: Int
    public var noBallSwings: Int
    public var faultCounts: [String: Int]
    public var distanceM: Double
    public var intervalMs: Double?
    public var meanImpactMs: Double
    public var meanTempo: Double
    /// Mean size of the face twist, degrees.
    public var meanTwistDeg: Double
    public var meanBackCm: Double
    /// Mean arc angle, degrees.
    public var meanArcDeg: Double

    public var inRangePct: Double { swings > 0 ? 100 * Double(inRange) / Double(swings) : 0 }
    public var commonestFault: (String, Int)? {
        faultCounts.sorted { $0.value == $1.value ? $0.key < $1.key : $0.value > $1.value }.first.map { ($0.key, $0.value) }
    }
    public var date: Date { Date(timeIntervalSince1970: id / 1000) }
}

public enum PracticeHistory {
    public static let key = "putterlab.practice.sessions.v1"
    public static let maxCount = 60

    public static func load(_ store: KeyValueStoring) -> [SessionRecord] {
        guard let d = store.data(forKey: key), let v = try? JSONDecoder().decode([SessionRecord].self, from: d) else { return [] }
        return v.filter { $0.id.isFinite && $0.swings >= 0 }
    }
    public static func save(_ list: [SessionRecord], to store: KeyValueStoring) {
        store.set(try? JSONEncoder().encode(list), forKey: key)
    }
    /// Insert or replace by id. Newest first, capped.
    public static func upsert(_ list: [SessionRecord], _ rec: SessionRecord) -> [SessionRecord] {
        let rest = list.filter { $0.id != rec.id }
        return Array(([rec] + rest).sorted { $0.id > $1.id }.prefix(maxCount))
    }
}

/// Running averages for the session in progress.
public final class SessionStats {
    private var n = 0
    private var impact = 0.0, tempo = 0.0, twist = 0.0, back = 0.0, arc = 0.0
    public private(set) var ball = 0
    public private(set) var noBall = 0
    public init() {}
    public var count: Int { n }
    public func add(_ m: ImpactMetrics, ball isBall: Bool) {
        n += 1
        impact += m.impactMs; tempo += m.tempo; twist += abs(m.twistDeg); back += m.backCm; arc += abs(m.topTwistDeg)
        if isBall { ball += 1 } else { noBall += 1 }
    }
    public func reset() { n = 0; impact = 0; tempo = 0; twist = 0; back = 0; arc = 0; ball = 0; noBall = 0 }
    public func record(id: Double, swings: Int, inRange: Int, faultCounts: [String: Int], distanceM: Double, intervalMs: Double?) -> SessionRecord {
        let d = Double(n == 0 ? 1 : n)
        return SessionRecord(id: id, swings: swings, inRange: inRange, ballSwings: ball, noBallSwings: noBall, faultCounts: faultCounts,
                             distanceM: distanceM, intervalMs: intervalMs, meanImpactMs: impact / d, meanTempo: tempo / d,
                             meanTwistDeg: twist / d, meanBackCm: back / d, meanArcDeg: arc / d)
    }
}

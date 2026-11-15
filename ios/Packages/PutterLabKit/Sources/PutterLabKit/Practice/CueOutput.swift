import Foundation

public enum TickSound: String, CaseIterable, Codable, Identifiable, Sendable {
    case wood, tick, soft
    public var id: String { rawValue }
    public var label: String {
        switch self { case .wood: "Wood block"; case .tick: "Click"; case .soft: "Soft tone" }
    }
}

extension AlertSound {
    public var label: String {
        switch self {
        case .face: "Face"; case .tempo: "Tempo"; case .long: "Long"
        case .short: "Short"; case .speed: "Speed"; case .path: "Arc and path"
        }
    }
}

/// Everything the practice session needs from the device: sound, speech, vibration and keeping the screen awake.
@MainActor
public protocol CueOutput: AnyObject {
    /// Called from the Start button so audio can begin.
    func unlock()
    /// The audio clock in seconds, or nil with no audio.
    var now: Double? { get }
    func scheduleTick(_ sound: TickSound, at: Double)
    func playAlert(_ kind: AlertSound, delayS: Double)
    func playClimb(finished: Bool)
    func beep(_ times: Int)
    func buzz(ms: Int)
    func say(_ text: String)
    func setVolume(_ v: Double)
    func holdScreenOn(_ on: Bool)
}

/// A cue output that does nothing. Used in tests and previews.
@MainActor
public final class SilentCues: CueOutput {
    public private(set) var alerts: [AlertSound] = []
    public private(set) var spoken: [String] = []
    public private(set) var climbs = 0
    public init() {}
    public func unlock() {}
    public var now: Double? { ProcessInfo.processInfo.systemUptime }
    public func scheduleTick(_ sound: TickSound, at: Double) {}
    public func playAlert(_ kind: AlertSound, delayS: Double) { alerts.append(kind) }
    public func playClimb(finished: Bool) { climbs += 1 }
    public func beep(_ times: Int) {}
    public func buzz(ms: Int) {}
    public func say(_ text: String) { spoken.append(text) }
    public func setVolume(_ v: Double) {}
    public func holdScreenOn(_ on: Bool) {}
}

import Foundation
import os

public enum LogLevel: Int, Comparable, Codable, Sendable, CaseIterable {
    case debug = 0, info, warn, error
    public static func < (a: LogLevel, b: LogLevel) -> Bool { a.rawValue < b.rawValue }
    public var name: String { ["debug", "info", "warn", "error"][rawValue] }
}

public struct LogEntry: Codable, Identifiable, Sendable {
    public var id = UUID()
    public var t: Double          // milliseconds since 1970
    public var level: LogLevel
    public var scope: String
    public var msg: String
    public var data: [String: String]?
}

/// App log. Levels, a ring buffer, a saved tail of warnings and errors, and a text export.
/// Log decisions and failures, never the raw sensor stream.
public final class AppLog: @unchecked Sendable {
    public static let shared = AppLog()
    public static let keep = 600
    public static let savedKeep = 60
    public static let savedKey = "putterlab.log.v1"

    private let lock = NSLock()
    private var ring: [LogEntry] = []
    private var dropped = 0
    private var minLevel: LogLevel = .info
    private var last: (key: String, index: Int, n: Int, t: Double)?
    private let store: KeyValueStoring
    private let osLog = Logger(subsystem: "com.example.PutterLab", category: "app")
    public var onChange: (@Sendable () -> Void)?

    public init(store: KeyValueStoring = UserDefaultsStore()) { self.store = store }

    public func setLevel(_ l: LogLevel) { lock.lock(); minLevel = l; lock.unlock() }
    public var level: LogLevel { lock.lock(); defer { lock.unlock() }; return minLevel }
    public var entries: [LogEntry] { lock.lock(); defer { lock.unlock() }; return ring }
    public var droppedCount: Int { lock.lock(); defer { lock.unlock() }; return dropped }

    public func debug(_ scope: String, _ msg: String, _ data: [String: Any]? = nil) { write(.debug, scope, msg, data) }
    public func info(_ scope: String, _ msg: String, _ data: [String: Any]? = nil) { write(.info, scope, msg, data) }
    public func warn(_ scope: String, _ msg: String, _ data: [String: Any]? = nil) { write(.warn, scope, msg, data) }
    public func error(_ scope: String, _ msg: String, _ data: [String: Any]? = nil) { write(.error, scope, msg, data) }

    static func clean(_ data: [String: Any]?) -> [String: String]? {
        guard let data else { return nil }
        var out: [String: String] = [:]
        for (k, v) in data {
            var s: String
            if let d = v as? Double { s = d.isFinite ? String((d * 1000).rounded() / 1000) : "\(d)" }
            else { s = "\(v)" }
            if s.count > 200 { s = String(s.prefix(200)) + "…" }
            out[k] = s
        }
        return out
    }

    private func write(_ level: LogLevel, _ scope: String, _ msg: String, _ data: [String: Any]?) {
        lock.lock()
        if level < minLevel { lock.unlock(); return }
        let now = Date().timeIntervalSince1970 * 1000
        let key = "\(level.name)|\(scope)|\(msg)"
        if let l = last, l.key == key, now - l.t < 2000, l.index < ring.count {
            let n = l.n + 1
            last = (key, l.index, n, l.t)
            var d = ring[l.index].data ?? [:]; d["repeats"] = String(n); ring[l.index].data = d
        } else {
            ring.append(LogEntry(t: now, level: level, scope: scope, msg: msg, data: AppLog.clean(data)))
            if ring.count > AppLog.keep { ring.removeFirst(); dropped += 1 }
            last = (key, ring.count - 1, 1, now)
            if level >= .warn { saveTailLocked() }
        }
        let cb = onChange
        lock.unlock()
        switch level {
        case .error: osLog.error("[\(scope, privacy: .public)] \(msg, privacy: .public)")
        case .warn: osLog.warning("[\(scope, privacy: .public)] \(msg, privacy: .public)")
        case .info: osLog.info("[\(scope, privacy: .public)] \(msg, privacy: .public)")
        case .debug: osLog.debug("[\(scope, privacy: .public)] \(msg, privacy: .public)")
        }
        cb?()
    }

    private func saveTailLocked() {
        let tail = Array(ring.filter { $0.level >= .warn }.suffix(AppLog.savedKeep))
        store.set(try? JSONEncoder().encode(tail), forKey: AppLog.savedKey)
    }

    public func clear() {
        lock.lock(); ring.removeAll(); dropped = 0; last = nil
        store.set(nil, forKey: AppLog.savedKey)
        let cb = onChange; lock.unlock(); cb?()
    }

    /// Warnings and errors saved by an earlier run.
    public func previousRun() -> [LogEntry] {
        guard let d = store.data(forKey: AppLog.savedKey), let v = try? JSONDecoder().decode([LogEntry].self, from: d) else { return [] }
        return v
    }

    public func exportText(extra: [String: String] = [:]) -> String {
        let iso = ISO8601DateFormatter()
        var lines = ["Putter Lab log, \(iso.string(from: Date()))"]
        for (k, v) in extra.sorted(by: { $0.key < $1.key }) { lines.append("\(k): \(v)") }
        let es = entries
        lines.append("entries: \(es.count), dropped: \(droppedCount)")
        lines.append("")
        for e in es {
            let t = iso.string(from: Date(timeIntervalSince1970: e.t / 1000))
            let d = e.data.map { " " + $0.sorted(by: { $0.key < $1.key }).map { "\($0.key)=\($0.value)" }.joined(separator: " ") } ?? ""
            lines.append("\(t) \(e.level.name.uppercased()) \(e.scope): \(e.msg)\(d)")
        }
        return lines.joined(separator: "\n")
    }
}

/// Shorthand used across the package.
public let plog = AppLog.shared

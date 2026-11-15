import Foundation
import Observation

/// Live setting values. Only values that differ from the default are stored.
/// Library code reads values through `Tuning.v(_:)`, which this store keeps current.
private final class TuningBox: @unchecked Sendable {
    let lock = NSLock()
    var live: [String: Double] = Dictionary(uniqueKeysWithValues: SettingsSchema.all.map { ($0.key, $0.def) })
}

public enum Tuning {
    private static let box = TuningBox()

    /// Current value of a setting. An unknown key is a programming error.
    public static func v(_ key: String) -> Double {
        box.lock.lock(); defer { box.lock.unlock() }
        guard let x = box.live[key] else { preconditionFailure("Unknown setting: \(key)") }
        return x
    }
    public static func set(changed: [String: Double]) {
        box.lock.lock(); defer { box.lock.unlock() }
        for d in SettingsSchema.all { box.live[d.key] = changed[d.key] ?? d.def }
    }
    public static func reset() { set(changed: [:]) }
}

public enum SettingsValidation {
    public static func effective(_ values: [String: Double], _ key: String) -> Double {
        values[key] ?? SettingsSchema.byKey[key]?.def ?? 0
    }
    /// Why a value is not allowed, or nil.
    public static func validate(_ values: [String: Double], key: String, value v: Double) -> String? {
        guard let d = SettingsSchema.byKey[key] else { return "Unknown setting." }
        if !v.isFinite { return "Enter a number." }
        if v < d.min || v > d.max { return "Allowed range is \(fmt(d.min)) to \(fmt(d.max))." }
        if let other = SettingsSchema.below[key], let o = SettingsSchema.byKey[other] {
            if !(v < effective(values, other)) { return "Must be below \(o.label.lowercased()) (\(fmt(effective(values, other))))." }
        }
        for (k, other) in SettingsSchema.below where other == key {
            if let o = SettingsSchema.byKey[k], !(effective(values, k) < v) {
                return "Must be above \(o.label.lowercased()) (\(fmt(effective(values, k))))."
            }
        }
        return nil
    }
    static func fmt(_ x: Double) -> String {
        let r = (x * 10000).rounded() / 10000
        return r == r.rounded() ? String(Int(r)) : String(r)
    }
}

public protocol KeyValueStoring: AnyObject {
    func data(forKey key: String) -> Data?
    func set(_ data: Data?, forKey key: String)
}

public final class UserDefaultsStore: KeyValueStoring {
    private let d: UserDefaults
    public init(_ d: UserDefaults = .standard) { self.d = d }
    public func data(forKey key: String) -> Data? { d.data(forKey: key) }
    public func set(_ data: Data?, forKey key: String) { if let data { d.set(data, forKey: key) } else { d.removeObject(forKey: key) } }
}

public final class MemoryStore: KeyValueStoring {
    private var m: [String: Data] = [:]
    public init() {}
    public func data(forKey key: String) -> Data? { m[key] }
    public func set(_ data: Data?, forKey key: String) { m[key] = data }
}

/// Persistent settings model. Observable, so SwiftUI views update when a value changes.
@Observable
public final class SettingsModel {
    public static let storageKey = "putterlab.settings.v1"
    public private(set) var values: [String: Double]
    public private(set) var version = 0
    @ObservationIgnored private let store: KeyValueStoring

    public init(store: KeyValueStoring) {
        self.store = store
        self.values = SettingsModel.load(store)
        Tuning.set(changed: values)
    }

    static func load(_ store: KeyValueStoring) -> [String: Double] {
        guard let data = store.data(forKey: storageKey),
              let raw = try? JSONDecoder().decode([String: Double].self, from: data) else { return [:] }
        var out: [String: Double] = [:]
        for (k, v) in raw {
            guard let d = SettingsSchema.byKey[k], v != d.def, v.isFinite, v >= d.min, v <= d.max else { continue }
            out[k] = v
        }
        for k in Array(out.keys) {
            var rest = out; let mine = rest.removeValue(forKey: k) ?? 0
            if SettingsValidation.validate(rest, key: k, value: mine) != nil { out.removeValue(forKey: k) }
        }
        return out
    }

    public func value(_ key: String) -> Double { SettingsValidation.effective(values, key) }
    public func isChanged(_ key: String) -> Bool { values[key] != nil }
    public var changedCount: Int { values.count }
    public func changedCount(in group: SettingGroup) -> Int {
        SettingsSchema.all.filter { $0.group == group && values[$0.key] != nil }.count
    }

    /// Returns an error message, or nil when the value was accepted.
    @discardableResult
    public func set(_ key: String, _ v: Double) -> String? {
        if let e = SettingsValidation.validate(values, key: key, value: v) { return e }
        guard let d = SettingsSchema.byKey[key] else { return "Unknown setting." }
        var next = values
        if v == d.def { next.removeValue(forKey: key) } else { next[key] = v }
        commit(next)
        return nil
    }
    public func reset(_ key: String) { var n = values; n.removeValue(forKey: key); commit(n) }
    public func resetGroup(_ g: SettingGroup) {
        var n = values
        for d in SettingsSchema.all where d.group == g { n.removeValue(forKey: d.key) }
        commit(n)
    }
    public func resetAll() { commit([:]) }

    private func commit(_ next: [String: Double]) {
        values = next
        version += 1
        Tuning.set(changed: next)
        store.set(next.isEmpty ? nil : try? JSONEncoder().encode(next), forKey: SettingsModel.storageKey)
    }
}

import Foundation

public struct Attempt: Equatable, Identifiable, Sendable {
    public var id = UUID()
    public var rung: Int
    public var targetM: Double
    public var rollM: Double
    public var errM: Double
    public var ok: Bool
}

public struct LadderState: Equatable, Sendable {
    public var rung = 0
    public var misses = 0
    public var log: [Attempt] = []
    public var done = false
    public init() {}
}

public enum LadderEvent: String, Sendable { case climb, done, long, short, dropLong, dropShort }

/// The ladder drill: roll to a rising series of distances. Clear a rung to climb.
public enum Ladder {
    public static func rungCount() -> Int { Int(jsRound(Tuning.v("ladderRungs"))) }
    public static func rungDistanceM(_ i: Int) -> Double { Tuning.v("ladderStartM") + Double(i) * Tuning.v("ladderStepM") }
    public static func toleranceM(_ d: Double) -> Double { max(Tuning.v("ladderTolMinM"), Tuning.v("ladderTolPct") / 100 * d) }

    /// Judge one swing against the current rung. Returns the new state and what happened.
    public static func step(_ input: LadderState, rollM: Double) -> (state: LadderState, attempt: Attempt, event: LadderEvent) {
        var st = input
        // The rung count can shrink in Settings mid-drill, so keep the rung on the ladder.
        st.rung = min(max(0, input.rung), max(0, rungCount() - 1))
        let targetM = rungDistanceM(st.rung)
        let errM = rollM - targetM
        let ok = abs(errM) <= toleranceM(targetM)
        let attempt = Attempt(rung: st.rung, targetM: targetM, rollM: rollM, errM: errM, ok: ok)
        let log = st.log + [attempt]
        if ok {
            let done = st.rung + 1 >= rungCount()
            var s = LadderState()
            s.rung = done ? st.rung : st.rung + 1; s.misses = 0; s.log = log; s.done = done
            return (s, attempt, done ? .done : .climb)
        }
        let misses = st.misses + 1
        let isLong = errM > 0
        if misses >= Int(jsRound(Tuning.v("ladderDropAfter"))) && st.rung > 0 {
            var s = LadderState()
            s.rung = st.rung - 1; s.misses = 0; s.log = log; s.done = false
            return (s, attempt, isLong ? .dropLong : .dropShort)
        }
        st.misses = misses; st.log = log; st.done = false
        return (st, attempt, isLong ? .long : .short)
    }
}

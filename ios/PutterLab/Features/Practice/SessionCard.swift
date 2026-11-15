import SwiftUI
import PutterLabKit

struct SessionCard: View {
    @Environment(PracticeSession.self) private var s

    static let names: [String: String] = [
        "wobble": "uneven face turn", "arc": "arc", "face": "face", "tempo": "tempo", "time": "backswing time",
        "speed": "speed", "backSpeed": "backswing speed", "back": "backswing length", "follow": "follow-through",
        "height": "head height", "long": "long", "short": "short",
    ]

    var body: some View {
        let out = s.faultCounts.sorted { $0.value == $1.value ? $0.key < $1.key : $0.value > $1.value }
        DisclosureCard(title: "This session", badge: "\(s.swings) swings · \(s.inRange) in range") {
            if let t = s.target.impactMs {
                Text("Speed target \(f2(t)) m/s" + (s.target.backCm.map { ", backswing \(f1($0)) cm" } ?? ""))
                    .font(.subheadline).foregroundStyle(Theme.ink)
            } else {
                Explain("Learning your speed and backswing length. \(s.learned) of \(PracticeSession.learnSwings) good swings so far.")
            }
            if !out.isEmpty {
                Text("Out of range: " + out.map { "\(Self.names[$0.key] ?? $0.key) \($0.value)" }.joined(separator: ", "))
                    .font(.subheadline).foregroundStyle(Theme.miss)
            }
            HStack {
                Button("Reset target") { s.resetTarget() }.buttonStyle(PillButtonStyle())
                Button("Clear session") { s.clearSession() }.buttonStyle(PillButtonStyle())
            }
        }
    }
}

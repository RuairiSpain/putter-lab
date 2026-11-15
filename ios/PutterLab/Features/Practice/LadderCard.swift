import SwiftUI
import PutterLabKit

struct LadderCard: View {
    @Environment(PracticeSession.self) private var s
    @Environment(SettingsModel.self) private var settings

    private func words(_ e: LadderEvent) -> String {
        switch e {
        case .climb: "Cleared. Up a rung."
        case .done: "Ladder complete."
        case .long: "Long. Stay on this rung."
        case .short: "Short. Stay on this rung."
        case .dropLong: "Long again. Back down a rung."
        case .dropShort: "Short again. Back down a rung."
        }
    }

    var body: some View {
        @Bindable var s = s
        let _ = settings.version
        let n = Ladder.rungCount()
        let st = s.ladder
        let target = Ladder.rungDistanceM(st.rung)
        let isDefaultRatio = settings.value("impactRatio") == SettingsSchema.byKey["impactRatio"]?.def
        SectionCard("Ladder drill", trailing: { Badge(text: "\(st.log.count) swings") }) {
            VStack(alignment: .leading, spacing: 4) {
                Text(st.done ? "Ladder complete" : "Roll \(f1(target)) m")
                    .font(.system(size: 34, weight: .heavy, design: .rounded)).foregroundStyle(Theme.ink)
                Text(st.done ? "in \(st.log.count) swings" : "Rung \(st.rung + 1) of \(n) · within \(f2(Ladder.toleranceM(target))) m")
                    .font(.subheadline).foregroundStyle(Theme.muted)
            }
            .accessibilityElement(children: .combine)
            VStack(spacing: 6) {
                ForEach((0..<n).reversed(), id: \.self) { i in
                    let cleared = st.done || i < st.rung
                    let current = !st.done && i == st.rung
                    HStack {
                        Text("\(f1(Ladder.rungDistanceM(i))) m").font(.body.monospacedDigit())
                        Spacer()
                        Text(cleared ? "cleared" : current ? "now" : "").font(.footnote.weight(.semibold))
                    }
                    .foregroundStyle(cleared ? Theme.good : current ? Theme.onAccent : Theme.muted)
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    .background(current ? Theme.accent : (cleared ? Theme.goodBg : Theme.muted.opacity(0.1)), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .accessibilityElement(children: .combine)
                }
            }
            if let last = s.ladderLast {
                Text("Rolled \(f1(last.attempt.rollM)) m for \(f1(last.attempt.targetM)) m (\(last.attempt.errM >= 0 ? "+" : "")\(f1(last.attempt.errM))). \(words(last.event))")
                    .font(.subheadline.weight(.semibold)).foregroundStyle(last.attempt.ok ? Theme.good : Theme.miss)
            }
            Toggle("Say the target aloud", isOn: $s.speak)
            Button("Restart ladder") { s.restartLadder() }.buttonStyle(PillButtonStyle())
            Explain("Swing so the ball would roll the rung distance. Each swing is judged on estimated roll only. A dull thud is long, a high ping is short, rising notes clear a rung."
                    + (isDefaultRatio ? " The roll estimate uses a typical ratio. Calibrate it for your putter below." : ""))
        }
    }
}

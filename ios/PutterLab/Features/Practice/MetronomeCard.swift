import SwiftUI
import PutterLabKit

struct MetronomeCard: View {
    @Environment(PracticeSession.self) private var s

    var body: some View {
        @Bindable var s = s
        DisclosureCard(title: "Metronome", badge: s.metronomeOn ? "\(Int(s.intervalMs)) ms · \(s.bpm) per min" : "Off") {
            Toggle("Metronome on", isOn: $s.metronomeOn)
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text("Interval").foregroundStyle(Theme.ink)
                    Spacer()
                    Text("\(Int(s.intervalMs)) ms").monospacedDigit().foregroundStyle(Theme.muted)
                }
                Slider(value: Binding(get: { s.intervalMs }, set: { s.setIntervalMs($0) }),
                       in: PracticeSession.intervalMin...PracticeSession.intervalMax, step: 10)
                    .accessibilityLabel("Metronome interval")
                    .accessibilityValue("\(Int(s.intervalMs)) milliseconds")
            }
            HStack {
                Button("−50") { s.setIntervalMs(s.intervalMs - 50) }.buttonStyle(PillButtonStyle())
                Button("+50") { s.setIntervalMs(s.intervalMs + 50) }.buttonStyle(PillButtonStyle())
                Spacer()
            }
            Button("Use my last backswing time") { s.useLastBackswing() }
                .buttonStyle(PillButtonStyle()).disabled(s.last == nil)
            Picker("Sound", selection: $s.sound) {
                ForEach(TickSound.allCases) { Text($0.label).tag($0) }
            }
            .pickerStyle(.segmented)
            Explain("The interval is the backswing time. One tick marks the start of the backswing and the next marks impact. Swing back on one tick and through on the next.")
        }
    }
}

import SwiftUI
import PutterLabKit

struct SoundCard: View {
    @Environment(PracticeSession.self) private var s

    private let alerts: [(AlertSound, String)] = [
        (.face, "Face"), (.tempo, "Tempo"), (.long, "Long"), (.short, "Short"), (.speed, "Speed"), (.path, "Arc and path"),
    ]

    var body: some View {
        @Bindable var s = s
        DisclosureCard(title: "Sound and speech") {
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Text("Volume").foregroundStyle(Theme.ink)
                    Spacer()
                    Text("\(Int((s.volume * 100).rounded()))%").monospacedDigit().foregroundStyle(Theme.muted)
                }
                Slider(value: Binding(get: { s.volume }, set: { s.setVolume($0) }), in: 0...1, step: 0.05)
                    .accessibilityLabel("Volume")
            }
            Toggle("Say ladder targets aloud", isOn: $s.speak)
            Text("Hear each alert").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.ink)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 8)], spacing: 8) {
                ForEach(alerts, id: \.0) { a in
                    Button(a.1) { s.testAlert(a.0) }.buttonStyle(PillButtonStyle()).frame(maxWidth: .infinity)
                }
            }
        }
    }
}

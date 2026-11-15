import SwiftUI
import PutterLabKit

struct SimulatorCard: View {
    @Environment(PracticeSession.self) private var s
    @State private var rollM = 2.0

    private struct Preset: Identifiable { let id: String; var label: String { id }; let make: (inout SwingSimOptions) -> Void }
    private static let presets: [Preset] = [
        Preset(id: "Good swing") { _ in },
        Preset(id: "Arc 12°") { $0.arcDeg = 12 },
        Preset(id: "Arc 21°") { $0.arcDeg = 21 },
        Preset(id: "Face flick") { $0.arcDeg = 12; $0.wobbleDeg = 3 },
        Preset(id: "Face turned left") { $0.twistDeg = 2 },
        Preset(id: "Face turned right") { $0.twistDeg = -2 },
        Preset(id: "Stroke too big") { $0.backCm = 30; $0.followCm = 29 },
        Preset(id: "Stroke too small") { $0.backCm = 12; $0.followCm = 11 },
        Preset(id: "Rushed forward swing") { $0.fwdS = 0.26 },
        Preset(id: "Quick backswing") { $0.backS = 0.45; $0.fwdS = 0.23 },
        Preset(id: "Short follow-through") { $0.followCm = 6 },
        Preset(id: "Head bobs") { $0.bounceCm = 5 },
    ]

    var body: some View {
        DisclosureCard(title: "Simulated swings") {
            if s.head.source == .ble {
                Explain("A real sensor is connected. Simulated swings only run with the simulated putter.")
            } else if !s.running {
                Explain("Press Start first. Use the simulated putter from the sensor menu if you have no sensor.")
            } else {
                if s.drill == .ladder {
                    HStack {
                        NumberField(title: "Roll", value: $rollM, step: 0.1, range: 0...20, unit: "m")
                        Button("Swing") { s.simRoll(rollM) }.buttonStyle(PillButtonStyle())
                    }
                }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 8)], spacing: 8) {
                    ForEach(Self.presets) { p in
                        Button(p.label) {
                            var o = SwingSimOptions()
                            o.backCm = 21; o.followCm = 20
                            p.make(&o)
                            s.simSwing(o)
                        }
                        .buttonStyle(PillButtonStyle()).frame(maxWidth: .infinity)
                    }
                }
            }
        }
    }
}

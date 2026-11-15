import SwiftUI
import PutterLabKit

struct CalibrateCard: View {
    @Environment(PracticeSession.self) private var s
    @Environment(SettingsModel.self) private var settings
    @State private var note: String?

    var body: some View {
        let _ = settings.version
        DisclosureCard(title: "Calibrate roll distance", badge: s.calibrating ? "On" : nil) {
            Explain("The roll estimate uses a typical ratio from head speed. To fit it to your putter, putt with a ball, measure how far each ball rolls, and enter it here. Three or more putts give a fit.")
            if !s.calibrating {
                Button("Start calibrating") { s.startCalibration() }.buttonStyle(PillButtonStyle()).disabled(!s.running)
                if !s.running { Explain("Press Start first.") }
            } else {
                if s.calib.isEmpty { Explain("Hit a putt. It will appear here.") }
                ForEach(s.calib) { row in
                    HStack {
                        Text("\(f2(row.headMs)) m/s").font(.body.monospacedDigit()).foregroundStyle(Theme.ink)
                        Spacer()
                        TextField("Rolled m", value: Binding(get: { row.rollM }, set: { s.setCalibRoll(row.id, $0) }),
                                  format: .number.precision(.fractionLength(0...2)))
                            .keyboardType(.decimalPad).multilineTextAlignment(.trailing).frame(width: 90)
                            .textFieldStyle(.roundedBorder)
                            .accessibilityLabel("Roll distance in metres")
                        Text("m").foregroundStyle(Theme.muted)
                        Button { s.removeCalib(row.id) } label: { Image(systemName: "xmark.circle.fill") }
                            .foregroundStyle(Theme.muted).accessibilityLabel("Remove putt")
                    }
                }
                HStack {
                    Button("Apply ratio") { note = s.applyCalibration() }.buttonStyle(PillButtonStyle())
                    Button("Cancel") { s.stopCalibration(); note = nil }.buttonStyle(PillButtonStyle())
                }
            }
            if let note { Explain(note) }
        }
    }
}

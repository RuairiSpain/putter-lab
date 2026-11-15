import SwiftUI
import PutterLabKit

struct ArcCard: View {
    @Environment(PracticeSession.self) private var s
    @Environment(SettingsModel.self) private var settings

    var body: some View {
        let _ = settings.version
        let shape = s.shape
        let badge = shape.map { "\(f1($0.arcDeg))° · template \(fixed(Arc.nearestTemplate($0.arcDeg), 0))°" } ?? "Not set"
        DisclosureCard(title: "My arc", badge: badge) {
            Explain("Your arc is how much the face turns open and closed over the backswing. A straight-back-straight-through stroke is 0°. Most golfers sit between 3° and 15°.")
            templates(shape)
            if s.measuringArc { measuring } else { idle }
            if let shape {
                Explain("Each swing is compared with \(f1(shape.arcDeg))°. The path sound plays when it differs by more than \(f1(settings.value("arcTolDeg")))°."
                        + (shape.n > 0 ? " Measured from \(shape.n) swings." : ""))
            }
        }
    }

    private func templates(_ shape: SwingShape?) -> some View {
        let selected = shape.map { Arc.nearestTemplate($0.arcDeg) }
        return LazyVGrid(columns: [GridItem(.adaptive(minimum: 52), spacing: 8)], spacing: 8) {
            ForEach(Arc.steps, id: \.self) { d in
                Button("\(Int(d))°") { s.setArc(d) }
                    .font(.subheadline.weight(.semibold).monospacedDigit())
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .foregroundStyle(selected == d ? Theme.onAccent : Theme.ink)
                    .background(selected == d ? Theme.accent : Theme.muted.opacity(0.16), in: Capsule())
                    .accessibilityAddTraits(selected == d ? .isSelected : [])
            }
        }
    }

    @ViewBuilder private var idle: some View {
        HStack {
            Button("Measure my arc") { s.startArcMeasure() }
                .buttonStyle(PillButtonStyle()).disabled(!s.running)
            if s.shape != nil { Button("Clear") { s.setArc(nil) }.buttonStyle(PillButtonStyle()) }
        }
        if !s.running { Explain("Press Start, then take 5 practice swings with no ball.") }
    }

    @ViewBuilder private var measuring: some View {
        let swings = s.arcSwings
        let fit = Arc.fit(swings)
        VStack(alignment: .leading, spacing: 8) {
            Text("Swings: " + (swings.isEmpty ? "none yet" : swings.map { "\(f1($0))°" }.joined(separator: ", ")))
                .font(.subheadline).foregroundStyle(Theme.ink)
            if let fit {
                Text("Your arc looks like \(f1(fit.arcDeg))° (template \(fixed(Arc.nearestTemplate(fit.arcDeg), 0))°), varying by about \(f1(fit.spreadDeg ?? 0))°.")
                    .font(.subheadline).foregroundStyle(Theme.good)
            }
            HStack {
                Button("Save as my arc") { _ = s.saveMeasuredArc() }
                    .buttonStyle(PillButtonStyle()).disabled(swings.count < Arc.minSwings)
                Button("Cancel") { s.stopArcMeasure() }.buttonStyle(PillButtonStyle())
            }
        }
    }
}

import SwiftUI
import PutterLabKit

/// The four views of a finished swing, one at a time.
struct StrokeTabsView: View {
    enum Tab: String, CaseIterable, Identifiable { case above = "Above", impact = "Impact", side = "Side", face = "Face"; var id: String { rawValue } }

    let m: SwingMetrics
    let distanceM: Double
    let leftHanded: Bool
    /// False when the view sits inside a tile that already has its own card.
    var framed = true
    @State private var tab: Tab = .above

    var body: some View {
        if m.trace.count >= 9 {
            VStack(alignment: .leading, spacing: 10) {
                Picker("View", selection: $tab) {
                    ForEach(Tab.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                Group {
                    switch tab {
                    case .above: StrokeAboveView(trace: m.trace, topTwistDeg: m.topTwistDeg, twistDeg: m.twistDeg, backS: m.backS, fwdS: m.fwdS, leftHanded: leftHanded)
                    case .impact: ImpactView(m: m, distanceM: distanceM, leftHanded: leftHanded)
                    case .side: SideView(m: m)
                    case .face: FaceStripsView(trace: m.trace, tol: Tuning.v("faceWobbleDeg"), leftHanded: leftHanded)
                    }
                }
                .animation(.snappy, value: tab)
            }
            .padding(framed ? 14 : 0)
            .modifier(OptionalCard(on: framed))
            .accessibilityElement(children: .contain)
            .accessibilityLabel("Swing views")
        }
    }
}

private struct OptionalCard: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View { if on { content.glassCard() } else { content } }
}

import SwiftUI
import PutterLabKit

/// The last swing: the fault box and the bento grid of tiles.
struct ResultSection: View {
    @Environment(PracticeSession.self) private var s
    @Environment(SettingsModel.self) private var settings
    @State private var editing = false

    var body: some View {
        if let last = s.last {
            let m = last.m
            let leftHanded = settings.value("leftHanded") >= 0.5
            let distance = settings.value("distanceM")
            let roll = PuttPlanner.rollDistanceM(headSpeedMs: m.impactMs)
            let ctx = LabContext(faults: last.faults, distanceM: distance, rollM: roll, shape: s.shape,
                                 wobbleTolDeg: settings.value("faceWobbleDeg"), leftHanded: leftHanded)
            let tiles = Lab.tiles(impact: m, full: last.full, ctx)
            let lo = Tuning.v("tempoLo"), hi = Tuning.v("tempoHi")
            let data = BentoData(lab: Dictionary(tiles.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a }), last: last, recent: s.recent,
                                 swings: s.swings, inRange: s.inRange, leftHanded: leftHanded, distanceM: distance,
                                 tempoBand: min(lo, hi)...max(lo, hi), learningBack: s.target.backCm == nil)
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Text("Swing \(last.n)").font(.title3.bold()).foregroundStyle(Theme.ink)
                    Spacer()
                    Button(editing ? "Done" : "Edit tiles") { withAnimation(.snappy) { editing.toggle() } }
                        .buttonStyle(PillButtonStyle())
                }
                if !last.ball && !last.faults.isEmpty { faultBox(last.faults) }
                if !last.ball && last.faults.isEmpty {
                    Label("All in range.", systemImage: "checkmark.circle.fill").font(.headline).foregroundStyle(Theme.good)
                }
                BentoBoard(data: data, editing: editing)
            }
        }
    }

    private func faultBox(_ faults: [Fault]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(faults.count == 1 ? "Out of range" : "\(faults.count) out of range").font(.headline).foregroundStyle(Theme.miss)
            ForEach(faults) { f in
                VStack(alignment: .leading, spacing: 2) {
                    (Text(f.label).bold() + Text(" \(f.value)")).foregroundStyle(Theme.ink)
                    Text("Aim for \(f.range)").font(.footnote).foregroundStyle(Theme.muted)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .glassCard(radius: 16, tint: Theme.missBg, border: Theme.miss)
        .accessibilityElement(children: .combine)
    }
}

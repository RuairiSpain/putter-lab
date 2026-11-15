import SwiftUI
import Charts
import PutterLabKit

struct HistoryView: View {
    @Environment(PracticeSession.self) private var s
    @State private var confirmClear = false
    var onStartPractising: (() -> Void)?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    if s.history.isEmpty { empty } else { content }
                }
                .padding()
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.hidden)
            .background(AppBackground())
            .navigationTitle("History")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    NavigationLink { LogView() } label: { Image(systemName: "doc.text.magnifyingglass") }
                        .accessibilityLabel("Open the log")
                }
            }
        }
    }

    private var empty: some View {
        VStack(spacing: 12) {
            Image(systemName: "clock.arrow.circlepath").font(.system(size: 44)).foregroundStyle(Theme.muted)
            Text("No sessions yet").font(.title2.bold()).foregroundStyle(Theme.ink)
            Text("Each practice session is saved here with its in-range rate and the faults that came up most. Start a session and it appears after the first swing.")
                .font(.subheadline).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            if let onStartPractising { Button("Start practising", action: onStartPractising).buttonStyle(BigButtonStyle()) }
        }
        .padding(24)
        .frame(maxWidth: .infinity)
        .glassCard()
    }

    @ViewBuilder private var content: some View {
        let list = s.history
        SectionCard("Past sessions", trailing: { Badge(text: "\(list.count)") }) {
            trend(list)
        }
        ForEach(list.prefix(8)) { r in row(r) }
        Button("Clear history", role: .destructive) { confirmClear = true }
            .buttonStyle(PillButtonStyle())
            .confirmationDialog("Clear all saved sessions?", isPresented: $confirmClear, titleVisibility: .visible) {
                Button("Clear history", role: .destructive) { s.clearHistory() }
            }
    }

    @ViewBuilder private func trend(_ list: [SessionRecord]) -> some View {
        let recent = Array(list.prefix(20).reversed())
        if recent.count >= 2 {
            Chart(Array(recent.enumerated()), id: \.element.id) { i, r in
                LineMark(x: .value("Session", i), y: .value("In range", r.inRangePct))
                    .foregroundStyle(Theme.accent).interpolationMethod(.monotone)
                PointMark(x: .value("Session", i), y: .value("In range", r.inRangePct)).foregroundStyle(Theme.accent)
            }
            .chartYScale(domain: 0...100)
            .chartYAxis { AxisMarks(values: [0, 50, 100]) { v in AxisGridLine(); AxisValueLabel { if let d = v.as(Int.self) { Text("\(d)%") } } } }
            .chartXAxis(.hidden)
            .frame(height: 120)
            .accessibilityLabel("In-range percentage over the last \(recent.count) sessions")
            .accessibilityValue(recent.map { "\(Int($0.inRangePct.rounded())) percent" }.joined(separator: ", "))
        } else {
            Explain("A trend line appears after two sessions.")
        }
    }

    private func row(_ r: SessionRecord) -> some View {
        let faultName = r.commonestFault.map { (SessionCard.names[$0.0] ?? $0.0, $0.1) }
        return VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(r.date, format: .dateTime.day().month(.abbreviated).hour().minute()).font(.headline).foregroundStyle(Theme.ink)
                Spacer()
                Text("\(Int(r.inRangePct.rounded()))% in range").font(.subheadline.weight(.semibold))
                    .foregroundStyle(r.inRangePct >= 70 ? Theme.good : r.inRangePct >= 40 ? Theme.near : Theme.miss)
            }
            Text("\(r.swings) swings · \(ballText(r)) · \(f1(r.distanceM)) m").font(.subheadline).foregroundStyle(Theme.muted)
            Text("Speed \(f2(r.meanImpactMs)) m/s · tempo \(f1(r.meanTempo)) : 1 · face turn \(f1(r.meanTwistDeg))°")
                .font(.footnote).foregroundStyle(Theme.muted)
            if let faultName { Text("Most often out: \(faultName.0) (\(faultName.1))").font(.footnote).foregroundStyle(Theme.miss) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .glassCard()
        .accessibilityElement(children: .combine)
    }

    private func ballText(_ r: SessionRecord) -> String {
        if r.ballSwings > 0 && r.noBallSwings > 0 { return "with and without a ball" }
        return r.noBallSwings > 0 ? "no ball" : "with a ball"
    }
}

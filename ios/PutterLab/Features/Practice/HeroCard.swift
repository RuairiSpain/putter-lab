import SwiftUI
import PutterLabKit

/// What the golfer reads from a metre or two away. One word and one glyph, large.
struct HeroCard: View {
    @Environment(PracticeSession.self) private var s
    @ScaledMetric(relativeTo: .largeTitle) private var wordSize = 38
    @ScaledMetric(relativeTo: .largeTitle) private var glyphSize = 44

    private static let glyphs: [FaultMetric: String] = [
        .wobble: "≈", .arc: "⌒", .face: "◀▶", .tempo: "≋", .time: "≋", .speed: "▲▼", .long: "▲",
        .short: "▼", .back: "↕", .backSpeed: "▲▼", .follow: "↕", .height: "↕",
    ]

    private enum Tone { case idle, good, near, miss }

    private struct Model { var tone: Tone; var word: String; var sub: String; var glyph: String?; var more: Int }

    private var model: Model {
        let swinging = s.phase == .swinging
        if s.running, s.drill == .free, !swinging, let last = s.last {
            let first = last.faults.first
            return Model(tone: last.faults.isEmpty ? .good : .miss,
                         word: first?.label ?? "In range",
                         sub: "Swing \(last.n) · \(s.phase == .ready ? "Ready for the next" : "Hold still for the next")",
                         glyph: first.map { Self.glyphs[$0.metric] ?? "!" } ?? "✓",
                         more: max(0, last.faults.count - 1))
        }
        let word = !s.running ? "Ready to start" : s.phase == .ready ? "Ready" : swinging ? "Swinging" : "Hold still"
        let sub = !s.running ? s.message : s.phase == .ready ? "Swing when you like." : swinging ? "" : s.message
        let tone: Tone = !s.running ? .idle : s.phase == .ready ? .good : swinging ? .near : .idle
        return Model(tone: tone, word: word, sub: sub, glyph: nil, more: 0)
    }

    var body: some View {
        let v = model
        // Ready and idle states sit on the scheme's hero gradient. A fault or a swing in progress uses a tinted card.
        let onHero = v.tone == .good || v.tone == .idle
        let soft = onHero ? Theme.heroInk.opacity(0.8) : Theme.muted
        VStack(spacing: 6) {
            if let glyph = v.glyph { Text(glyph).font(.system(size: glyphSize, weight: .bold)).accessibilityHidden(true) }
            Text(v.word).font(.system(size: wordSize, weight: .heavy, design: .rounded)).multilineTextAlignment(.center)
                .minimumScaleFactor(0.6).lineLimit(2)
            if v.more > 0 { Text("+ \(v.more) more").font(.headline).foregroundStyle(soft) }
            if !v.sub.isEmpty { Text(v.sub).font(.subheadline).foregroundStyle(soft).multilineTextAlignment(.center) }
        }
        .foregroundStyle(onHero ? Theme.heroInk : (v.tone == .miss ? Theme.miss : Theme.near))
        .frame(maxWidth: .infinity, minHeight: 130)
        .padding(18)
        .glassCard(radius: Theme.radius + 8, tint: tint(v.tone), fill: onHero ? AnyShapeStyle(Theme.heroStyle) : nil,
                   border: v.tone == .miss ? Theme.miss : nil)
        .animation(.snappy, value: v.word)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.updatesFrequently)
    }

    private func tint(_ t: Tone) -> Color? {
        switch t { case .idle, .good: nil; case .near: Theme.nearBg; case .miss: Theme.missBg }
    }
}

/// Dims the screen and ignores touches, so a glove or a bag cannot change anything. The result stays readable.
struct LockOverlay: View {
    let onUnlock: () -> Void
    @State private var progress = 0.0
    @State private var holding = false
    @State private var task: Task<Void, Never>?

    var body: some View {
        ZStack {
            Color.black.opacity(0.88).ignoresSafeArea()
            VStack(spacing: 28) {
                HeroCard()
                Text("Screen locked").font(.footnote).foregroundStyle(Theme.muted)
                ZStack {
                    Capsule().fill(Theme.muted.opacity(0.2))
                    GeometryReader { g in
                        Capsule().fill(Theme.accent.opacity(0.7)).frame(width: g.size.width * progress)
                    }
                    Text(holding ? "Keep holding" : "Hold to unlock").font(.title3.weight(.bold)).foregroundStyle(Theme.ink)
                }
                .frame(height: 64)
                .clipShape(Capsule())
                .contentShape(Capsule())
                .gesture(DragGesture(minimumDistance: 0)
                    .onChanged { _ in if !holding { begin() } }
                    .onEnded { _ in end() })
                .accessibilityElement()
                .accessibilityLabel("Hold to unlock")
                .accessibilityAddTraits(.isButton)
                .accessibilityAction { onUnlock() }
            }
            .padding(24)
        }
        .transition(.opacity)
        .onDisappear { task?.cancel(); task = nil }
    }

    private func begin() {
        holding = true
        task?.cancel()
        task = Task { @MainActor in
            let steps = 20
            for i in 1...steps {
                try? await Task.sleep(nanoseconds: 50_000_000)
                if Task.isCancelled { return }
                progress = Double(i) / Double(steps)
            }
            holding = false; progress = 0
            onUnlock()
        }
    }
    private func end() {
        task?.cancel(); holding = false
        withAnimation { progress = 0 }
    }
}

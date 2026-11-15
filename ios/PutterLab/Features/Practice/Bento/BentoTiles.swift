import SwiftUI
import PutterLabKit

/// Everything a tile needs to draw itself for the last swing.
struct BentoData {
    var lab: [String: LabTile]
    var last: LastSwing
    var recent: [SwingDot]
    var swings: Int
    var inRange: Int
    var leftHanded: Bool
    var distanceM: Double
    var tempoBand: ClosedRange<Double>
    var learningBack: Bool

    var full: SwingMetrics? { last.full }
    var inRangePct: Double? { swings > 0 ? Double(inRange) / Double(swings) * 100 : nil }
    /// Face spread over the last 12 swings, scored against a 2 degree spread.
    var faceConsistency: Double? { Consistency.score(recent.map(\.faceDeg), tolerance: 2) }
    var inTempoBand: Bool { tempoBand.contains(last.m.tempo) }
}

/// One tile's text and picture. The layout follows the size: small shows the number, wide puts the picture beside it,
/// large stacks them, and the full-width sizes give the picture most of the room.
struct TileBody<Visual: View>: View {
    let title: String
    let value: String
    var sub: String?
    let size: TileSize
    var status: TileStatus = .none
    @ViewBuilder var visual: () -> Visual

    private var valueColor: Color { status == .out ? Theme.miss : Theme.ink }
    private var dot: Color { status == .ok ? Theme.good : status == .out ? Theme.miss : Theme.line }

    private var header: some View {
        HStack(spacing: 4) {
            Text(title).font(.caption2.weight(.bold)).tracking(0.6).textCase(.uppercase).foregroundStyle(Theme.muted).lineLimit(1)
            Spacer(minLength: 2)
            if status != .none { Circle().fill(dot).frame(width: 9, height: 9).accessibilityHidden(true) }
        }
    }
    private func valueText(_ font: Font) -> some View {
        Text(value).font(font.weight(.heavy).monospacedDigit()).foregroundStyle(valueColor).minimumScaleFactor(0.6).lineLimit(2)
    }
    private var subText: some View {
        Group { if let sub { Text(sub).font(.caption2).foregroundStyle(Theme.muted).lineLimit(2) } }
    }

    var body: some View {
        Group {
            switch size {
            case .small:
                VStack(alignment: .leading, spacing: 2) { header; Spacer(minLength: 0); valueText(.headline); subText }
            case .wide:
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 2) { header; Spacer(minLength: 0); valueText(.headline); subText }
                    visual().frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            case .large:
                VStack(alignment: .leading, spacing: 4) {
                    header
                    visual().frame(maxWidth: .infinity, maxHeight: .infinity)
                    valueText(.title2); subText
                }
            case .hero, .feature:
                HStack(spacing: 16) {
                    visual().frame(maxWidth: .infinity, maxHeight: .infinity)
                    VStack(alignment: .leading, spacing: 4) { header; Spacer(minLength: 0); valueText(.title); subText }
                        .frame(maxWidth: 150)
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}

extension TileBody where Visual == EmptyView {
    init(title: String, value: String, sub: String? = nil, size: TileSize, status: TileStatus = .none) {
        self.init(title: title, value: value, sub: sub, size: size, status: status) { EmptyView() }
    }
}

struct BentoTileContent: View {
    let id: String
    let size: TileSize
    let data: BentoData

    static func status(_ id: String, _ d: BentoData) -> TileStatus {
        let f = d.last.faults
        func has(_ m: FaultMetric...) -> Bool { f.contains { m.contains($0.metric) } }
        switch id {
        case "tempoband": return d.inTempoBand ? .ok : .out
        case "backswing": return has(.back, .backSpeed) ? .out : (d.learningBack ? .none : .ok)
        case "follow": return has(.follow) ? .out : .ok
        case "headchange": return has(.height) ? .out : .ok
        default: return d.lab[id]?.status ?? .none
        }
    }

    private static func tempoMarks(_ d: BentoData) -> [RangeStrip.Mark] {
        var marks = d.recent.dropLast().enumerated().map { RangeStrip.Mark(id: $0.offset, value: $0.element.tempo, color: Theme.muted) }
        marks.append(RangeStrip.Mark(id: 99, value: d.last.m.tempo, color: Theme.accent))
        return marks
    }

    var body: some View {
        let d = data
        switch id {
        case "stroke":
            if let m = d.full, m.trace.count >= 9 {
                let tabs = StrokeTabsView(m: m, distanceM: d.distanceM, leftHanded: d.leftHanded, framed: false)
                if size == .feature { tabs } else { ScrollView(.vertical, showsIndicators: false) { tabs } }
            } else {
                TileBody(title: "Stroke views", value: "–", sub: "Shown when the swing ends", size: .small)
            }
        case "inrange":
            let pct = d.inRangePct
            let text = pct.map { "\(Int($0.rounded()))%" } ?? "–"
            if size == .small {
                VStack(spacing: 2) {
                    Text("In range").font(.caption2.weight(.bold)).textCase(.uppercase).foregroundStyle(Theme.muted)
                    ScoreRing(value: pct)
                }
            } else {
                TileBody(title: "In range", value: text, sub: "\(d.inRange) of \(d.swings) swings", size: size) {
                    ScoreBars(items: [.init(id: "r", label: "In range", value: pct), .init(id: "c", label: "Face", value: d.faceConsistency)])
                }
            }
        case "last12":
            let ok = d.recent.filter(\.inRange).count
            TileBody(title: "Last 12 swings", value: "\(ok) of \(d.recent.count)", sub: "in range", size: size) { SwingDots(dots: d.recent) }
        case "tempoband":
            let t = d.last.m.tempo
            TileBody(title: "Tempo band", value: "\(f1(t)) : 1", sub: "band \(f1(d.tempoBand.lowerBound)) to \(f1(d.tempoBand.upperBound))",
                     size: size, status: Self.status(id, d)) {
                RangeStrip(lo: 1, hi: 4, zone: d.tempoBand,
                           marks: Self.tempoMarks(d),
                           leftLabel: "fast", rightLabel: "slow", summary: "Tempo \(f1(t)) to 1")
            }
        case "faceturn":
            if let st = d.full.flatMap({ Lab.faceStages($0.trace) }) {
                TileBody(title: "Face, start to end", value: ImpactStats.faceWords(st.impactDeg, leftHanded: d.leftHanded),
                         sub: "\(f1(st.totalDeg))° of turn", size: size) { FaceTriptych(stages: st, leftHanded: d.leftHanded) }
            } else {
                TileBody(title: "Face, start to end", value: "–", sub: "after the swing", size: .small)
            }
        case "facecurve":
            if let m = d.full, m.trace.count > 8 {
                TileBody(title: "Face angle", value: ImpactStats.faceWords(m.twistDeg, leftHanded: d.leftHanded), sub: "at impact", size: size) {
                    FaceCurve(trace: m.trace, leftHanded: d.leftHanded)
                }
            } else {
                TileBody(title: "Face angle", value: "–", sub: "after the swing", size: .small)
            }
        case "backswing":
            let m = d.full
            TileBody(title: "Backswing", value: m.map { "\(f1($0.backCm)) cm" } ?? "–", sub: m.map { "\(f2($0.backPeakMs)) m/s peak" },
                     size: size, status: m == nil ? .none : Self.status(id, d)) { GlyphView(glyph: .bars(back: m?.backS ?? 0, fwd: m?.fwdS ?? 0), status: .none) }
        case "follow":
            let m = d.full
            TileBody(title: "Follow-through", value: m.map { "\(f1($0.followCm)) cm" } ?? "–", sub: nil,
                     size: size, status: m == nil ? .none : Self.status(id, d)) { GlyphView(glyph: .height(impactCm: 0, peakCm: m?.followPeakCm ?? 0), status: .none) }
        case "headchange":
            let m = d.full
            TileBody(title: "Head height change", value: m.map { "\(f1($0.vertCm)) cm" } ?? "–", sub: nil,
                     size: size, status: m == nil ? .none : Self.status(id, d)) { GlyphView(glyph: .height(impactCm: 0, peakCm: m?.vertCm ?? 0), status: .none) }
        default:
            if let t = d.lab[id] {
                TileBody(title: t.title, value: t.value, sub: t.sub, size: size, status: t.status) { GlyphView(glyph: t.glyph, status: t.status) }
            } else {
                TileBody(title: BentoCatalogue.title(id), value: "–", sub: "after the swing", size: size)
            }
        }
    }
}

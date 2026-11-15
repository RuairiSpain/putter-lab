import SwiftUI
import PutterLabKit

/// Green at 85 and above, amber at 60 and above, red below.
func scoreColor(_ v: Double) -> Color { v >= 85 ? Theme.good : (v >= 60 ? Theme.near : Theme.miss) }

/// A strip with a grey target zone and one tick for each value. Used where the spread matters as well as the latest value.
struct RangeStrip: View {
    struct Mark: Identifiable { let id: Int; let value: Double; let color: Color }
    let lo: Double
    let hi: Double
    let zone: ClosedRange<Double>
    let marks: [Mark]
    let leftLabel: String
    let rightLabel: String
    let summary: String

    var body: some View {
        VStack(spacing: 3) {
            Canvas { ctx, size in
                let h: CGFloat = 14, y = (size.height - h) / 2
                func x(_ v: Double) -> CGFloat { CGFloat((clamp(v, lo, hi) - lo) / max(hi - lo, 0.0001)) * size.width }
                ctx.fill(Path(roundedRect: CGRect(x: 0, y: y, width: size.width, height: h), cornerRadius: h / 2), with: .color(Theme.track))
                ctx.fill(Path(CGRect(x: x(zone.lowerBound), y: y, width: max(2, x(zone.upperBound) - x(zone.lowerBound)), height: h)), with: .color(Theme.zone))
                for m in marks {
                    ctx.fill(Path(roundedRect: CGRect(x: x(m.value) - 1.5, y: y - 4, width: 3, height: h + 8), cornerRadius: 1.5), with: .color(m.color))
                }
            }
            .frame(height: 24)
            HStack {
                Text(leftLabel); Spacer(minLength: 4); Text(rightLabel)
            }
            .font(.caption2.weight(.semibold)).foregroundStyle(Theme.muted).lineLimit(1)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(summary)
    }
}

/// A progress ring with the value in the middle.
struct ScoreRing: View {
    let value: Double?
    var caption: String = ""

    var body: some View {
        ZStack {
            Canvas { ctx, size in
                let w = min(size.width, size.height)
                let r = (w - 10) / 2
                let c = CGPoint(x: size.width / 2, y: size.height / 2)
                var track = Path(); track.addArc(center: c, radius: r, startAngle: .zero, endAngle: .degrees(360), clockwise: false)
                ctx.stroke(track, Theme.track, width: 8)
                if let v = value {
                    var p = Path()
                    p.addArc(center: c, radius: r, startAngle: .degrees(-90), endAngle: .degrees(-90 + 360 * clamp(v, 0, 100) / 100), clockwise: false)
                    ctx.stroke(p, scoreColor(v), width: 8)
                }
            }
            VStack(spacing: 0) {
                Text(value.map { "\(Int($0.rounded()))" } ?? "–").font(.title3.weight(.heavy).monospacedDigit()).foregroundStyle(Theme.ink)
                if !caption.isEmpty { Text(caption).font(.system(size: 9, weight: .bold)).foregroundStyle(Theme.muted) }
            }
            .minimumScaleFactor(0.6)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(value.map { "\(Int($0.rounded())) out of 100" } ?? "No score yet")
    }
}

/// Vertical bars on a 0 to 100 scale, one per score. Colour follows the value.
struct ScoreBars: View {
    struct Item: Identifiable { let id: String; let label: String; let value: Double? }
    let items: [Item]

    var body: some View {
        HStack(alignment: .bottom, spacing: 14) {
            ForEach(items) { it in
                VStack(spacing: 4) {
                    Text(it.value.map { "\(Int($0.rounded()))" } ?? "–").font(.subheadline.weight(.heavy).monospacedDigit()).foregroundStyle(Theme.ink)
                    GeometryReader { g in
                        ZStack(alignment: .bottom) {
                            Capsule().fill(Theme.track)
                            if let v = it.value {
                                Capsule().fill(scoreColor(v)).frame(height: max(8, g.size.height * clamp(v, 0, 100) / 100))
                            }
                        }
                    }
                    Text(it.label).font(.caption2.weight(.semibold)).foregroundStyle(Theme.muted).lineLimit(1).minimumScaleFactor(0.7)
                }
                .frame(maxWidth: 56)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(items.map { "\($0.label) \($0.value.map { "\(Int($0.rounded()))" } ?? "none")" }.joined(separator: ", "))
    }
}

/// The last 12 swings as dots: green in range, red out, empty slots grey.
struct SwingDots: View {
    let dots: [SwingDot]
    var body: some View {
        HStack(spacing: 5) {
            ForEach(0..<12, id: \.self) { i in
                let d = i < dots.count ? dots[i] : nil
                Capsule().fill(d.map { $0.inRange ? Theme.good : Theme.miss } ?? Theme.track)
                    .frame(maxWidth: 14, minHeight: 14, maxHeight: 14)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Last \(dots.count) swings, \(dots.filter(\.inRange).count) in range")
    }
}

/// The putter face at the start of the forward swing, at impact and at the end, with the angle under each.
/// Angles are shown twice as large as they are so a few degrees can be seen.
struct FaceTriptych: View {
    let stages: FaceStages
    let leftHanded: Bool

    private var items: [(String, Double)] { [("Start", stages.startDeg), ("Impact", stages.impactDeg), ("End", stages.endDeg)] }

    var body: some View {
        VStack(spacing: 6) {
            Canvas { ctx, size in
                let third = size.width / 3
                for (i, it) in items.enumerated() {
                    let c = CGPoint(x: third * (CGFloat(i) + 0.5), y: size.height / 2)
                    ctx.stroke(.line(CGPoint(x: c.x, y: 2), CGPoint(x: c.x, y: size.height - 2)), Theme.lineStrong, width: 1, dash: [3, 4])
                    let closed = leftHanded ? it.1 < 0 : it.1 > 0
                    let edge = abs(it.1) < 0.05 ? Theme.square : (closed ? Theme.closed : Theme.open)
                    var g = ctx
                    g.translateBy(x: c.x, y: c.y)
                    g.rotate(by: .degrees(-clamp(it.1 * 2, -40, 40)))
                    g.fill(Path(roundedRect: CGRect(x: -8, y: -20, width: 16, height: 40), cornerRadius: 4), with: .color(Theme.card2))
                    g.stroke(Path(roundedRect: CGRect(x: -8, y: -20, width: 16, height: 40), cornerRadius: 4), Theme.ink, width: 1.5)
                    g.stroke(.line(CGPoint(x: 8, y: -20), CGPoint(x: 8, y: 20)), edge, width: 3)
                }
            }
            .frame(minHeight: 50)
            HStack(spacing: 0) {
                ForEach(items, id: \.0) { it in
                    VStack(spacing: 1) {
                        Text(ImpactStats.faceWords(it.1, leftHanded: leftHanded)).font(.footnote.weight(.bold).monospacedDigit()).foregroundStyle(Theme.ink)
                            .minimumScaleFactor(0.7).lineLimit(1)
                        Text(it.0).font(.caption2).foregroundStyle(Theme.muted)
                    }
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Face angle. Start \(ImpactStats.faceWords(stages.startDeg, leftHanded: leftHanded)). Impact \(ImpactStats.faceWords(stages.impactDeg, leftHanded: leftHanded)). End \(ImpactStats.faceWords(stages.endDeg, leftHanded: leftHanded)).")
    }
}

/// Face angle through the swing. Backswing in the back colour, forward swing in the accent, follow-through muted.
struct FaceCurve: View {
    let trace: [TracePoint]
    let leftHanded: Bool

    var body: some View {
        Canvas { ctx, size in
            guard let tMax = trace.last?.t, tMax > 0 else { return }
            let m = max(3, trace.map { abs($0.yawDeg) }.max() ?? 3)
            func x(_ t: Double) -> CGFloat { CGFloat(t / tMax) * size.width }
            func y(_ d: Double) -> CGFloat { size.height / 2 - CGFloat(d / m) * (size.height / 2 - 6) * (leftHanded ? -1 : 1) }
            ctx.stroke(.line(CGPoint(x: 0, y: y(0)), CGPoint(x: size.width, y: y(0))), Theme.lineStrong, width: 1)
            if let imp = trace.first(where: { $0.ph == 2 }) {
                ctx.stroke(.line(CGPoint(x: x(imp.t), y: 0), CGPoint(x: x(imp.t), y: size.height)), Theme.lineStrong, width: 1, dash: [3, 4])
                canvasText(&ctx, "Impact", at: CGPoint(x: x(imp.t) + 4, y: 9), size: 9.5)
            }
            for ph in 0...2 {
                let pts = trace.filter { $0.ph == ph }
                guard pts.count > 1 else { continue }
                var p = Path()
                p.move(to: CGPoint(x: x(pts[0].t), y: y(pts[0].yawDeg)))
                for pt in pts.dropFirst() { p.addLine(to: CGPoint(x: x(pt.t), y: y(pt.yawDeg))) }
                ctx.stroke(p, ph == 0 ? Theme.closed : (ph == 1 ? Theme.accent : Theme.muted), width: 2.5)
            }
            canvasText(&ctx, "closed", at: CGPoint(x: 2, y: 9), size: 9.5)
            canvasText(&ctx, "open", at: CGPoint(x: 2, y: size.height - 9), size: 9.5)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Face angle through the swing")
    }
}

import SwiftUI
import PutterLabKit

/// The stroke seen from above, with the face angle along the arc, and the face angle against time underneath.
/// Target and hole are on the left for both hands. Hand flips only the vertical axis.
struct StrokeAboveView: View {
    let trace: [TracePoint]
    let topTwistDeg: Double
    let twistDeg: Double
    let backS: Double
    let fwdS: Double
    let leftHanded: Bool

    private let W = 340.0, H = 205.0, PAD = 22.0
    /// Sideways distances are small, so the path is stretched to make the arc visible. Face lines keep true angles.
    private let stretch = 2.5
    private let faceLen = 6.0

    private struct Layout {
        var path: [PathPoint]
        var face: FaceCheck
        var k: Double
        var sx: (Double) -> Double
        var sy: (Double) -> Double
    }

    private func layout() -> Layout? {
        let tol = Tuning.v("faceWobbleDeg")
        let path = StrokePath.buildPath(trace)
        let face = StrokePath.analyseFace(trace, tolDeg: tol)
        if path.count < 2 { return nil }
        let xs = path.map(\.px)
        let ys = path.map { $0.py * stretch }
        let minX = min(xs.min() ?? 0, 0), maxX = max(xs.max() ?? 0, 0)
        let minY = min(ys.min() ?? 0, 0), maxY = max(ys.max() ?? 0, 0)
        let k = min((W - 2 * PAD) / max(1, maxX - minX), (H - 2 * PAD - 30) / max(1, maxY - minY + 2 * faceLen))
        let cx = (W - k * (maxX + minX)) / 2
        let cy = H / 2 - (k * (maxY + minY)) / 2
        let flip = leftHanded
        let width = W, height = H, stretchY = stretch
        return Layout(path: path, face: face, k: k,
                      sx: { width - (cx + k * $0) },
                      sy: { flip ? height - (cy - k * $0 * stretchY) : cy - k * $0 * stretchY })
    }

    var body: some View {
        let lay = layout()
        let face = lay?.face ?? StrokePath.analyseFace(trace, tolDeg: Tuning.v("faceWobbleDeg"))
        let arc = abs(topTwistDeg)
        let unevenText = face.ok ? "Face turned smoothly."
            : "Face turned unevenly in the \(face.phase == "back" ? "backswing" : "forward swing"), up to \(f1(face.maxDeg))° off a smooth turn."
        VStack(alignment: .leading, spacing: 6) {
            if let lay {
                ViewBox(width: W, height: H) {
                    Canvas { ctx, _ in drawTop(&ctx, lay) }
                }
                .accessibilityElement()
                .accessibilityLabel("Stroke from above. Arc \(f1(arc)) degrees. Backswing \(f2(backS)) seconds, forward swing \(f2(fwdS)) seconds. Face at impact \(ImpactStats.faceWords(twistDeg, leftHanded: leftHanded)). \(unevenText)")
                ViewBox(width: W, height: 84) {
                    Canvas { ctx, _ in drawGraph(&ctx, face) }
                }
                .accessibilityLabel("Face angle against time")
            }
            (Text("Arc \(f1(arc))°").bold() + Text(" · face at impact \(ImpactStats.faceWords(twistDeg, leftHanded: leftHanded)). ") + Text(unevenText).foregroundColor(face.ok ? Theme.ink : Theme.miss))
                .font(.footnote).foregroundStyle(Theme.ink)
            Explain("Drawn from the face direction and distance. Sideways is stretched ×\(f1(stretch)). Face lines show the true angle.")
        }
    }

    private func phasePoints(_ path: [PathPoint], _ ph: Int) -> [PathPoint] {
        let idx = path.indices.filter { path[$0].ph == ph }
        guard let first = idx.first, let last = idx.last else { return [] }
        return Array(path[max(0, first - 1)...last])
    }

    private func drawTop(_ ctx: inout GraphicsContext, _ lay: Layout) {
        let path = lay.path, face = lay.face, k = lay.k
        func pt(_ p: PathPoint) -> CGPoint { CGPoint(x: lay.sx(p.px), y: lay.sy(p.py)) }
        let y0 = lay.sy(0)
        ctx.stroke(.line(CGPoint(x: PAD / 2, y: y0), CGPoint(x: W - PAD / 2, y: y0)), Theme.lineStrong, width: 1, dash: [4, 4])
        canvasText(&ctx, "← hole · target line", at: CGPoint(x: PAD / 2, y: y0 + (leftHanded ? 14 : -6)))
        ctx.stroke(.polyline(phasePoints(path, 0).map(pt)), Theme.back, width: 3)
        ctx.stroke(.polyline(phasePoints(path, 1).map(pt)), Theme.accent, width: 3)
        ctx.stroke(.polyline(phasePoints(path, 2).map(pt)), Theme.accent, width: 2, dash: [2, 4], opacity: 0.7)
        let ball = CGRect(x: lay.sx(0) - 4.5, y: y0 - 4.5, width: 9, height: 9)
        ctx.fill(Path(ellipseIn: ball), with: .color(.white))
        ctx.stroke(Path(ellipseIn: ball), Theme.lineStrong, width: 1)

        func faceLine(_ p: PathPoint, _ len: Double) -> Path {
            let h = rad(p.yawDeg)
            // The face is square to the direction of the head. On screen the y axis points down.
            let dx = sin(h) * len * k / 2 * (leftHanded ? -1 : 1)
            let dy = -cos(h) * len * k / 2
            let c = pt(p)
            return .line(CGPoint(x: c.x - dx, y: c.y - dy), CGPoint(x: c.x + dx, y: c.y + dy))
        }

        // Face lines and time labels every 0.1 s within each of the back and forward swings.
        struct Mark { var i: Int; var label: String; var bad: Bool }
        var marks: [Mark] = []
        for (lo, hi, ph) in [(0.0, backS, 0), (backS, backS + fwdS, 1)] {
            var t = lo + (ph == 0 ? 0 : 0.1)
            while t <= hi + 1e-6 {
                var best = 0
                for j in path.indices where abs(path[j].t - t) < abs(path[best].t - t) { best = j }
                if abs(path[best].t - t) <= 0.06 {
                    // Back labels every 0.2 s, because the stroke is slow at the start and the labels would pile up.
                    let label = ph == 0 ? (Int(jsRound(t * 10)) % 2 == 0 ? f1(t) : "") : f1(t - backS)
                    marks.append(Mark(i: best, label: label, bad: best < face.flagged.count && face.flagged[best]))
                }
                t += 0.1
            }
        }
        // Flagged points between the marks still get a red face line.
        let marked = Set(marks.map(\.i))
        let extra = path.indices.filter { $0 < face.flagged.count && face.flagged[$0] && !marked.contains($0) }
        for (n, i) in extra.enumerated() where n % 3 == 0 {
            ctx.stroke(faceLine(path[i], faceLen), Theme.miss, width: 3.5)
        }
        for m in marks {
            let p = path[m.i]
            let col = m.bad ? Theme.miss : (p.ph == 0 ? Theme.back : Theme.accent)
            ctx.stroke(faceLine(p, faceLen), col, width: m.bad ? 3.5 : 2.5)
            let c = pt(p)
            ctx.fill(Path(ellipseIn: CGRect(x: c.x - 2.2, y: c.y - 2.2, width: 4.4, height: 4.4)), with: .color(p.ph == 0 ? Theme.back : Theme.accent))
            if !m.label.isEmpty {
                let above = p.ph == 0
                let off = (leftHanded ? -1.0 : 1.0) * (above ? -(faceLen * k) / 2 - 4 : (faceLen * k) / 2 + 11)
                canvasText(&ctx, m.label, at: CGPoint(x: c.x, y: c.y + off), color: p.ph == 0 ? Theme.back : Theme.accent, anchor: .center)
            }
        }
        canvasText(&ctx, "Back \(f2(backS)) s", at: CGPoint(x: W - PAD / 2, y: 14), size: 12, color: Theme.back, weight: .bold, anchor: .trailing)
        canvasText(&ctx, "Forward \(f2(fwdS)) s", at: CGPoint(x: PAD / 2, y: 14), size: 12, color: Theme.accent, weight: .bold, anchor: .leading)
    }

    private func drawGraph(_ ctx: inout GraphicsContext, _ face: FaceCheck) {
        let SH = 84.0
        let ang = trace.filter { $0.yawDeg.isFinite }
        let tMax = max(0.1, ang.last?.t ?? 0.1)
        let yMax = max(3, ang.map { abs($0.yawDeg) }.max() ?? 3) * 1.15
        func gx(_ t: Double) -> Double { 28 + (W - 40) * t / tMax }
        func gy(_ a: Double) -> Double { SH / 2 - a / yMax * (SH / 2 - 8) }
        func seg(_ ph: Int) -> [CGPoint] { ang.filter { $0.ph == ph }.map { CGPoint(x: gx($0.t), y: gy($0.yawDeg)) } }
        func joinPrev(_ ph: Int) -> [CGPoint] {
            guard let p = ang.last(where: { $0.ph == ph - 1 }) else { return [] }
            return [CGPoint(x: gx(p.t), y: gy(p.yawDeg))]
        }
        ctx.stroke(.line(CGPoint(x: 28, y: gy(0)), CGPoint(x: W - 12, y: gy(0))), Theme.lineStrong, width: 1, dash: [4, 4])
        canvasText(&ctx, "0°", at: CGPoint(x: 2, y: gy(0) + 3))
        canvasText(&ctx, leftHanded ? "open" : "closed", at: CGPoint(x: 2, y: 12))
        canvasText(&ctx, leftHanded ? "closed" : "open", at: CGPoint(x: 2, y: SH - 3))
        ctx.stroke(.polyline(seg(0)), Theme.back, width: 3)
        ctx.stroke(.polyline(joinPrev(1) + seg(1)), Theme.accent, width: 3)
        ctx.stroke(.polyline(joinPrev(2) + seg(2)), Theme.accent, width: 2, dash: [2, 4], opacity: 0.7)
        for (i, p) in ang.enumerated() where i < face.flagged.count && face.flagged[i] {
            ctx.fill(Path(ellipseIn: CGRect(x: gx(p.t) - 3, y: gy(p.yawDeg) - 3, width: 6, height: 6)), with: .color(Theme.miss))
        }
    }
}

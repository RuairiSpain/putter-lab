import SwiftUI
import PutterLabKit

/// The stroke from the side: head height along the stroke, with the impact height and the follow-through peak marked.
/// Back is on the right, forward on the left.
struct SideView: View {
    let m: SwingMetrics
    private let W = 340.0, H = 186.0, PAD = 26.0

    var body: some View {
        let tr = m.trace.filter { $0.xCm.isFinite && $0.zCm.isFinite }
        if tr.count >= 3 {
            let desc = "Stroke from the side. Head height at impact \(ImpactStats.upDownWords(m.zImpactCm, unit: " centimetres")) of address. Follow-through peak \(ImpactStats.upDownWords(m.followPeakCm, unit: " centimetres")). Attack angle \(ImpactStats.upDownWords(m.attackDeg, unit: " degrees"))."
            let stretch = Self.stretch(tr, W: W, H: H, PAD: PAD)
            VStack(alignment: .leading, spacing: 6) {
                ViewBox(width: W, height: H) { Canvas { ctx, _ in draw(&ctx, tr) } }
                    .accessibilityElement().accessibilityLabel(desc)
                (Text("Attack \(ImpactStats.upDownWords(m.attackDeg, unit: "°")) ").bold()
                 + Text("at impact (amber arrow). Head \(ImpactStats.upDownWords(m.zImpactCm, unit: " cm")) of address at impact, \(ImpactStats.upDownWords(m.followPeakCm, unit: " cm")) at the follow-through peak."))
                    .font(.footnote).foregroundStyle(Theme.ink)
                Explain("Height is stretched ×\(Int(jsRound(stretch))) and is good to about a centimetre at best.")
            }
        }
    }

    static func stretch(_ tr: [TracePoint], W: Double, H: Double, PAD: Double) -> Double {
        let xs = tr.map(\.xCm), zs = tr.map(\.zCm) + [0]
        let k = (W - 2 * PAD) / max(1, (xs.max() ?? 0) - (xs.min() ?? 0))
        let kz = (H - 2 * PAD - 18) / max(1, (zs.max() ?? 0) - (zs.min() ?? 0))
        return kz / k
    }

    private func draw(_ ctx: inout GraphicsContext, _ tr: [TracePoint]) {
        let xs = tr.map(\.xCm)
        let zs = tr.map(\.zCm) + [0]
        let minX = xs.min() ?? 0, maxX = xs.max() ?? 0
        let minZ = zs.min() ?? 0, maxZ = zs.max() ?? 0
        let k = (W - 2 * PAD) / max(1, maxX - minX)
        // Height changes are a centimetre or two, so the vertical scale is much larger than the horizontal one.
        let kz = (H - 2 * PAD - 18) / max(1, maxZ - minZ)
        func sx(_ x: Double) -> Double { W - PAD - k * (x - minX) }
        func sy(_ z: Double) -> Double { H - PAD - kz * (z - minZ) }
        func pts(_ ph: Int, join: Bool = false) -> [CGPoint] {
            let idx = tr.indices.filter { tr[$0].ph == ph }
            guard let f = idx.first, let l = idx.last else { return [] }
            let from = join ? max(0, f - 1) : f
            return tr[from...l].map { CGPoint(x: sx($0.xCm), y: sy($0.zCm)) }
        }
        ctx.stroke(.line(CGPoint(x: 10, y: sy(0)), CGPoint(x: W - 10, y: sy(0))), Theme.lineStrong, width: 1, dash: [4, 4])
        canvasText(&ctx, "Address height", at: CGPoint(x: W - 10, y: sy(0) + 12), anchor: .trailing)
        ctx.stroke(.polyline(pts(0)), Theme.back, width: 3)
        ctx.stroke(.polyline(pts(1, join: true)), Theme.accent, width: 3)
        ctx.stroke(.polyline(pts(2, join: true)), Theme.accent, width: 2, dash: [2, 4], opacity: 0.7)

        let ix = sx(0), iy = sy(m.zImpactCm)
        ctx.stroke(.line(CGPoint(x: ix, y: sy(minZ)), CGPoint(x: ix, y: sy(maxZ))), Theme.lineStrong, width: 1, dash: [4, 4])
        let ball = CGRect(x: ix - 5, y: iy - 5, width: 10, height: 10)
        ctx.fill(Path(ellipseIn: ball), with: .color(.white))
        ctx.stroke(Path(ellipseIn: ball), Theme.lineStrong, width: 1)

        // Attack arrow along the head's direction at impact.
        let iImp = tr.firstIndex { $0.ph == 2 } ?? -1
        let a = tr[max(0, iImp - 2)], b = tr[min(tr.count - 1, max(0, iImp + 1))]
        let dx = sx(b.xCm) - sx(a.xCm), dy = sy(b.zCm) - sy(a.zCm)
        let len = max(1e-9, (dx * dx + dy * dy).squareRoot())
        let ux = dx / len, uy = dy / len
        let ex = ix + ux * 30, ey = iy + uy * 30
        ctx.stroke(.line(CGPoint(x: ix, y: iy), CGPoint(x: ex, y: ey)), Theme.amber, width: 3)
        let head = Path.polyline([CGPoint(x: ex + ux * 7, y: ey + uy * 7), CGPoint(x: ex - uy * 4, y: ey + ux * 4), CGPoint(x: ex + uy * 4, y: ey - ux * 4)]).closedSubpath()
        ctx.fill(head, with: .color(Theme.amber))

        let follow = tr.filter { $0.ph == 2 }
        let peak = follow.reduce(TracePoint(t: 0, xCm: 0, zCm: m.zImpactCm, yawDeg: 0, ph: 2)) { $1.zCm > $0.zCm ? $1 : $0 }
        ctx.fill(Path(ellipseIn: CGRect(x: sx(peak.xCm) - 4, y: sy(peak.zCm) - 4, width: 8, height: 8)), with: .color(Theme.accent))
        canvasText(&ctx, "Impact \(ImpactStats.upDownWords(m.zImpactCm, unit: " cm")) · follow-through peak \(ImpactStats.upDownWords(m.followPeakCm, unit: " cm"))",
                   at: CGPoint(x: W / 2, y: H - 6), anchor: .center)
        canvasText(&ctx, "Back", at: CGPoint(x: W - 12, y: 14), size: 12, color: Theme.back, weight: .bold, anchor: .trailing)
        canvasText(&ctx, "Forward", at: CGPoint(x: 12, y: 14), size: 12, color: Theme.accent, weight: .bold)
    }
}

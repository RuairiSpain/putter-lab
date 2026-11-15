import SwiftUI
import PutterLabKit

/// The picture on a scorecard tile, drawn in the tile's colour. Angles are exaggerated so a degree
/// or two can be seen.
struct GlyphView: View {
    let glyph: Glyph
    let status: TileStatus
    static let angleX = 4.0

    private var main: Color { status == .out ? Theme.miss : Theme.accent }

    var body: some View {
        Canvas { ctx, size in
            // Drawn on an 80 by 44 sheet and scaled to the space given, so it fits a small or a large tile.
            ctx.scaleBy(x: size.width / 80, y: size.height / 44)
            draw(&ctx)
        }
        .aspectRatio(80.0 / 44.0, contentMode: .fit)
        .accessibilityHidden(true)
    }

    private func rotated(_ ctx: GraphicsContext, deg: Double, about c: CGPoint) -> GraphicsContext {
        var g = ctx
        g.translateBy(x: c.x, y: c.y)
        g.rotate(by: .degrees(-deg))
        g.translateBy(x: -c.x, y: -c.y)
        return g
    }

    private func draw(_ ctx: inout GraphicsContext) {
        let ref = Theme.lineStrong
        func P(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x, y: y) }
        switch glyph {
        case .angle(let d):
            let a = clamp(d * Self.angleX, -40, 40)
            ctx.stroke(.line(P(6, 22), P(74, 22)), ref, width: 1.5)
            ctx.stroke(.line(P(40, 6), P(40, 38)), ref, width: 1.5)
            var g = rotated(ctx, deg: a, about: P(40, 22))
            g.stroke(.line(P(40, 4), P(40, 40)), main, width: 2.5)
            g.fill(Path(roundedRect: CGRect(x: 34, y: 8, width: 6, height: 28), cornerRadius: 1.5), with: .color(main.opacity(0.85)))
        case .slope(let d):
            let a = clamp(d * Self.angleX, -40, 40)
            ctx.stroke(.line(P(6, 22), P(74, 22)), ref, width: 1.5)
            var g = rotated(ctx, deg: a, about: P(40, 22))
            g.stroke(.line(P(8, 22), P(72, 22)), main, width: 2.5)
            g.fill(.polyline([P(72, 22), P(64, 18), P(64, 26)]).closedSubpath(), with: .color(main))
        case .arc(let d, let yours):
            let k = clamp(d, 0, 30) * 0.7
            ctx.stroke(.line(P(6, 36), P(74, 36)), ref, width: 1.5)
            if let y = yours {
                let ky = clamp(y, 0, 30) * 0.7
                var p = Path(); p.move(to: P(8, 36)); p.addQuadCurve(to: P(72, 36), control: P(40, 36 - ky * 2))
                ctx.stroke(p, ref, width: 1.5)
            }
            var p = Path(); p.move(to: P(8, 36)); p.addQuadCurve(to: P(72, 36), control: P(40, 36 - k * 2))
            ctx.stroke(p, main, width: 2.5)
        case .bars(let back, let fwd):
            let m = max(back, fwd, 0.01)
            let bw = clamp(back / m * 68, 2, 68), fw = clamp(fwd / m * 68, 2, 68)
            ctx.fill(Path(roundedRect: CGRect(x: 6, y: 9, width: bw, height: 10), cornerRadius: 3), with: .color(Theme.back))
            ctx.fill(Path(roundedRect: CGRect(x: 6, y: 26, width: fw, height: 10), cornerRadius: 3), with: .color(main))
        case .height(let imp, let peak):
            func y(_ cm: Double) -> Double { clamp(30 - cm * 10, 6, 40) }
            ctx.stroke(.line(P(6, 30), P(74, 30)), ref, width: 1.5)
            ctx.stroke(.line(P(26, 30), P(26, y(imp))), main, width: 2.5)
            ctx.fill(Path(ellipseIn: CGRect(x: 26 - 3.5, y: y(imp) - 3.5, width: 7, height: 7)), with: .color(main))
            ctx.stroke(.line(P(54, 30), P(54, y(peak))), main, width: 2.5, dash: [3, 3])
            ctx.fill(Path(ellipseIn: CGRect(x: 54 - 3.5, y: y(peak) - 3.5, width: 7, height: 7)), with: .color(main))
        case .rate(let dps):
            var p = Path()
            p.addArc(center: P(40, 30), radius: 18, startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
            ctx.stroke(p, main, width: 2.5)
            let tri: [CGPoint] = dps >= 0 ? [P(16, 30), P(28, 32), P(20, 22)] : [P(64, 30), P(52, 32), P(60, 22)]
            ctx.fill(Path.polyline(tri).closedSubpath(), with: .color(main))
        case .roll(let roll, let aim):
            let w = clamp(roll / max(0.1, aim) * 40, 2, 68)
            ctx.stroke(.line(P(6, 22), P(74, 22)), ref, width: 1.5)
            ctx.stroke(.line(P(6, 22), P(6 + w, 22)), main, width: 5)
            ctx.stroke(.line(P(46, 10), P(46, 34)), ref, width: 1.5)
            let ball = CGRect(x: 6 + w - 4, y: 18, width: 8, height: 8)
            ctx.fill(Path(ellipseIn: ball), with: .color(.white))
            ctx.stroke(Path(ellipseIn: ball), ref, width: 1)
        case .smooth(let ok):
            var p = Path()
            if ok {
                p.move(to: P(6, 30))
                p.addCurve(to: P(40, 14), control1: P(26, 30), control2: P(28, 12))
                p.addCurve(to: P(74, 12), control1: P(52, 16), control2: P(60, 30))
            } else {
                p.move(to: P(6, 30))
                p.addCurve(to: P(32, 14), control1: P(20, 28), control2: P(24, 14))
                p.addLine(to: P(36, 32)); p.addLine(to: P(42, 10)); p.addLine(to: P(48, 30))
                p.addCurve(to: P(74, 12), control1: P(60, 28), control2: P(66, 14))
            }
            ctx.stroke(p, main, width: 2.5)
        }
    }
}

extension Path {
    func closedSubpath() -> Path { var p = self; p.closeSubpath(); return p }
}

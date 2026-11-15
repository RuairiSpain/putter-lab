import SwiftUI
import PutterLabKit

/// The phone seen from above. The long arrow is the start line. The dashed line points at the hole.
struct PhoneDiagram: View {
    let aimRightDeg: Double

    var body: some View {
        let length = 170.0
        let dx = tan(rad(aimRightDeg)) * length
        Canvas { ctx, size in
            let k = min(size.width / 230, size.height / 250)
            let ox = (size.width - 230 * k) / 2
            func p(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: ox + x * k, y: y * k) }
            let ink = GraphicsContext.Shading.color(Theme.ink)
            ctx.stroke(Path(roundedRect: CGRect(x: ox + 30 * k, y: 15 * k, width: 100 * k, height: 220 * k), cornerRadius: 12 * k),
                       with: ink, lineWidth: 2)
            var start = Path(); start.move(to: p(80, 225)); start.addLine(to: p(80, 55))
            ctx.stroke(start, with: .color(Theme.accent), lineWidth: 4)
            var head = Path(); head.move(to: p(80, 40)); head.addLine(to: p(70, 60)); head.addLine(to: p(90, 60)); head.closeSubpath()
            ctx.fill(head, with: .color(Theme.accent))
            var hole = Path(); hole.move(to: p(80, 225)); hole.addLine(to: p(80 - dx, 225 - length))
            ctx.stroke(hole, with: ink, style: StrokeStyle(lineWidth: 2, dash: [6 * k, 4 * k]))
            let c = p(80 - dx, 225 - length)
            ctx.stroke(Path(ellipseIn: CGRect(x: c.x - 5 * k, y: c.y - 5 * k, width: 10 * k, height: 10 * k)), with: ink, lineWidth: 2)
            ctx.draw(Text("Hole line").font(.system(size: 11 * k)).foregroundColor(Theme.muted), at: p(138, 62), anchor: .leading)
            ctx.draw(Text("Start line").font(.system(size: 11 * k)).foregroundColor(Theme.muted), at: p(138, 112), anchor: .leading)
        }
        .aspectRatio(230.0 / 250.0, contentMode: .fit)
        .frame(maxWidth: 260)
        .accessibilityElement()
        .accessibilityLabel("Phone screen. The long line is the start line. The hole line leans \(f1(abs(aimRightDeg))) degrees \(aimRightDeg >= 0 ? "left" : "right").")
    }
}

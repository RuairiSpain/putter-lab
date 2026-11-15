import SwiftUI
import PutterLabKit

/// The putter seen from above at the moment of impact, with the target line, the path and the face. Angles are drawn ×4.
struct ImpactView: View {
    let m: SwingMetrics
    let distanceM: Double
    let leftHanded: Bool

    private let W = 340.0, angleX = 4.0, drawMax = 25.0

    var body: some View {
        let rate = ImpactStats.closureRateDps(m.trace, impactS: m.backS + m.fwdS)
        let ftp = m.twistDeg - m.pathDeg
        let off = ImpactStats.offlineAtHoleCm(faceDeg: m.twistDeg, distanceM: distanceM)
        let lh = leftHanded
        let desc = "Impact from above. Face to target \(ImpactStats.faceWords(m.twistDeg, leftHanded: lh)). Path \(ImpactStats.sideWords(m.pathDeg)). Face to path \(ImpactStats.faceWords(ftp, leftHanded: lh)). Face rotation \(Int(jsRound(abs(rate)))) degrees a second."
        VStack(alignment: .leading, spacing: 6) {
            ViewBox(width: W, height: 190) {
                Canvas { ctx, _ in draw(&ctx, rate: rate, ftp: ftp) }
            }
            .accessibilityElement()
            .accessibilityLabel(desc)
            let side = abs(off) < 0.5 ? "sends the ball on line from \(f1(distanceM)) m."
                : "sends the ball about \(f1(abs(off))) cm \(off >= 0 ? "left" : "right") of the hole from \(f1(distanceM)) m."
            (Text("Face \(ImpactStats.faceWords(m.twistDeg, leftHanded: lh)) ").bold() + Text(side))
                .font(.footnote).foregroundStyle(Theme.ink)
            Explain("Angles are drawn ×\(Int(angleX)). Path is an estimate from the movement of the head.")
        }
    }

    private func draw(_ ctx: inout GraphicsContext, rate: Double, ftp: Double) {
        let face = clamp(m.twistDeg * angleX, -drawMax, drawMax)
        let path = clamp(m.pathDeg * angleX, -drawMax, drawMax)
        let cx = 215.0, cy = 98.0, x0 = 30.0
        let y0 = cy + (cx - x0) * tan(rad(path))
        let lh = leftHanded

        var g = ctx
        if lh {
            g.translateBy(x: W / 2, y: cy); g.rotate(by: .degrees(180)); g.translateBy(x: -W / 2, y: -cy)
        } else {
            g.translateBy(x: W, y: 0); g.scaleBy(x: -1, y: 1)
        }
        g.stroke(.line(CGPoint(x: 12, y: cy), CGPoint(x: W - 12, y: cy)), Theme.lineStrong, width: 1, dash: [4, 4])
        g.stroke(.line(CGPoint(x: x0, y: y0), CGPoint(x: cx, y: cy)), Theme.accent, width: 3)
        let ball = CGRect(x: cx + 52 - 10, y: cy - 10, width: 20, height: 20)
        g.fill(Path(ellipseIn: ball), with: .color(.white))
        g.stroke(Path(ellipseIn: ball), Theme.lineStrong, width: 1)
        var h = g
        h.translateBy(x: cx, y: cy); h.rotate(by: .degrees(-face)); h.translateBy(x: -cx, y: -cy)
        let head = Path(roundedRect: CGRect(x: cx - 9, y: cy - 32, width: 14, height: 64), cornerRadius: 3)
        h.fill(head, with: .color(Theme.muted.opacity(0.35)))
        h.stroke(head, Theme.lineStrong, width: 1)
        h.stroke(.line(CGPoint(x: cx + 5, y: cy - 46), CGPoint(x: cx + 5, y: cy + 46)), Theme.back, width: 3)

        canvasText(&ctx, "Path \(ImpactStats.sideWords(m.pathDeg))", at: CGPoint(x: 12, y: 20), size: 12, color: Theme.accent, weight: .bold)
        canvasText(&ctx, "Face \(ImpactStats.faceWords(m.twistDeg, leftHanded: lh))", at: CGPoint(x: W - 12, y: 20), size: 12, color: Theme.back, weight: .bold, anchor: .trailing)
        canvasText(&ctx, "Face to path \(ImpactStats.faceWords(ftp, leftHanded: lh))", at: CGPoint(x: 12, y: 182))
        canvasText(&ctx, "Face \(Int(jsRound(abs(rate))))°/s \(ImpactStats.rotationWords(rate, leftHanded: lh))", at: CGPoint(x: W - 12, y: 182), anchor: .trailing)
    }
}

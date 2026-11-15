import SwiftUI
import PutterLabKit

/// The face angle at every sample, one tick each, for the back and for the forward swing.
/// Colour is the gap from a smooth turn.
struct FaceStripsView: View {
    let trace: [TracePoint]
    let tol: Double
    let leftHanded: Bool
    private let W = 340.0, RH = 64.0

    var body: some View {
        let face = StrokePath.analyseFace(trace, tolDeg: tol)
        let st = Lab.faceStages(trace)
        let lh = leftHanded
        VStack(alignment: .leading, spacing: 6) {
            ViewBox(width: W, height: RH * 2 + 14) { Canvas { ctx, _ in draw(&ctx, face) } }
                .accessibilityElement()
                .accessibilityLabel("Face angle at each moment. \(face.ok ? "Smooth." : "Uneven, up to \(f1(face.maxDeg)) degrees off a smooth turn.")")
            if let st {
                Text("Start \(ImpactStats.faceWords(st.startDeg, leftHanded: lh)) · Impact \(ImpactStats.faceWords(st.impactDeg, leftHanded: lh)) · End \(ImpactStats.faceWords(st.endDeg, leftHanded: lh))")
                    .font(.footnote.bold()).foregroundStyle(Theme.ink)
            }
            (Text("Each tick is the face angle at that moment. Up is \(lh ? "open" : "closed"). ")
             + Text("Green").foregroundColor(Theme.accent).bold() + Text(" is a smooth turn, ")
             + Text("amber").foregroundColor(Theme.amber).bold() + Text(" is half the limit off, ")
             + Text("red").foregroundColor(Theme.miss).bold() + Text(" is past the limit."))
                .font(.footnote).foregroundStyle(Theme.muted)
        }
    }

    private func draw(_ ctx: inout GraphicsContext, _ face: FaceCheck) {
        let maxAbs = max(2, trace.map { abs($0.yawDeg) }.max() ?? 2)
        for (ri, row) in [(0, "Back"), (1, "Forward")].enumerated() {
            let ph = row.0
            let idx = trace.indices.filter { trace[$0].ph == ph }
            let t0 = idx.first.map { trace[$0].t } ?? 0
            let span = idx.isEmpty ? 1 : max(0.05, trace[idx[idx.count - 1]].t - t0)
            let base = Double(ri) * (RH + 8) + RH / 2 + 6
            let avg = mean(idx.map { trace[$0].yawDeg })
            ctx.stroke(.line(CGPoint(x: 48, y: base), CGPoint(x: W - 8, y: base)), Theme.lineStrong, width: 1, dash: [4, 4])
            canvasText(&ctx, row.1, at: CGPoint(x: 4, y: base - 4), size: 12, color: ph == 0 ? Theme.back : Theme.accent, weight: .bold)
            canvasText(&ctx, ImpactStats.faceWords(avg, leftHanded: leftHanded), at: CGPoint(x: 4, y: base + 10))
            for i in idx {
                let p = trace[i]
                let x = 48 + (W - 60) * (p.t - t0) / span
                let h = p.yawDeg / maxAbs * (RH / 2 - 4)
                let res = i < face.residuals.count ? face.residuals[i] : 0
                let color = res > tol ? Theme.miss : (res > tol / 2 ? Theme.amber : Theme.accent)
                ctx.stroke(.line(CGPoint(x: x, y: base), CGPoint(x: x, y: base - h)), color, width: 2.5)
            }
        }
    }
}

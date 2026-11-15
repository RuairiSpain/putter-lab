import SwiftUI

/// A drawing area with a fixed coordinate space, like an SVG viewBox. It scales to the available width and keeps
/// the aspect ratio, so the same coordinates as the web app can be used.
struct ViewBox<Content: View>: View {
    let width: CGFloat
    let height: CGFloat
    @ViewBuilder var content: () -> Content

    var body: some View {
        GeometryReader { geo in
            let s = geo.size.width / width
            content()
                .frame(width: width, height: height, alignment: .topLeading)
                .scaleEffect(s, anchor: .topLeading)
                .frame(width: geo.size.width, height: height * s, alignment: .topLeading)
        }
        .aspectRatio(width / height, contentMode: .fit)
    }
}

/// Helpers for drawing in viewBox coordinates.
extension Path {
    static func line(_ a: CGPoint, _ b: CGPoint) -> Path {
        var p = Path(); p.move(to: a); p.addLine(to: b); return p
    }
    static func polyline(_ pts: [CGPoint]) -> Path {
        var p = Path()
        guard let f = pts.first else { return p }
        p.move(to: f)
        for q in pts.dropFirst() { p.addLine(to: q) }
        return p
    }
}

extension GraphicsContext {
    mutating func stroke(_ path: Path, _ color: Color, width: CGFloat, dash: [CGFloat] = [], cap: CGLineCap = .round, opacity: Double = 1) {
        let style = StrokeStyle(lineWidth: width, lineCap: cap, lineJoin: .round, dash: dash)
        self.stroke(path, with: .color(color.opacity(opacity)), style: style)
    }
}

/// Simple text drawn into a Canvas.
func canvasText(_ ctx: inout GraphicsContext, _ s: String, at p: CGPoint, size: CGFloat = 9.5, color: Color = Theme.muted,
                weight: Font.Weight = .regular, anchor: UnitPoint = .leading) {
    let t = Text(s).font(.system(size: size, weight: weight)).foregroundColor(color)
    ctx.draw(ctx.resolve(t), at: p, anchor: anchor)
}

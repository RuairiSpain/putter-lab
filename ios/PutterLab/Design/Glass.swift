import SwiftUI

/// A content card: a flat tile in the scheme's card colour with a hairline border. Apple's guidance is that Liquid Glass
/// belongs to the control and navigation layer, so content stays flat and only controls (`glassControl`) use the glass
/// effect. This also keeps the scrolling screens cheap, since every glass surface is a separate live render.
struct GlassCard: ViewModifier {
    var radius: CGFloat = Theme.radius
    var tint: Color?
    var fill: AnyShapeStyle?
    var border: Color?

    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        content
            .background(tint ?? .clear, in: shape)
            .background(fill ?? AnyShapeStyle(Theme.card), in: shape)
            .overlay(shape.strokeBorder(border ?? Theme.line, lineWidth: border == nil ? 1 : 1.5))
    }
}

/// Liquid Glass on iOS 26, a blurred capsule before that. Use it on buttons and chips, not on content.
struct GlassControl: ViewModifier {
    var interactive = true

    func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content.glassEffect(interactive ? .regular.interactive() : .regular, in: Capsule())
        } else {
            content.background(.ultraThinMaterial, in: Capsule())
        }
        #else
        content.background(.ultraThinMaterial, in: Capsule())
        #endif
    }
}

extension View {
    func glassCard(radius: CGFloat = Theme.radius, tint: Color? = nil, fill: AnyShapeStyle? = nil, border: Color? = nil) -> some View {
        modifier(GlassCard(radius: radius, tint: tint, fill: fill, border: border))
    }
    func glassControl(interactive: Bool = true) -> some View {
        modifier(GlassControl(interactive: interactive))
    }
}

/// The app background: the scheme's ground colour. The dark schemes add a soft glow in the corners.
struct AppBackground: View {
    var body: some View {
        ZStack {
            Theme.paper
            if Theme.isDark {
                RadialGradient(colors: [Theme.accent.opacity(0.16), .clear], center: .topTrailing, startRadius: 0, endRadius: 420)
                RadialGradient(colors: [Theme.back.opacity(0.08), .clear], center: .bottomLeading, startRadius: 0, endRadius: 380)
            }
        }
        .ignoresSafeArea()
    }
}

extension View {
    /// A list on the scheme's background instead of the system grey.
    func themedList() -> some View {
        scrollContentBackground(.hidden).background(AppBackground())
    }
}

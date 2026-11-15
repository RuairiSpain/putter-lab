import SwiftUI
import UIKit

/// Colour and shape tokens. They come from the scheme the person chose, see `AppScheme`.
/// Reading a token inside a view body makes the view redraw when the scheme changes.
enum Theme {
    private static var p: Palette { ThemeStore.shared.palette }

    static var paper: Color { Color(hex: p.paper) }
    static var card: Color { Color(hex: p.card) }
    static var card2: Color { Color(hex: p.card2) }
    static var ink: Color { Color(hex: p.ink) }
    static var muted: Color { Color(hex: p.muted) }
    static var accent: Color { Color(hex: p.accent) }
    static var onAccent: Color { Color(hex: p.onAccent) }
    static var good: Color { Color(hex: p.good) }
    static var near: Color { Color(hex: p.near) }
    static var miss: Color { Color(hex: p.miss) }
    /// The second accent. It is the backswing colour.
    static var back: Color { Color(hex: p.accent2) }
    static var amber: Color { Color(hex: p.amber) }
    static var line: Color { Color(hex: p.line) }
    static var lineStrong: Color { Color(hex: p.lineStrong) }
    static var track: Color { Color(hex: p.track) }
    static var goodBg: Color { good.opacity(0.16) }
    static var missBg: Color { miss.opacity(0.18) }
    static var nearBg: Color { near.opacity(0.15) }
    /// The grey band that marks the target zone on a strip or chart.
    static var zone: Color { ink.opacity(0.16) }

    /// Stroke colours for face and path: open, square, closed. They differ in lightness as well as hue.
    static var open: Color { amber }
    static var square: Color { ink }
    static var closed: Color { back }

    static var radius: CGFloat { p.radius }
    static let gap: CGFloat = 12
    static var isDark: Bool { p.isDark }
    static var fontDesign: Font.Design { p.fontDesign }

    static var heroStyle: LinearGradient {
        LinearGradient(colors: [Color(hex: p.heroFrom), Color(hex: p.heroTo)], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
    static var heroInk: Color { Color(hex: p.heroInk) }

    /// A pastel fill for the nth large tile on the Daylight scheme. Nil on the dark schemes.
    static func tint(_ n: Int) -> Color? {
        let t = p.tints
        return t.isEmpty ? nil : Color(hex: t[((n % t.count) + t.count) % t.count])
    }
}

/// Number formatting used on screen.
func f1(_ x: Double) -> String { String(format: "%.1f", x) }
func f2(_ x: Double) -> String { String(format: "%.2f", x) }

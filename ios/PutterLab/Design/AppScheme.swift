import SwiftUI
import Observation

/// The colour schemes the person can choose from.
enum AppScheme: String, CaseIterable, Identifiable, Codable {
    case fairway, studio, daylight
    var id: String { rawValue }

    var title: String {
        switch self { case .fairway: "Fairway"; case .studio: "Studio"; case .daylight: "Daylight" }
    }
    var subtitle: String {
        switch self {
        case .fairway: "Dark, green. The classic look."
        case .studio: "Dark, violet and blue. More energy."
        case .daylight: "Light, pastel tiles. Best in direct sun."
        }
    }
    var palette: Palette {
        switch self { case .fairway: .fairway; case .studio: .studio; case .daylight: .daylight }
    }
}

/// The colours and shape of one scheme. Hex values are sRGB.
struct Palette {
    var isDark: Bool
    var paper: UInt32, card: UInt32, card2: UInt32, line: UInt32, lineStrong: UInt32
    var ink: UInt32, muted: UInt32
    var accent: UInt32, accent2: UInt32, onAccent: UInt32
    var good: UInt32, near: UInt32, miss: UInt32, amber: UInt32
    var track: UInt32
    /// Corner radius of a tile.
    var radius: CGFloat
    /// The hero tile: gradient colours and the text colour on it.
    var heroFrom: UInt32, heroTo: UInt32, heroInk: UInt32
    /// Pastel fills for large tiles. Empty on the dark schemes.
    var tints: [UInt32]
    var fontDesign: Font.Design

    static let fairway = Palette(
        isDark: true, paper: 0x050A08, card: 0x0F1A15, card2: 0x15241D, line: 0x22332A, lineStrong: 0x4A5C52,
        ink: 0xF5F8F6, muted: 0xA9B7B0, accent: 0x34D27B, accent2: 0x5AC8FA, onAccent: 0x04170D,
        good: 0x4BE08C, near: 0xFFD25A, miss: 0xFF8A80, amber: 0xFFB340, track: 0x1F2F27, radius: 22,
        heroFrom: 0x34D27B, heroTo: 0x8DEFB4, heroInk: 0x04170D, tints: [], fontDesign: .default)

    static let studio = Palette(
        isDark: true, paper: 0x08080C, card: 0x15151D, card2: 0x1C1C27, line: 0x2A2A38, lineStrong: 0x55556B,
        ink: 0xF4F4F8, muted: 0xA7A7BA, accent: 0x9B7BFF, accent2: 0x22D3EE, onAccent: 0x12082E,
        good: 0xB6F24A, near: 0xFBBF24, miss: 0xFB7185, amber: 0xF59E0B, track: 0x26263A, radius: 26,
        heroFrom: 0x6C4CF2, heroTo: 0x0B7EA8, heroInk: 0xFFFFFF, tints: [], fontDesign: .rounded)

    static let daylight = Palette(
        isDark: false, paper: 0xEDF1F5, card: 0xFFFFFF, card2: 0xF5F7FA, line: 0xDCE3EA, lineStrong: 0x8A98A0,
        ink: 0x0E1A14, muted: 0x55635B, accent: 0x0A6B3F, accent2: 0x1D4FD6, onAccent: 0xFFFFFF,
        good: 0x0A6B3F, near: 0x8A5A00, miss: 0xB3261E, amber: 0x8F4E00, track: 0xE3E9EE, radius: 24,
        heroFrom: 0xD6F3E3, heroTo: 0xD6F3E3, heroInk: 0x0E1A14,
        tints: [0xD6F3E3, 0xE6DFFB, 0xD9E9FC, 0xFDE5D3], fontDesign: .default)
}

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255, opacity: opacity)
    }
}

/// The chosen scheme. Views read colours through `Theme`, which reads this object, so a change redraws them.
@Observable
final class ThemeStore {
    static let shared = ThemeStore()
    static let key = "putterlab.ui.scheme"

    var scheme: AppScheme {
        didSet { UserDefaults.standard.set(scheme.rawValue, forKey: Self.key) }
    }
    var palette: Palette { scheme.palette }

    private init() {
        scheme = UserDefaults.standard.string(forKey: Self.key).flatMap(AppScheme.init(rawValue:)) ?? .fairway
    }
}

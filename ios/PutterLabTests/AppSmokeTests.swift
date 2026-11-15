import XCTest
import SwiftUI
@testable import PutterLab
import PutterLabKit

@MainActor
final class AppSmokeTests: XCTestCase {
    func testEnvironmentBuilds() {
        let env = AppEnvironment()
        XCTAssertEqual(env.head.source, .none)
        XCTAssertFalse(env.practice.running)
    }

    func testRootViewRenders() {
        let env = AppEnvironment()
        let host = UIHostingController(rootView: RootView()
            .environment(env).environment(env.settings).environment(env.practice).environment(env.align).environment(env.head)
            .environment(BentoLayoutModel(store: MemoryStore(), catalogue: BentoCatalogue.all)))
        host.loadViewIfNeeded()
        XCTAssertNotNil(host.view)
    }

    // MARK: Colour schemes

    private func luminance(_ hex: UInt32) -> Double {
        func f(_ c: Double) -> Double { c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
        let r = f(Double((hex >> 16) & 0xFF) / 255), g = f(Double((hex >> 8) & 0xFF) / 255), b = f(Double(hex & 0xFF) / 255)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    private func contrast(_ a: UInt32, _ b: UInt32) -> Double {
        let (hi, lo) = (max(luminance(a), luminance(b)), min(luminance(a), luminance(b)))
        return (hi + 0.05) / (lo + 0.05)
    }

    /// Text and status colours must be readable on the card and on the ground in every scheme.
    func testSchemeContrast() {
        for scheme in AppScheme.allCases {
            let p = scheme.palette
            for (name, fg) in [("ink", p.ink), ("muted", p.muted), ("accent", p.accent), ("good", p.good), ("near", p.near), ("miss", p.miss)] {
                XCTAssertGreaterThanOrEqual(contrast(fg, p.card), 4.5, "\(scheme) \(name) on card")
                XCTAssertGreaterThanOrEqual(contrast(fg, p.paper), 4.5, "\(scheme) \(name) on ground")
            }
            XCTAssertGreaterThanOrEqual(contrast(p.onAccent, p.accent), 4.5, "\(scheme) text on accent")
            XCTAssertGreaterThanOrEqual(contrast(p.heroInk, p.heroFrom), 4.5, "\(scheme) hero text, start")
            XCTAssertGreaterThanOrEqual(contrast(p.heroInk, p.heroTo), 4.5, "\(scheme) hero text, end")
            for tint in p.tints {
                for (name, fg) in [("ink", p.ink), ("muted", p.muted), ("accent", p.accent), ("miss", p.miss), ("near", p.near)] {
                    XCTAssertGreaterThanOrEqual(contrast(fg, tint), 4.5, "\(scheme) \(name) on tint")
                }
            }
        }
    }

    func testSchemeChoiceIsSaved() {
        let before = ThemeStore.shared.scheme
        defer { ThemeStore.shared.scheme = before }
        ThemeStore.shared.scheme = .daylight
        XCTAssertEqual(UserDefaults.standard.string(forKey: ThemeStore.key), "daylight")
        XCTAssertFalse(ThemeStore.shared.palette.isDark)
    }
}

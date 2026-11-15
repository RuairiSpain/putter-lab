import SwiftUI
import PutterLabKit

@main
struct PutterLabApp: App {
    @State private var env: AppEnvironment
    @State private var theme = ThemeStore.shared
    @State private var bento: BentoLayoutModel

    init() {
        let env = AppEnvironment()
        _env = State(initialValue: env)
        _bento = State(initialValue: BentoLayoutModel(store: env.store, catalogue: BentoCatalogue.all))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(env)
                .environment(env.settings)
                .environment(env.practice)
                .environment(env.align)
                .environment(env.head)
                .environment(bento)
                .tint(Theme.accent)
                .preferredColorScheme(theme.palette.isDark ? .dark : .light)
                .fontDesign(theme.palette.fontDesign)
        }
    }
}

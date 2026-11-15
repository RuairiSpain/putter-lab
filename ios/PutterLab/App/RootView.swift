import SwiftUI
import PutterLabKit

enum AppTab: String, CaseIterable, Identifiable, Hashable {
    case practice, align, history, settings, log
    var id: String { rawValue }
    var title: String {
        switch self {
        case .practice: "Practice"; case .align: "Align"; case .history: "History"
        case .settings: "Settings"; case .log: "Log"
        }
    }
    var symbol: String {
        switch self {
        case .practice: "figure.golf"; case .align: "scope"; case .history: "clock.arrow.circlepath"
        case .settings: "slider.horizontal.3"; case .log: "doc.text.magnifyingglass"
        }
    }
}

/// iPhone: a tab bar. iPad: a sidebar with the screen beside it.
struct RootView: View {
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var selection: AppTab = .practice
    @State private var sidebarSelection: AppTab? = .practice

    var body: some View {
        Group {
            if sizeClass == .regular { splitLayout } else { tabLayout }
        }
        .background(AppBackground())
    }

    private var tabLayout: some View {
        TabView(selection: $selection) {
            ForEach([AppTab.practice, .align, .history, .settings]) { tab in
                screen(tab)
                    .tabItem { Label(tab.title, systemImage: tab.symbol) }
                    .tag(tab)
            }
        }
    }

    private var splitLayout: some View {
        NavigationSplitView {
            List(AppTab.allCases, selection: $sidebarSelection) { tab in
                Label(tab.title, systemImage: tab.symbol).tag(tab as AppTab?)
            }
            .navigationTitle("Putter Lab")
        } detail: {
            screen(sidebarSelection ?? .practice)
        }
    }

    /// The scheme is part of the screen's identity, so every drawing closure reads the new colours after a change.
    @ViewBuilder
    private func screen(_ tab: AppTab) -> some View {
        content(tab).id(ThemeStore.shared.scheme)
    }

    @ViewBuilder
    private func content(_ tab: AppTab) -> some View {
        switch tab {
        case .practice: PracticeView()
        case .align: AlignView()
        case .history: HistoryView(onStartPractising: { selection = .practice; sidebarSelection = .practice })
        case .settings: SettingsView()
        case .log: NavigationStack { LogView() }
        }
    }
}

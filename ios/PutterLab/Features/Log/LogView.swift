import SwiftUI
import PutterLabKit

@MainActor
@Observable
private final class LogObserver {
    var tick = 0
    init() { plog.onChange = { [weak self] in Task { @MainActor in self?.tick += 1 } } }
    deinit { plog.onChange = nil }
}

struct LogView: View {
    private enum Filter: String, CaseIterable, Identifiable {
        case all = "Everything", warnings = "Warnings and errors", errors = "Errors", detail = "Detail"
        var id: String { rawValue }
    }
    @State private var observer = LogObserver()
    @State private var filter: Filter = .all
    @State private var message: String?
    @Environment(AppEnvironment.self) private var env

    var body: some View {
        let _ = observer.tick
        let all = plog.entries
        let shown = Array(all.filter(pass).reversed().prefix(200))
        let previous = plog.previousRun().filter { $0.level >= .warn }
        List {
            Section {
                Picker("Show", selection: $filter) { ForEach(Filter.allCases) { Text($0.rawValue).tag($0) } }
                if let message { Text(message).font(.footnote).foregroundStyle(.secondary) }
                if !previous.isEmpty {
                    Text("\(previous.count) warnings or errors were saved from earlier runs.").font(.footnote).foregroundStyle(Theme.near)
                }
            }
            Section {
                if shown.isEmpty { Text("Nothing logged yet.").foregroundStyle(.secondary) }
                ForEach(shown) { e in
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(Self.time(e.t)) · \(e.level.name) · \(e.scope)").font(.caption.monospaced())
                            .foregroundStyle(color(e.level))
                        Text(e.msg).font(.subheadline)
                        if let d = e.data, !d.isEmpty {
                            Text(d.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: " "))
                                .font(.caption.monospaced()).foregroundStyle(.secondary)
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .themedList()
        .navigationTitle("Log")
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: filter) { _, f in plog.setLevel(f == .detail ? .debug : .info) }
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button { UIPasteboard.general.string = exportText; message = "Copied." } label: { Image(systemName: "doc.on.doc") }
                    .accessibilityLabel("Copy")
                ShareLink(item: exportText, subject: Text("Putter Lab log")) { Image(systemName: "square.and.arrow.up") }
                    .accessibilityLabel("Share")
                Button(role: .destructive) { plog.clear(); message = "Cleared." } label: { Image(systemName: "trash") }
                    .accessibilityLabel("Clear")
            }
        }
    }

    private var exportText: String {
        plog.exportText(extra: [
            "device": UIDevice.current.model,
            "system": "\(UIDevice.current.systemName) \(UIDevice.current.systemVersion)",
            "sensor": env.head.source.rawValue,
        ])
    }

    private func pass(_ e: LogEntry) -> Bool {
        switch filter {
        case .all, .detail: true
        case .warnings: e.level >= .warn
        case .errors: e.level >= .error
        }
    }

    private func color(_ l: LogLevel) -> Color { l == .error ? Theme.miss : l == .warn ? Theme.near : .secondary }

    private static func time(_ ms: Double) -> String {
        Date(timeIntervalSince1970: ms / 1000).formatted(.dateTime.hour().minute().second())
    }
}

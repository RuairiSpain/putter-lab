import SwiftUI
import PutterLabKit

struct SettingsView: View {
    @Environment(SettingsModel.self) private var settings
    @Environment(BentoLayoutModel.self) private var bento
    @State private var confirmAll = false

    private static let shown: [SettingGroup] = [.putt, .gear, .align, .practice, .targets, .detect, .scoring, .views]

    var body: some View {
        let _ = settings.version
        NavigationStack {
            List {
                Section("Appearance") { AppearancePicker() }
                Section {
                    Button("Reset tile layout") { bento.reset() }
                } header: { Text("Tiles") } footer: {
                    Text("Move, resize and hide tiles with Edit tiles above the results on Practice.")
                }
                Section {
                    ForEach(Self.shown, id: \.self) { g in
                        let info = SettingsSchema.groups.first { $0.id == g }
                        NavigationLink { GroupSettingsView(group: g) } label: {
                            HStack {
                                Text(info?.label ?? g.rawValue)
                                Spacer()
                                let n = settings.changedCount(in: g)
                                if n > 0 { Badge(text: "\(n) changed") }
                            }
                        }
                    }
                    NavigationLink("Fixed values") { FixedValuesView() }
                }
                Section {
                    NavigationLink { LogView() } label: { Label("Log", systemImage: "doc.text.magnifyingglass") }
                }
                Section {
                    Button("Reset all settings", role: .destructive) { confirmAll = true }
                        .disabled(settings.changedCount == 0)
                } footer: { Text("Saved on this device.") }
            }
            .themedList()
            .navigationTitle("Settings")
            .confirmationDialog("Reset every setting to its default?", isPresented: $confirmAll, titleVisibility: .visible) {
                Button("Reset all", role: .destructive) { settings.resetAll() }
            }
        }
    }
}

struct GroupSettingsView: View {
    let group: SettingGroup
    @Environment(SettingsModel.self) private var settings

    var body: some View {
        let _ = settings.version
        let info = SettingsSchema.groups.first { $0.id == group }
        List {
            Section { Text(info?.blurb ?? "").font(.subheadline).foregroundStyle(.secondary) }
            ForEach(SettingsSchema.all.filter { $0.group == group }) { def in
                SettingRow(def: def).listRowBackground(Color.clear)
            }
            Section {
                Button("Reset this tab", role: .destructive) { settings.resetGroup(group) }
                    .disabled(settings.changedCount(in: group) == 0)
            }
        }
        .themedList()
        .navigationTitle(info?.label ?? "")
        .navigationBarTitleDisplayMode(.inline)
        .scrollDismissesKeyboard(.interactively)
    }
}

private struct SettingRow: View {
    let def: SettingDef
    @Environment(SettingsModel.self) private var settings
    @State private var error: String?

    var body: some View {
        let value = settings.value(def.key)
        let changed = settings.isChanged(def.key)
        let outside = def.kind == .number && (value < def.normalLow || value > def.normalHigh)
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(def.label).font(.headline)
                Spacer()
                if changed { Button("Reset") { error = nil; settings.reset(def.key) }.font(.subheadline) }
            }
            HStack(spacing: 6) {
                Badge(text: SettingsSchema.sourceLabel[def.source] ?? "")
                if changed { Badge(text: "Changed") }
                if outside { Badge(text: "Outside typical range") }
            }
            Text(def.explain).font(.footnote).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            if def.kind == .bool {
                Toggle(def.label, isOn: Binding(get: { value >= 0.5 }, set: { error = settings.set(def.key, $0 ? 1 : 0) }))
                    .labelsHidden()
            } else {
                HStack {
                    TextField("", value: Binding(get: { value }, set: { error = settings.set(def.key, $0) }),
                              format: .number.precision(.fractionLength(0...3)))
                        .keyboardType(.numbersAndPunctuation).multilineTextAlignment(.trailing)
                        .textFieldStyle(.roundedBorder).frame(width: 100)
                        .accessibilityLabel(def.label)
                    if !def.unit.isEmpty { Text(def.unit).foregroundStyle(.secondary) }
                    Stepper("", value: Binding(get: { value }, set: { error = settings.set(def.key, $0) }),
                            in: def.min...def.max, step: def.step).labelsHidden()
                }
                RangeBar(def: def, value: value)
                Text("Typical range: \(fixed(def.normalLow, 2)) to \(fixed(def.normalHigh, 2)) \(def.unit). Default: \(fixed(def.def, 2)). \(SettingsSchema.appliesNote[def.applies] ?? "")")
                    .font(.caption).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
            if let error { Text(error).font(.footnote).foregroundStyle(Theme.miss) }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .contain)
    }
}

/// The allowed range as a bar, with the typical band shaded, the default as a tick and the current value as a dot.
private struct RangeBar: View {
    let def: SettingDef
    let value: Double

    var body: some View {
        GeometryReader { g in
            let span = max(def.max - def.min, .leastNonzeroMagnitude)
            func x(_ v: Double) -> CGFloat { CGFloat(clamp((v - def.min) / span, 0, 1)) * g.size.width }
            ZStack(alignment: .leading) {
                Capsule().fill(Theme.muted.opacity(0.2)).frame(height: 6)
                Capsule().fill(Theme.good.opacity(0.45)).frame(width: max(4, x(def.normalHigh) - x(def.normalLow)), height: 6)
                    .offset(x: x(def.normalLow))
                Rectangle().fill(Theme.muted).frame(width: 2, height: 14).offset(x: x(def.def) - 1)
                Circle().fill(Theme.accent).frame(width: 12, height: 12).offset(x: x(value) - 6)
            }
            .frame(maxHeight: .infinity)
        }
        .frame(height: 16)
        .accessibilityHidden(true)
    }
}

struct FixedValuesView: View {
    var body: some View {
        List(SettingsSchema.fixed) { f in
            VStack(alignment: .leading, spacing: 4) {
                HStack { Text(f.label).font(.headline); Spacer(); Text(f.value).foregroundStyle(.secondary) }
                Text(f.explain).font(.footnote).foregroundStyle(.secondary)
                Badge(text: SettingsSchema.sourceLabel[f.source] ?? "")
            }
            .accessibilityElement(children: .combine)
        }
        .themedList()
        .navigationTitle("Fixed values")
        .navigationBarTitleDisplayMode(.inline)
    }
}

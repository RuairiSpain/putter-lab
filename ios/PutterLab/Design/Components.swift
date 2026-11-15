import SwiftUI

/// A titled glass section, the native version of the web app's setting row.
struct SectionCard<Content: View, Trailing: View>: View {
    let title: String
    @ViewBuilder var trailing: () -> Trailing
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(title).font(.headline).foregroundStyle(Theme.ink)
                Spacer()
                trailing()
            }
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .glassCard()
    }
}

extension SectionCard {
    init(_ title: String, @ViewBuilder trailing: @escaping () -> Trailing, @ViewBuilder content: @escaping () -> Content) {
        self.title = title
        self.trailing = trailing
        self.content = content
    }
}

extension SectionCard where Trailing == EmptyView {
    init(_ title: String, @ViewBuilder content: @escaping () -> Content) {
        self.title = title
        self.trailing = { EmptyView() }
        self.content = content
    }
}

/// A collapsible glass section.
struct DisclosureCard<Content: View>: View {
    let title: String
    var badge: String?
    @State private var open = false
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                withAnimation(.snappy) { open.toggle() }
            } label: {
                HStack {
                    Text(title).font(.headline).foregroundStyle(Theme.ink)
                    Spacer()
                    if let badge { Badge(text: badge) }
                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.muted).rotationEffect(.degrees(open ? 90 : 0))
                }
                .padding(14)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(.isButton)
            .accessibilityValue(open ? "Expanded" : "Collapsed")
            if open {
                VStack(alignment: .leading, spacing: 10) { content() }
                    .padding([.horizontal, .bottom], 14)
                    .transition(.opacity)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassCard()
    }
}

struct Badge: View {
    let text: String
    var body: some View {
        Text(text).font(.caption.weight(.semibold)).foregroundStyle(Theme.muted)
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(Theme.muted.opacity(0.15), in: Capsule())
    }
}

/// Small explanatory text.
struct Explain: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text).font(.footnote).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true)
    }
}

/// The sensor status pill at the top of Practice.
struct StatusChip: View {
    enum Kind { case ok, warn, none }
    let text: String
    let kind: Kind
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: kind == .ok ? "checkmark.circle.fill" : kind == .warn ? "exclamationmark.triangle.fill" : "circle")
            Text(text).lineLimit(1)
        }
        .font(.footnote.weight(.semibold))
        .foregroundStyle(kind == .ok ? Theme.good : kind == .warn ? Theme.near : Theme.muted)
        .padding(.horizontal, 10).padding(.vertical, 6)
        .glassControl(interactive: false)
    }
}

struct Banner: View {
    let text: String
    var warning = true
    var body: some View {
        Label(text, systemImage: warning ? "exclamationmark.triangle.fill" : "info.circle.fill")
            .font(.subheadline).foregroundStyle(warning ? Theme.near : Theme.ink)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(12)
            .background(warning ? Theme.nearBg : Color.secondary.opacity(0.12), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

/// The large accent button used for Start.
struct BigButtonStyle: ButtonStyle {
    var running = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.title3.weight(.bold))
            .foregroundStyle(running ? Theme.ink : Theme.onAccent)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(running ? Theme.miss.opacity(0.55) : Theme.accent, in: Capsule())
            .opacity(configuration.isPressed ? 0.8 : 1)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
    }
}

/// A compact secondary button.
struct PillButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, 14)
            .frame(minHeight: 44)
            .background(Theme.muted.opacity(configuration.isPressed ? 0.28 : 0.16), in: Capsule())
            .contentShape(Capsule())
    }
}

/// A numeric text field that reports invalid text instead of crashing.
struct NumberField: View {
    let title: String
    @Binding var value: Double
    var step: Double = 0.1
    var range: ClosedRange<Double> = 0...1000
    var unit: String = ""

    var body: some View {
        HStack {
            Text(title).foregroundStyle(Theme.ink)
            Spacer()
            TextField("", value: $value, format: .number.precision(.fractionLength(0...2)))
                .keyboardType(.decimalPad).multilineTextAlignment(.trailing)
                .frame(width: 80)
                .textFieldStyle(.roundedBorder)
                .accessibilityLabel(title)
            if !unit.isEmpty { Text(unit).foregroundStyle(Theme.muted) }
            Stepper("", value: $value, in: range, step: step).labelsHidden()
        }
    }
}

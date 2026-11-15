import SwiftUI

/// Three colour schemes, each with a swatch strip so the choice can be seen before it is made.
struct AppearancePicker: View {
    @State private var theme = ThemeStore.shared

    var body: some View {
        ForEach(AppScheme.allCases) { scheme in
            let p = scheme.palette
            Button {
                withAnimation(.snappy) { theme.scheme = scheme }
            } label: {
                HStack(spacing: 12) {
                    HStack(spacing: -8) {
                        ForEach([p.paper, p.card, p.accent, p.accent2], id: \.self) { hex in
                            Circle().fill(Color(hex: hex)).frame(width: 28, height: 28)
                                .overlay(Circle().strokeBorder(Color.gray.opacity(0.4), lineWidth: 1))
                        }
                    }
                    .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(scheme.title).font(.headline).foregroundStyle(.primary)
                        Text(scheme.subtitle).font(.footnote).foregroundStyle(.secondary)
                    }
                    Spacer()
                    if theme.scheme == scheme { Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.accent) }
                }
                .frame(minHeight: 48)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(scheme.title). \(scheme.subtitle)")
            .accessibilityAddTraits(theme.scheme == scheme ? [.isButton, .isSelected] : .isButton)
        }
    }
}

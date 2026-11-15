import SwiftUI
import PutterLabKit

private struct BentoSizeKey: LayoutValueKey { static let defaultValue: TileSize = .small }

/// Lays tiles out on a grid of square cells: 4 columns on a phone, 6 when there is room. Each tile asks for a size,
/// and `BentoPlacement` puts it in the first free space.
struct BentoLayout: Layout {
    var gap: CGFloat = 8

    static func columns(for width: CGFloat) -> Int { width >= 700 ? 6 : 4 }

    private func geometry(width: CGFloat, subviews: Subviews) -> (cells: [BentoCell], rows: Int, cell: CGFloat) {
        let w = max(width, 1)
        let cols = Self.columns(for: w)
        let cell = (w - gap * CGFloat(cols - 1)) / CGFloat(cols)
        let r = BentoPlacement.place(subviews.map { $0[BentoSizeKey.self].span(columns: cols) }, columns: cols)
        return (r.cells, r.rowCount, cell)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? 390
        let g = geometry(width: w, subviews: subviews)
        return CGSize(width: w, height: CGFloat(g.rows) * g.cell + CGFloat(max(0, g.rows - 1)) * gap)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let g = geometry(width: bounds.width, subviews: subviews)
        for (i, s) in subviews.enumerated() where i < g.cells.count {
            let c = g.cells[i]
            let w = CGFloat(c.cols) * g.cell + CGFloat(c.cols - 1) * gap
            let h = CGFloat(c.rows) * g.cell + CGFloat(c.rows - 1) * gap
            s.place(at: CGPoint(x: bounds.minX + CGFloat(c.col) * (g.cell + gap), y: bounds.minY + CGFloat(c.row) * (g.cell + gap)),
                    anchor: .topLeading, proposal: ProposedViewSize(width: w, height: h))
        }
    }
}

/// The tiles of the last swing, arranged as the person chose. In edit mode each tile gets a menu for its size,
/// favourite and visibility, and can be dragged by its handle to a new place.
struct BentoBoard: View {
    @Environment(BentoLayoutModel.self) private var model
    let data: BentoData
    let editing: Bool
    @State private var adding = false

    /// Daylight gives each favourite its own pastel, in order.
    private var tints: [String: Int] {
        var out: [String: Int] = [:]
        for (n, it) in model.visible.filter(\.favourite).enumerated() { out[it.id] = n }
        return out
    }

    var body: some View {
        let tints = self.tints
        VStack(spacing: 10) {
            BentoLayout {
                ForEach(model.visible) { item in
                    BentoTileHost(item: item, tint: tints[item.id], data: data, editing: editing)
                        .layoutValue(key: BentoSizeKey.self, value: item.size)
                }
            }
            .animation(.snappy, value: model.items)
            if editing {
                HStack {
                    Button { adding = true } label: { Label("Add tiles", systemImage: "plus.circle.fill") }
                        .buttonStyle(PillButtonStyle())
                    Spacer()
                    Text("Drag the handle to move a tile.").font(.footnote).foregroundStyle(Theme.muted)
                }
            }
        }
        .sheet(isPresented: $adding) { AddTilesSheet() }
    }
}

private struct BentoTileHost: View {
    @Environment(BentoLayoutModel.self) private var model
    let item: BentoItem
    let tint: Int?
    let data: BentoData
    let editing: Bool

    private var statusBorder: Color? {
        switch BentoTileContent.status(item.id, data) { case .ok: Theme.good; case .out: Theme.miss; case .none: nil }
    }
    private var radius: CGFloat { item.size == .small ? Theme.radius * 0.8 : Theme.radius }

    var body: some View {
        BentoTileContent(id: item.id, size: item.size, data: data)
            .padding(10)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .glassCard(radius: radius, tint: tint.flatMap { Theme.tint($0) }, border: statusBorder)
            .overlay { if editing { editChrome } }
            .dropDestination(for: String.self) { ids, _ in
                guard editing, let id = ids.first else { return false }
                withAnimation(.snappy) { model.move(id, before: item.id) }
                return true
            }
            .accessibilityElement(children: .contain)
    }

    private var editChrome: some View {
        ZStack {
            RoundedRectangle(cornerRadius: radius, style: .continuous)
                .strokeBorder(Theme.accent, style: StrokeStyle(lineWidth: 2, dash: [6, 4]))
            Image(systemName: "line.3.horizontal")
                .font(.footnote.weight(.bold)).foregroundStyle(Theme.ink)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
                .draggable(item.id) {
                    Text(BentoCatalogue.title(item.id)).font(.footnote.weight(.semibold)).padding(8)
                        .background(Theme.card, in: Capsule())
                }
                .accessibilityLabel("Move \(BentoCatalogue.title(item.id))")
                .accessibilityHint("Drag to a new place")
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            Menu {
                Picker("Size", selection: Binding(get: { item.size }, set: { model.setSize(item.id, $0) })) {
                    ForEach(BentoCatalogue.sizes(for: item.id)) { Text($0.label).tag($0) }
                }
                Button { model.toggleFavourite(item.id) } label: {
                    Label(item.favourite ? "Remove from favourites" : "Make a favourite", systemImage: item.favourite ? "star.slash" : "star")
                }
                Button(role: .destructive) { model.hide(item.id) } label: { Label("Hide", systemImage: "eye.slash") }
            } label: {
                Image(systemName: item.favourite ? "star.circle.fill" : "ellipsis.circle.fill")
                    .font(.title2).symbolRenderingMode(.palette).foregroundStyle(Theme.onAccent, Theme.accent)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("Options for \(BentoCatalogue.title(item.id))")
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
        }
    }
}

/// Hidden tiles, and a way back to the default layout.
struct AddTilesSheet: View {
    @Environment(BentoLayoutModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("Hidden tiles") {
                    if model.hiddenItems.isEmpty {
                        Text("Every tile is on the grid.").foregroundStyle(Theme.muted)
                    }
                    ForEach(model.hiddenItems) { item in
                        Button {
                            withAnimation(.snappy) { model.show(item.id) }
                        } label: {
                            HStack {
                                Text(BentoCatalogue.title(item.id)).foregroundStyle(Theme.ink)
                                Spacer()
                                Image(systemName: "plus.circle.fill").foregroundStyle(Theme.accent)
                            }
                        }
                        .accessibilityLabel("Add \(BentoCatalogue.title(item.id))")
                    }
                }
                Section {
                    Button("Reset to the default layout", role: .destructive) { withAnimation(.snappy) { model.reset() } }
                }
            }
            .navigationTitle("Add tiles")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}

import Foundation
import Observation

/// How much of the bento grid a tile takes.
public enum TileSize: String, Codable, CaseIterable, Sendable, Identifiable {
    case small, wide, large, hero, feature
    public var id: String { rawValue }
    public var label: String {
        switch self { case .small: "Small"; case .wide: "Wide"; case .large: "Large"; case .hero: "Full width"; case .feature: "Full width, tall" }
    }
    /// Columns and rows taken on a grid with this many columns. A grid has 4 columns on a phone and 6 on a wide iPad.
    public func span(columns: Int) -> (cols: Int, rows: Int) {
        let s: (Int, Int)
        switch self {
        case .small: s = (1, 1)
        case .wide: s = (2, 1)
        case .large: s = (2, 2)
        case .hero: s = (4, 2)
        case .feature: s = (4, 4)
        }
        return (min(s.0, max(1, columns)), s.1)
    }
    var rank: Int { switch self { case .small: 0; case .wide: 1; case .large: 2; case .hero: 3; case .feature: 4 } }
}

/// One cell group on the grid, in column and row units.
public struct BentoCell: Equatable, Sendable {
    public var col: Int, row: Int, cols: Int, rows: Int
}

public enum BentoPlacement {
    /// Packs tiles into the first free space, scanning left to right then top to bottom, like CSS `grid-auto-flow: dense`.
    /// Returns one cell per input span and the number of rows used.
    public static func place(_ spans: [(cols: Int, rows: Int)], columns: Int) -> (cells: [BentoCell], rowCount: Int) {
        let cols = max(1, columns)
        var occupied: [[Bool]] = []
        func ensure(_ rows: Int) { while occupied.count < rows { occupied.append(Array(repeating: false, count: cols)) } }
        func fits(_ r: Int, _ c: Int, _ w: Int, _ h: Int) -> Bool {
            if c + w > cols { return false }
            ensure(r + h)
            for y in r..<(r + h) { for x in c..<(c + w) where occupied[y][x] { return false } }
            return true
        }
        var cells: [BentoCell] = []
        var used = 0
        for s in spans {
            let w = min(max(1, s.cols), cols), h = max(1, s.rows)
            var r = 0
            search: while true {
                for c in 0...(cols - w) where fits(r, c, w, h) {
                    for y in r..<(r + h) { for x in c..<(c + w) { occupied[y][x] = true } }
                    cells.append(BentoCell(col: c, row: r, cols: w, rows: h))
                    used = max(used, r + h)
                    break search
                }
                r += 1
            }
        }
        return (cells, used)
    }
}

/// A tile as the person arranged it.
public struct BentoItem: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    public var size: TileSize
    public var favourite: Bool
    public var hidden: Bool
    public init(id: String, size: TileSize, favourite: Bool = false, hidden: Bool = false) {
        self.id = id; self.size = size; self.favourite = favourite; self.hidden = hidden
    }
}

/// The out-of-the-box arrangement for one tile.
public struct BentoDefault: Sendable {
    public var id: String, size: TileSize, favourite: Bool, hidden: Bool
    public init(_ id: String, _ size: TileSize, favourite: Bool = false, hidden: Bool = false) {
        self.id = id; self.size = size; self.favourite = favourite; self.hidden = hidden
    }
}

/// The person's tile order, sizes, favourites and hidden tiles. Saved as one JSON value.
/// A saved layout is merged with the catalogue each time it loads, so a tile added in an update appears at the end
/// and a tile that no longer exists is dropped.
@MainActor
@Observable
public final class BentoLayoutModel {
    public static let storageKey = "putterlab.ui.bento.v1"
    public private(set) var items: [BentoItem]
    private let catalogue: [BentoDefault]
    private let store: KeyValueStoring

    public init(store: KeyValueStoring, catalogue: [BentoDefault]) {
        self.store = store
        self.catalogue = catalogue
        let saved = store.data(forKey: Self.storageKey).flatMap { try? JSONDecoder().decode([BentoItem].self, from: $0) } ?? []
        self.items = Self.merge(saved: saved, catalogue: catalogue)
    }

    static func merge(saved: [BentoItem], catalogue: [BentoDefault]) -> [BentoItem] {
        let known = Dictionary(uniqueKeysWithValues: catalogue.map { ($0.id, $0) })
        var seen = Set<String>()
        var out: [BentoItem] = []
        for s in saved where known[s.id] != nil && seen.insert(s.id).inserted { out.append(s) }
        for d in catalogue where !seen.contains(d.id) {
            out.append(BentoItem(id: d.id, size: d.size, favourite: d.favourite, hidden: d.hidden))
        }
        return out
    }

    public var visible: [BentoItem] { items.filter { !$0.hidden } }
    public var hiddenItems: [BentoItem] { items.filter { $0.hidden } }
    public func item(_ id: String) -> BentoItem? { items.first { $0.id == id } }

    public func setSize(_ id: String, _ size: TileSize) { update(id) { $0.size = size } }

    /// A favourite is a large tile near the top. Removing the star keeps the size and the place.
    public func toggleFavourite(_ id: String) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        var it = items[i]
        it.favourite.toggle()
        if it.favourite {
            if it.size.rank < TileSize.large.rank { it.size = .large }
            items.remove(at: i)
            let firstOther = items.firstIndex { !$0.favourite || $0.hidden } ?? items.count
            items.insert(it, at: firstOther)
        } else {
            items[i] = it
        }
        save()
    }

    /// Puts `id` just before `target`. A nil target moves it to the end.
    public func move(_ id: String, before target: String?) {
        guard id != target, let from = items.firstIndex(where: { $0.id == id }) else { return }
        let it = items.remove(at: from)
        if let target, let to = items.firstIndex(where: { $0.id == target }) { items.insert(it, at: to) } else { items.append(it) }
        save()
    }

    public func hide(_ id: String) { update(id) { $0.hidden = true } }
    public func show(_ id: String) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        var it = items.remove(at: i)
        it.hidden = false
        items.append(it)
        save()
    }

    public func reset() {
        items = Self.merge(saved: [], catalogue: catalogue)
        store.set(nil, forKey: Self.storageKey)
    }

    private func update(_ id: String, _ change: (inout BentoItem) -> Void) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        change(&items[i])
        save()
    }

    private func save() { store.set(try? JSONEncoder().encode(items), forKey: Self.storageKey) }
}

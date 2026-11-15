import XCTest
@testable import PutterLabKit

final class BentoTests: XCTestCase {
    func testPlacementPacksIntoFirstFreeSpace() {
        // Two 2x2 tiles fill a 4 column row pair, then two small tiles start the next row.
        let r = BentoPlacement.place([(2, 2), (2, 2), (1, 1), (1, 1)], columns: 4)
        XCTAssertEqual(r.cells[0], BentoCell(col: 0, row: 0, cols: 2, rows: 2))
        XCTAssertEqual(r.cells[1], BentoCell(col: 2, row: 0, cols: 2, rows: 2))
        XCTAssertEqual(r.cells[2], BentoCell(col: 0, row: 2, cols: 1, rows: 1))
        XCTAssertEqual(r.cells[3], BentoCell(col: 1, row: 2, cols: 1, rows: 1))
        XCTAssertEqual(r.rowCount, 3)
    }

    func testSmallTilesBackfillBesideATallOne() {
        let r = BentoPlacement.place([(2, 2), (1, 1), (1, 1), (1, 1), (1, 1)], columns: 4)
        XCTAssertEqual(r.cells[1], BentoCell(col: 2, row: 0, cols: 1, rows: 1))
        XCTAssertEqual(r.cells[3], BentoCell(col: 2, row: 1, cols: 1, rows: 1))
        XCTAssertEqual(r.cells[4], BentoCell(col: 3, row: 1, cols: 1, rows: 1))
        XCTAssertEqual(r.rowCount, 2)
    }

    func testSpanNeverExceedsGrid() {
        let r = BentoPlacement.place([(4, 2)], columns: 2)
        XCTAssertEqual(r.cells[0].cols, 2)
        XCTAssertEqual(TileSize.hero.span(columns: 2).cols, 2)
    }

    func testNoOverlapOnSixColumns() {
        let spans = TileSize.allCases.flatMap { s in [s, s] }.map { $0.span(columns: 6) }
        let r = BentoPlacement.place(spans, columns: 6)
        var seen = Set<[Int]>()
        for c in r.cells { for y in c.row..<(c.row + c.rows) { for x in c.col..<(c.col + c.cols) { XCTAssertTrue(seen.insert([x, y]).inserted) } } }
    }

    @MainActor func testMergeKeepsOrderDropsUnknownAddsNew() {
        let cat = [BentoDefault("a", .small), BentoDefault("b", .wide), BentoDefault("c", .large, favourite: true)]
        let store = MemoryStore()
        store.set(try? JSONEncoder().encode([BentoItem(id: "c", size: .small), BentoItem(id: "gone", size: .small), BentoItem(id: "a", size: .hero)]),
                  forKey: BentoLayoutModel.storageKey)
        let m = BentoLayoutModel(store: store, catalogue: cat)
        XCTAssertEqual(m.items.map(\.id), ["c", "a", "b"])
        XCTAssertEqual(m.item("a")?.size, .hero)
    }

    @MainActor func testEditsPersist() {
        let cat = [BentoDefault("a", .small), BentoDefault("b", .small), BentoDefault("c", .small)]
        let store = MemoryStore()
        let m = BentoLayoutModel(store: store, catalogue: cat)
        m.move("c", before: "a")
        m.setSize("b", .wide)
        m.hide("a")
        let again = BentoLayoutModel(store: store, catalogue: cat)
        XCTAssertEqual(again.items.map(\.id), ["c", "a", "b"])
        XCTAssertEqual(again.visible.map(\.id), ["c", "b"])
        XCTAssertEqual(again.item("b")?.size, .wide)
        again.show("a")
        XCTAssertEqual(again.visible.map(\.id), ["c", "b", "a"])
        again.reset()
        XCTAssertEqual(again.items.map(\.id), ["a", "b", "c"])
    }

    @MainActor func testFavouriteBecomesLargeAndMovesUp() {
        let cat = [BentoDefault("a", .small), BentoDefault("b", .small), BentoDefault("c", .small)]
        let m = BentoLayoutModel(store: MemoryStore(), catalogue: cat)
        m.toggleFavourite("c")
        XCTAssertEqual(m.items.first?.id, "c")
        XCTAssertEqual(m.items.first?.size, .large)
        m.toggleFavourite("c")
        XCTAssertFalse(m.item("c")!.favourite)
        XCTAssertEqual(m.item("c")?.size, .large)
    }

    func testConsistencyScore() {
        XCTAssertNil(Consistency.score([1, 2], tolerance: 1))
        XCTAssertEqual(Consistency.score([1, 1, 1, 1], tolerance: 1)!, 100, accuracy: 1e-9)
        XCTAssertEqual(Consistency.score([0, 10, 0, 10], tolerance: 1)!, 0, accuracy: 1e-9)
        let mid = Consistency.score([0, 1, 2], tolerance: 2)!   // sd = 1, tolerance 2
        XCTAssertEqual(mid, 50, accuracy: 1e-9)
    }
}

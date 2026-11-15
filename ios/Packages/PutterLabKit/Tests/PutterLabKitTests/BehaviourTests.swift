import XCTest
@testable import PutterLabKit

final class BehaviourTests: XCTestCase {
    override func setUp() { Tuning.set(changed: [:]) }

    // MARK: Sensor parser

    func testParserRoundTrip() {
        let p = WitMotionParser()
        let acc = V3(0.01, -0.02, 1.0), gyro = V3(5, -3, 120)
        var got: [RawSample] = []
        for _ in 0..<3 { got += p.feed(WitMotion.encode(acc: acc, gyro: gyro)) }
        got += p.flush()
        XCTAssertEqual(got.count, 3)
        XCTAssertEqual(got[0].acc.z, 1.0, accuracy: 0.001)
        XCTAssertEqual(got[0].gyro.z, 120, accuracy: 0.1)
    }

    func testParserHandlesSplitPackets() {
        let p = WitMotionParser()
        let one = [UInt8](WitMotion.encode(acc: V3(0, 0, 1), gyro: V3(0, 0, 0)))
        var got = p.feed(bytes: Array(one[0..<7]))
        got += p.feed(bytes: Array(one[7...]) + one)
        got += p.flush()
        XCTAssertEqual(got.count, 2)
    }

    func testParserSkipsJunk() {
        let p = WitMotionParser()
        let pkt = [UInt8](WitMotion.encode(acc: V3(0, 0, 1), gyro: V3(0, 0, 0)))
        var got = p.feed(bytes: [0x00, 0x13, 0x55] + pkt + pkt)
        got += p.flush()
        XCTAssertEqual(got.count, 2)
    }

    func testSensorNames() {
        XCTAssertTrue(WitMotion.isSensorName("WT901BLE67"))
        XCTAssertTrue(WitMotion.isSensorName("BWT901BLE5.0"))
        XCTAssertFalse(WitMotion.isSensorName("Headphones"))
        XCTAssertFalse(WitMotion.isSensorName(nil))
    }

    // MARK: Settings

    func testSettingsStoreAndValidation() {
        let m = SettingsModel(store: MemoryStore())
        XCTAssertEqual(m.changedCount, 0)
        XCTAssertNil(m.set("distanceM", 3))
        XCTAssertEqual(m.value("distanceM"), 3)
        XCTAssertTrue(m.isChanged("distanceM"))
        XCTAssertNotNil(m.set("distanceM", -1), "below the minimum is refused")
        XCTAssertEqual(m.value("distanceM"), 3)
        m.reset("distanceM")
        XCTAssertFalse(m.isChanged("distanceM"))
    }

    func testSettingsPersist() {
        let store = MemoryStore()
        let a = SettingsModel(store: store)
        a.set("stimpFt", 12)
        let b = SettingsModel(store: store)
        XCTAssertEqual(b.value("stimpFt"), 12)
        b.resetAll()
        XCTAssertEqual(SettingsModel(store: store).changedCount, 0)
    }

    func testSchemaIsConsistent() {
        XCTAssertEqual(SettingsSchema.all.count, 108)
        for d in SettingsSchema.all {
            XCTAssertLessThanOrEqual(d.min, d.def, d.key)
            XCTAssertGreaterThanOrEqual(d.max, d.def, d.key)
        }
        for (low, high) in SettingsSchema.below {
            XCTAssertNotNil(SettingsSchema.byKey[low]); XCTAssertNotNil(SettingsSchema.byKey[high])
        }
    }

    // MARK: Log

    func testLogRingAndExport() {
        let log = AppLog(store: MemoryStore())
        log.info("t", "hello", ["k": 1])
        log.warn("t", "careful")
        XCTAssertEqual(log.entries.count, 2)
        XCTAssertTrue(log.exportText().contains("careful"))
        log.clear()
        XCTAssertTrue(log.entries.isEmpty)
    }

    // MARK: Face wording by hand

    func testFaceWordsFlipForLeftHanders() {
        let right = ImpactStats.faceWords(2, leftHanded: false)
        let left = ImpactStats.faceWords(2, leftHanded: true)
        XCTAssertNotEqual(right, left)
        XCTAssertTrue(right.lowercased().contains("closed") || right.lowercased().contains("open"))
    }

    func testLeftHandedLayoutFlipsVerticalOnly() {
        XCTAssertFalse(Handedness.topLayout(leftHanded: false).flipY)
        XCTAssertTrue(Handedness.topLayout(leftHanded: true).flipY)
    }

    // MARK: Rules

    func testGoodSwingHasNoFaultsAfterLearning() {
        var o = SwingSimOptions(); o.backCm = 21; o.followCm = 20
        let tracker = SwingTracker()
        var m: SwingMetrics?
        for s in SwingSim.simulate(o) { for e in tracker.push(acc: s.acc, gyro: s.gyro, dt: 1.0 / 200) { if case .end(let x) = e { m = x } } }
        let full = try! XCTUnwrap(m)
        let faults = PracticeRules.judgeImpact(full.impact, JudgeOptions(distanceM: 2, metronomeMs: nil, baseline: Baseline(), shape: nil), leftHanded: false)
        XCTAssertFalse(faults.contains { $0.metric == .face || $0.metric == .wobble })
    }
}

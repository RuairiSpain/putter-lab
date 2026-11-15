import XCTest
@testable import PutterLabKit

@MainActor
final class PracticeSessionTests: XCTestCase {
    private func make() -> (PracticeSession, HeadSensor, SilentCues) {
        Tuning.set(changed: [:])
        let head = HeadSensor()
        let cues = SilentCues()
        let s = PracticeSession(head: head, settings: SettingsModel(store: MemoryStore()), store: MemoryStore(), cues: cues)
        return (s, head, cues)
    }

    func testStartNeedsASensor() {
        let (s, _, _) = make()
        XCTAssertFalse(s.canStart)
        s.start()
        XCTAssertFalse(s.running)
    }

    func testSimulatedSwingIsJudged() {
        let (s, head, _) = make()
        head.simStill(1)
        XCTAssertEqual(head.source, .sim)
        s.start()
        XCTAssertTrue(s.running)
        var o = SwingSimOptions(); o.backCm = 21; o.followCm = 20
        s.simSwing(o)
        XCTAssertEqual(s.swings, 1)
        XCTAssertNotNil(s.last)
        s.stop()
        XCTAssertFalse(s.running)
    }

    func testArcCanBeSetAndCleared() {
        let (s, _, _) = make()
        s.setArc(9)
        XCTAssertEqual(s.shape?.arcDeg, 9)
        s.setArc(nil)
        XCTAssertNil(s.shape)
    }

    func testLadderRestart() {
        let (s, head, _) = make()
        head.simStill(1)
        s.setDrill(.ladder)
        s.start()
        s.simRoll(Ladder.rungDistanceM(0))
        XCTAssertEqual(s.ladder.rung, 1)
        s.restartLadder()
        XCTAssertEqual(s.ladder.rung, 0)
    }

    func testIntervalIsClamped() {
        let (s, _, _) = make()
        s.setIntervalMs(50)
        XCTAssertEqual(s.intervalMs, PracticeSession.intervalMin)
        s.setIntervalMs(9999)
        XCTAssertEqual(s.intervalMs, PracticeSession.intervalMax)
    }
}

import XCTest
@testable import PutterLabKit

@MainActor
private final class FakeLink: SensorLink {
    let label = "Head (fake)"
    var onData: (@MainActor (Data) -> Void)?
    var onLost: (@MainActor (String) -> Void)?
    var startError: Error?
    var reconnectResults: [Bool] = []
    private(set) var stops = 0
    private(set) var reconnects = 0

    func start(onData: @escaping @MainActor (Data) -> Void, onLost: @escaping @MainActor (String) -> Void) async throws {
        if let startError { throw startError }
        self.onData = onData; self.onLost = onLost
    }
    func stop() async { stops += 1; onData = nil; onLost = nil }
    func reconnect() async throws {
        reconnects += 1
        let ok = reconnectResults.isEmpty ? false : reconnectResults.removeFirst()
        if !ok { throw NSError(domain: "fake", code: 1) }
    }
    func send(samples: Int) {
        let pkt = WitMotion.encode(acc: V3(0, 0, 1), gyro: V3(0, 0, 0))
        for _ in 0..<samples { onData?(pkt) }
    }
}

@MainActor
final class HeadSensorTests: XCTestCase {
    private func make() -> HeadSensor {
        Tuning.set(changed: [:])
        let h = HeadSensor()
        h.reconnectDelaysMs = [1, 1, 1]
        return h
    }

    func testAttachConnects() async {
        let h = make(), l = FakeLink()
        await h.attach(l)
        XCTAssertEqual(h.source, .ble)
        XCTAssertFalse(h.connecting)
    }

    func testFailedAttachLeavesNothingBehind() async {
        let h = make(), l = FakeLink()
        l.startError = NSError(domain: "fake", code: 2)
        await h.attach(l)
        XCTAssertEqual(h.source, .none)
        XCTAssertFalse(h.connecting)
        XCTAssertEqual(l.stops, 1)
    }

    func testSecondSensorReplacesFirst() async {
        let h = make(), a = FakeLink(), b = FakeLink()
        await h.attach(a)
        await h.attach(b)
        XCTAssertEqual(a.stops, 1, "the old link is released")
        XCTAssertEqual(h.source, .ble)
    }

    func testDropThenReconnect() async throws {
        let h = make(), l = FakeLink()
        l.reconnectResults = [false, true]
        await h.attach(l)
        l.onLost?("test drop")
        XCTAssertTrue(h.reconnecting)
        XCTAssertEqual(h.source, .ble, "the session is kept while winning the sensor back")
        try await Task.sleep(nanoseconds: 200_000_000)
        XCTAssertFalse(h.reconnecting)
        XCTAssertEqual(h.source, .ble)
        XCTAssertEqual(l.reconnects, 2)
    }

    func testDropThatNeverReturnsGivesUp() async throws {
        let h = make(), l = FakeLink()
        await h.attach(l)
        l.onLost?("test drop")
        try await Task.sleep(nanoseconds: 200_000_000)
        XCTAssertEqual(h.source, .none)
        XCTAssertFalse(h.reconnecting)
        XCTAssertEqual(l.reconnects, 3)
        XCTAssertEqual(l.stops, 1)
    }

    func testDisconnectCancelsReconnect() async throws {
        let h = make(), l = FakeLink()
        h.reconnectDelaysMs = [50, 50, 50]
        await h.attach(l)
        l.onLost?("test drop")
        await h.disconnect()
        try await Task.sleep(nanoseconds: 250_000_000)
        XCTAssertEqual(l.reconnects, 0)
        XCTAssertEqual(h.source, .none)
        XCTAssertFalse(h.reconnecting)
    }

    func testSamplesReachListenersAndStopAfterUnsubscribe() async {
        let h = make(), l = FakeLink()
        await h.attach(l)
        var count = 0
        let token = h.subscribe { _, _, _ in count += 1 }
        l.send(samples: 5)
        h.unsubscribe(token)
        l.send(samples: 5)
        XCTAssertGreaterThan(count, 0)
        XCTAssertLessThanOrEqual(count, 5)
    }

    func testPublishedAngleIsThinned() {
        let h = make()
        h.simStill(2)
        XCTAssertTrue(h.ready)
        // 200 Hz for one second changes the observable angle at most about 30 times. Here it must be steady.
        var changes = 0
        withObservationTracking({ _ = h.yawDeg }, onChange: { changes += 1 })
        h.simStill(1)
        XCTAssertLessThanOrEqual(changes, 1)
    }
}

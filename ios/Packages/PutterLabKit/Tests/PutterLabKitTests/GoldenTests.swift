import XCTest
@testable import PutterLabKit

/// Compares the Swift port with numbers produced by the web code (Golden/golden.json).
final class GoldenTests: XCTestCase {
    private var golden: [String: Any] = [:]

    override func setUpWithError() throws {
        Tuning.set(changed: [:])
        let url = try XCTUnwrap(Bundle.module.url(forResource: "golden", withExtension: "json", subdirectory: "Golden"))
        golden = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    }

    private func num(_ d: [String: Any], _ k: String) -> Double { (d[k] as? NSNumber)?.doubleValue ?? .nan }

    private func options(_ o: [String: Any]) -> SwingSimOptions {
        var s = SwingSimOptions()
        if let v = o["backCm"] as? Double { s.backCm = v }
        if let v = o["backS"] as? Double { s.backS = v }
        if let v = o["fwdS"] as? Double { s.fwdS = v }
        if let v = o["followCm"] as? Double { s.followCm = v }
        if let v = o["twistDeg"] as? Double { s.twistDeg = v }
        if let v = o["arcDeg"] as? Double { s.arcDeg = v }
        if let v = o["bounceCm"] as? Double { s.bounceCm = v }
        if let v = o["pathDeg"] as? Double { s.pathDeg = v }
        return s
    }

    func testSwingsMatchTheWebTracker() throws {
        let swings = try XCTUnwrap(golden["swings"] as? [String: [String: Any]])
        XCTAssertFalse(swings.isEmpty)
        for (name, c) in swings {
            let samples = SwingSim.simulate(options(c["opts"] as? [String: Any] ?? [:]))
            XCTAssertEqual(samples.count, (c["n"] as? NSNumber)?.intValue, name)
            let s300 = try XCTUnwrap(c["s300"] as? [String: Any])
            let acc = try XCTUnwrap(s300["acc"] as? [Double])
            XCTAssertEqual(samples[300].acc.x, acc[0], accuracy: 1e-6, "\(name) acc.x")
            XCTAssertEqual(samples[300].acc.z, acc[2], accuracy: 1e-6, "\(name) acc.z")

            let tracker = SwingTracker()
            var ends: [SwingMetrics] = []
            for s in samples { for e in tracker.push(acc: s.acc, gyro: s.gyro, dt: 1.0 / 200) { if case .end(let m) = e { ends.append(m) } } }
            XCTAssertEqual(ends.count, (c["ends"] as? NSNumber)?.intValue, "\(name) end events")
            guard let m = c["m"] as? [String: Any], let got = ends.first else { continue }
            let keys: [(String, Double)] = [
                ("backCm", got.backCm), ("backS", got.backS), ("fwdS", got.fwdS), ("tempo", got.tempo),
                ("backPeakMs", got.backPeakMs), ("impactMs", got.impactMs), ("twistDeg", got.twistDeg),
                ("topTwistDeg", got.topTwistDeg), ("pathDeg", got.pathDeg), ("zImpactCm", got.zImpactCm),
                ("attackDeg", got.attackDeg), ("followCm", got.followCm), ("vertCm", got.vertCm),
                ("strokeS", got.strokeS), ("followPeakCm", got.followPeakCm),
            ]
            for (k, v) in keys { XCTAssertEqual(v, num(m, k), accuracy: 1e-3, "\(name).\(k)") }
            XCTAssertEqual(got.trace.count, (m["traceLen"] as? NSNumber)?.intValue, "\(name) trace length")
        }
    }

    func testLadderMatchesTheWeb() throws {
        let steps = try XCTUnwrap(golden["ladder"] as? [[String: Any]])
        var st = LadderState()
        for s in steps {
            let r = Ladder.step(st, rollM: num(s, "roll"))
            st = r.state
            XCTAssertEqual(st.rung, (s["rung"] as? NSNumber)?.intValue)
            XCTAssertEqual(st.misses, (s["misses"] as? NSNumber)?.intValue)
            XCTAssertEqual(st.done, s["done"] as? Bool)
            XCTAssertEqual(r.attempt.ok, s["ok"] as? Bool)
            XCTAssertEqual(r.attempt.errM, num(s, "errM"), accuracy: 1e-9)
            let web = s["event"] as? String
            let swift = r.event == .dropLong ? "drop-long" : r.event == .dropShort ? "drop-short" : r.event.rawValue
            XCTAssertEqual(swift, web)
        }
    }

    func testPuttPlansMatchTheWeb() throws {
        let plans = try XCTUnwrap(golden["plans"] as? [[String: Any]])
        for p in plans {
            let i = try XCTUnwrap(p["in"] as? [String: Any])
            var profile: [SlopePoint]?
            if let pr = i["profile"] as? [[String: Any]] {
                profile = pr.map { SlopePoint(xM: num($0, "xM"), alongPct: num($0, "alongPct"), crossPct: num($0, "crossPct")) }
            }
            let got = PuttPlanner.plan(PlanIn(distanceM: num(i, "distanceM"), stimpFt: num(i, "stimpFt"),
                                              alongPct: num(i, "alongPct"), crossPct: num(i, "crossPct"), profile: profile))
            let o = try XCTUnwrap(p["out"] as? [String: Any])
            XCTAssertEqual(got.feasible, o["feasible"] as? Bool)
            XCTAssertEqual(got.aimRightDeg, num(o, "aimRightDeg"), accuracy: 0.02)
            XCTAssertEqual(got.offsetCm, num(o, "offsetCm"), accuracy: 0.5)
            XCTAssertEqual(got.ballSpeedMs, num(o, "ballSpeedMs"), accuracy: 0.01)
            XCTAssertEqual(got.playsLikeM, num(o, "playsLikeM"), accuracy: 0.05)
            XCTAssertEqual(PuttPlanner.words(got), p["words"] as? [String])
        }
    }

    func testRollConversionMatchesTheWeb() throws {
        for r in try XCTUnwrap(golden["roll"] as? [[String: Any]]) {
            XCTAssertEqual(PuttPlanner.rollDistanceM(headSpeedMs: num(r, "v")), num(r, "roll"), accuracy: 1e-6)
            XCTAssertEqual(PuttPlanner.headSpeedForRollM(num(r, "v")), num(r, "back"), accuracy: 1e-6)
        }
    }

    func testSlopeMatchesTheWeb() throws {
        for c in try XCTUnwrap(golden["slope"] as? [[String: Any]]) {
            let a = try XCTUnwrap(c["a"] as? [Double]), b = try XCTUnwrap(c["b"] as? [Double])
            let r1 = Slope.tiltOf(a[0], a[1], a[2]), r2 = Slope.tiltOf(b[0], b[1], b[2])
            if c["err"] != nil { XCTAssertThrowsError(try Slope.solve(r1, r2, turnDeg: num(c, "turn"))); continue }
            let s = try Slope.solve(r1, r2, turnDeg: num(c, "turn"))
            let w = try XCTUnwrap(c["s"] as? [String: Any])
            XCTAssertEqual(s.alongPct, num(w, "alongPct"), accuracy: 1e-6)
            XCTAssertEqual(s.crossPct, num(w, "crossPct"), accuracy: 1e-6)
            XCTAssertEqual(s.offsetDeg, num(w, "offsetDeg"), accuracy: 1e-6)
            XCTAssertEqual(Slope.words(alongPct: s.alongPct, crossPct: s.crossPct), c["words"] as? [String])
        }
    }

    func testArcMatchesTheWeb() throws {
        let a = try XCTUnwrap(golden["arc"] as? [String: Any])
        let fit = try XCTUnwrap(a["fit"] as? [String: Any])
        let got = try XCTUnwrap(Arc.fit([6, 7, 5, 6.5, 8, 6]))
        XCTAssertEqual(got.arcDeg, num(fit, "arcDeg"), accuracy: 1e-9)
        XCTAssertEqual(got.spreadDeg ?? .nan, num(fit, "spreadDeg"), accuracy: 1e-9)
        XCTAssertNil(Arc.fit([1, 2]))
        for n in try XCTUnwrap(a["near"] as? [[String: Any]]) {
            XCTAssertEqual(Arc.nearestTemplate(num(n, "d")), num(n, "n"), accuracy: 1e-9)
        }
    }
}

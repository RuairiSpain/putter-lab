import Foundation

public enum TileStatus: String, Sendable { case ok, out, none }

/// A small picture described by numbers. The screen draws it.
public enum Glyph: Equatable, Sendable {
    case angle(deg: Double)
    case arc(deg: Double, yours: Double?)
    case bars(back: Double, fwd: Double)
    case height(impactCm: Double, peakCm: Double)
    case rate(dps: Double)
    case roll(rollM: Double, aimM: Double)
    case smooth(ok: Bool)
    case slope(deg: Double)
}

/// The scorecard tiles. Each tile is data: a title, one value, a traffic light and a small picture.
public struct LabTile: Equatable, Identifiable, Sendable {
    public var id: String
    public var title: String
    public var value: String
    public var sub: String?
    public var status: TileStatus
    public var glyph: Glyph
}

public struct LabContext {
    public var faults: [Fault]
    public var distanceM: Double
    public var rollM: Double
    public var shape: SwingShape?
    public var wobbleTolDeg: Double
    public var leftHanded: Bool
    public init(faults: [Fault], distanceM: Double, rollM: Double, shape: SwingShape?, wobbleTolDeg: Double, leftHanded: Bool = false) {
        self.faults = faults; self.distanceM = distanceM; self.rollM = rollM; self.shape = shape
        self.wobbleTolDeg = wobbleTolDeg; self.leftHanded = leftHanded
    }
}

public struct FaceStages: Equatable, Sendable {
    public var startDeg: Double, impactDeg: Double, endDeg: Double, totalDeg: Double
}

public enum Lab {
    private static func has(_ faults: [Fault], _ m: FaultMetric...) -> Bool { faults.contains { m.contains($0.metric) } }

    /// Face angle at the start of the forward swing, at impact, at the end of the follow-through, and the turn from first to last.
    public static func faceStages(_ trace: [TracePoint]) -> FaceStages? {
        guard let fwd = trace.firstIndex(where: { $0.ph == 1 }), let imp = trace.firstIndex(where: { $0.ph == 2 }), let last = trace.last else { return nil }
        let s = trace[fwd].yawDeg, i = trace[imp].yawDeg, e = last.yawDeg
        return FaceStages(startDeg: s, impactDeg: i, endDeg: e, totalDeg: abs(e - s))
    }

    /// The tiles for one swing, in screen order. A tile that needs the whole swing shows a dash until the swing has ended.
    /// Pass `full` when the swing has ended, otherwise only the impact metrics.
    public static func tiles(impact m: ImpactMetrics, full: SwingMetrics?, _ c: LabContext) -> [LabTile] {
        let trace: [TracePoint]? = (full?.trace.count ?? 0) > 8 ? full?.trace : nil
        let arc = abs(m.topTwistDeg)
        let faceToPath = m.twistDeg - m.pathDeg
        let lh = c.leftHanded
        var tiles: [LabTile] = [
            LabTile(id: "roll", title: "Roll on flat", value: "\(f1(c.rollM)) m", sub: "aim \(f1(c.distanceM)) m",
                    status: has(c.faults, .long, .short) ? .out : .ok, glyph: .roll(rollM: c.rollM, aimM: c.distanceM)),
            LabTile(id: "tempo", title: "Tempo", value: "\(f1(m.tempo)) : 1", sub: "\(f2(m.backS)) s back",
                    status: has(c.faults, .tempo, .time) ? .out : .ok, glyph: .bars(back: m.backS, fwd: m.fwdS)),
            LabTile(id: "face", title: "Face to target", value: ImpactStats.faceWords(m.twistDeg, leftHanded: lh),
                    sub: "\(f1(abs(ImpactStats.offlineAtHoleCm(faceDeg: m.twistDeg, distanceM: c.distanceM)))) cm off at the hole",
                    status: has(c.faults, .face) ? .out : .ok, glyph: .angle(deg: m.twistDeg)),
            LabTile(id: "path", title: "Path", value: ImpactStats.sideWords(m.pathDeg), sub: "estimate", status: .none, glyph: .angle(deg: m.pathDeg)),
            LabTile(id: "ftp", title: "Face to path", value: ImpactStats.faceWords(faceToPath, leftHanded: lh), sub: nil, status: .none, glyph: .angle(deg: faceToPath)),
            LabTile(id: "arc", title: "Arc", value: "\(f1(arc))°",
                    sub: c.shape.map { "yours \(f1($0.arcDeg))°" } ?? "template \(fixed(Arc.nearestTemplate(arc), 0))°",
                    status: c.shape != nil ? (has(c.faults, .arc) ? .out : .ok) : .none, glyph: .arc(deg: arc, yours: c.shape?.arcDeg)),
            LabTile(id: "attack", title: "Attack angle", value: ImpactStats.upDownWords(m.attackDeg, unit: "°"), sub: nil, status: .none, glyph: .slope(deg: m.attackDeg)),
            LabTile(id: "height", title: "Head height", value: ImpactStats.upDownWords(m.zImpactCm, unit: " cm"), sub: "at impact", status: .none,
                    glyph: .height(impactCm: m.zImpactCm, peakCm: full?.followPeakCm ?? m.zImpactCm)),
        ]
        if let f = full {
            tiles.append(LabTile(id: "peak", title: "Follow-through height", value: ImpactStats.upDownWords(f.followPeakCm, unit: " cm"), sub: "peak", status: .none,
                                 glyph: .height(impactCm: m.zImpactCm, peakCm: f.followPeakCm)))
        }
        if let trace {
            let rate = ImpactStats.closureRateDps(trace, impactS: m.backS + m.fwdS)
            let face = StrokePath.analyseFace(trace, tolDeg: c.wobbleTolDeg)
            let rw = ImpactStats.rotationWords(rate, leftHanded: lh)
            tiles.append(LabTile(id: "closure", title: "Face rotation", value: "\(Int(jsRound(abs(rate))))°/s \(rw)".trimmingCharacters(in: .whitespaces),
                                 sub: "into impact", status: .none, glyph: .rate(dps: rate)))
            if let st = faceStages(trace) {
                let tw = ImpactStats.rotationWords(st.endDeg - st.startDeg, leftHanded: lh)
                tiles.append(LabTile(id: "total", title: "Total rotation", value: "\(f1(st.totalDeg))° \(tw)".trimmingCharacters(in: .whitespaces),
                                     sub: "forward swing to end", status: .none, glyph: .rate(dps: st.endDeg - st.startDeg)))
            }
            tiles.append(LabTile(id: "smooth", title: "Face turn", value: face.ok ? "Smooth" : "Uneven",
                                 sub: face.ok ? nil : "\(f1(face.maxDeg))° off, \(face.phase == "back" ? "backswing" : "forward swing")",
                                 status: face.ok ? .ok : .out, glyph: .smooth(ok: face.ok)))
        } else {
            tiles.append(LabTile(id: "closure", title: "Face rotation", value: "–", sub: "after the swing", status: .none, glyph: .rate(dps: 0)))
        }
        return tiles
    }
}

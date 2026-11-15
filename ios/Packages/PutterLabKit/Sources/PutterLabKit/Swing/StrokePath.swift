import Foundation

/// One point of a swing sampled at about 50 Hz.
public struct TracePoint: Codable, Equatable, Sendable {
    /// Seconds from the start of the swing.
    public var t: Double
    /// Distance along the path from address, cm. Negative is back.
    public var xCm: Double
    /// Head height against address, cm.
    public var zCm: Double
    /// Face angle against address, degrees. Positive is left.
    public var yawDeg: Double
    /// 0 backswing, 1 forward swing, 2 follow-through.
    public var ph: Int
    public init(t: Double, xCm: Double, zCm: Double, yawDeg: Double, ph: Int) {
        self.t = t; self.xCm = xCm; self.zCm = zCm; self.yawDeg = yawDeg; self.ph = ph
    }
}

public struct PathPoint: Equatable, Sendable {
    public var t: Double, px: Double, py: Double, yawDeg: Double, ph: Int
}

public struct FaceCheck: Sendable {
    public var maxDeg: Double
    public var atS: Double
    public var phase: String?   // "back" or "forward"
    public var flagged: [Bool]
    public var residuals: [Double]
    public var ok: Bool
}

public enum StrokePath {
    public static let minPhasePoints = 8

    /// Head position in cm. px runs along the target line, positive towards the hole. py is positive to the left.
    public static func buildPath(_ trace: [TracePoint]) -> [PathPoint] {
        var out: [PathPoint] = []
        var px = 0.0, py = 0.0
        var prev: TracePoint?
        for p in trace {
            if !p.t.isFinite || !p.xCm.isFinite || !p.yawDeg.isFinite { continue }
            if let pr = prev {
                let dx = p.xCm - pr.xCm
                let h = rad((p.yawDeg + pr.yawDeg) / 2)
                px += dx * cos(h)
                py += dx * sin(h)
            }
            out.append(PathPoint(t: p.t, px: px, py: py, yawDeg: p.yawDeg, ph: p.ph))
            prev = p
        }
        return out
    }

    /// Least squares cubic through (u, y). Nil when the points are too few or degenerate.
    static func cubicFit(_ u: [Double], _ y: [Double]) -> [Double]? {
        let n = 4
        var A = [[Double]](repeating: [Double](repeating: 0, count: n + 1), count: n)
        for k in 0..<u.count {
            let pw = [1, u[k], u[k] * u[k], u[k] * u[k] * u[k]]
            for i in 0..<n {
                for j in 0..<n { A[i][j] += pw[i] * pw[j] }
                A[i][n] += pw[i] * y[k]
            }
        }
        for c in 0..<n {
            var piv = c
            for r in (c + 1)..<n where abs(A[r][c]) > abs(A[piv][c]) { piv = r }
            if abs(A[piv][c]) < 1e-12 { return nil }
            A.swapAt(c, piv)
            for r in (c + 1)..<n {
                let f = A[r][c] / A[c][c]
                for j in c...n { A[r][j] -= f * A[c][j] }
            }
        }
        var x = [Double](repeating: 0, count: n)
        for i in stride(from: n - 1, through: 0, by: -1) {
            var s = A[i][n]
            for j in (i + 1)..<n { s -= A[i][j] * x[j] }
            x[i] = s / A[i][i]
        }
        return x
    }

    /// Finds uneven face turning: a kink, a flick or a stall, as the leftover from a cubic fit in each phase.
    public static func analyseFace(_ trace: [TracePoint], tolDeg: Double) -> FaceCheck {
        var flagged = [Bool](repeating: false, count: trace.count)
        var residuals = [Double](repeating: 0, count: trace.count)
        var maxDeg = 0.0, atS = 0.0
        var phase: String?
        for ph in 0...1 {
            var idx: [Int] = []
            for (i, p) in trace.enumerated() where p.ph == ph && p.yawDeg.isFinite && p.t.isFinite { idx.append(i) }
            if idx.count < minPhasePoints { continue }
            let t0 = trace[idx[0]].t
            let span = trace[idx[idx.count - 1]].t - t0
            if !(span > 0) { continue }
            let u = idx.map { (trace[$0].t - t0) / span }
            guard let c = cubicFit(u, idx.map { trace[$0].yawDeg }) else { continue }
            for (k, i) in idx.enumerated() {
                let fit = c[0] + c[1] * u[k] + c[2] * u[k] * u[k] + c[3] * u[k] * u[k] * u[k]
                let r = abs(trace[i].yawDeg - fit)
                residuals[i] = r
                if r > tolDeg { flagged[i] = true }
                if r > maxDeg { maxDeg = r; atS = trace[i].t; phase = ph == 0 ? "back" : "forward" }
            }
        }
        return FaceCheck(maxDeg: maxDeg, atS: atS, phase: phase, flagged: flagged, residuals: residuals, ok: !flagged.contains(true))
    }
}

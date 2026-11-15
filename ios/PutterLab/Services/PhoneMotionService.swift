import CoreMotion
import PutterLabKit

/// The phone's own motion sensors for the Align flow.
/// The align logic follows the W3C convention (a phone lying face up reads +g on z). CoreMotion reports gravity and
/// user acceleration in g with the opposite sign, so both are negated and scaled to m/s².
@MainActor
final class PhoneMotionService: PhoneMotionSource {
    private let manager = CMMotionManager()

    var available: Bool { manager.isDeviceMotionAvailable }

    func start(_ handler: @escaping @MainActor (MotionSample) -> Void) throws {
        guard manager.isDeviceMotionAvailable else { throw MotionError.unavailable }
        stop()
        manager.deviceMotionUpdateInterval = 1.0 / 60.0
        let t0 = ProcessInfo.processInfo.systemUptime
        // Delivered on the main queue. The work per sample is a few multiplications at 60 Hz, and the main queue
        // keeps the samples in order, which the tap and turn detectors depend on.
        manager.startDeviceMotionUpdates(using: .xArbitraryZVertical, to: .main) { motion, error in
            guard let m = motion else { return }
            let g = m.gravity, u = m.userAcceleration
            let acc = V3(-(g.x + u.x) * gravity, -(g.y + u.y) * gravity, -(g.z + u.z) * gravity)
            let r = m.rotationRate
            let gyro = V3(deg(r.x), deg(r.y), deg(r.z))
            let s = MotionSample(t: m.timestamp - t0, acc: acc, gyro: gyro)
            MainActor.assumeIsolated { handler(s) }
        }
    }

    func stop() { manager.stopDeviceMotionUpdates() }

    enum MotionError: LocalizedError {
        case unavailable
        var errorDescription: String? { "This device has no motion sensor." }
    }
}

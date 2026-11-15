import AVFoundation
import UIKit
import PutterLabKit

/// Sound, speech, haptics and screen wake for the practice session. All best effort: a failing audio device must
/// never lose a swing.
///
/// Sounds are rendered once and cached. They play on a small fixed pool of player nodes that are attached when the
/// engine is built, so a metronome tick does no allocation and no graph change. The audio engine does its own
/// rendering on the audio thread. Everything here runs on the main actor.
@MainActor
final class CueService: CueOutput {
    private static let sampleRate = 44_100.0
    private static let poolSize = 6

    private var engine = AVAudioEngine()
    private var mixer = AVAudioMixerNode()
    private var players: [AVAudioPlayerNode] = []
    private var busyUntil: [Double] = []
    private var cache: [String: AVAudioPCMBuffer] = [:]
    private let format: AVAudioFormat
    private let synth = AVSpeechSynthesizer()
    private var volume = 0.8
    private var started = false
    private let impact = UIImpactFeedbackGenerator(style: .medium)
    private let notify = UINotificationFeedbackGenerator()
    private var observers: [NSObjectProtocol] = []

    init() {
        format = AVAudioFormat(standardFormatWithSampleRate: Self.sampleRate, channels: 1)!
        buildGraph()
        watchAudioEvents()
    }

    // MARK: Engine

    private func buildGraph() {
        engine = AVAudioEngine()
        mixer = AVAudioMixerNode()
        engine.attach(mixer)
        engine.connect(mixer, to: engine.mainMixerNode, format: format)
        mixer.outputVolume = Float(volume)
        players = (0..<Self.poolSize).map { _ in
            let p = AVAudioPlayerNode()
            engine.attach(p)
            engine.connect(p, to: mixer, format: format)
            return p
        }
        busyUntil = Array(repeating: 0, count: Self.poolSize)
    }

    private func startEngine() {
        guard !engine.isRunning else { return }
        engine.prepare()
        do { try engine.start() } catch { plog.warn("audio", "engine start failed", ["err": "\(error)"]) }
    }

    /// Phone calls, route changes and a reset of the media services all stop the engine. Bring it back.
    private func watchAudioEvents() {
        let nc = NotificationCenter.default
        let session = AVAudioSession.sharedInstance()
        func add(_ name: Notification.Name, object: Any?, _ handler: @escaping @MainActor (Notification) -> Void) {
            observers.append(nc.addObserver(forName: name, object: object, queue: .main) { n in
                MainActor.assumeIsolated { handler(n) }
            })
        }
        add(AVAudioSession.interruptionNotification, object: session) { [weak self] n in
            guard let self, let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
            if type == .began {
                self.players.forEach { $0.stop() }
            } else {
                self.unlock()
            }
        }
        add(.AVAudioEngineConfigurationChange, object: nil) { [weak self] _ in
            guard let self, self.started else { return }
            plog.info("audio", "configuration changed")
            self.players.forEach { $0.stop() }
            self.startEngine()
        }
        add(AVAudioSession.mediaServicesWereResetNotification, object: nil) { [weak self] _ in
            guard let self, self.started else { return }
            plog.warn("audio", "media services reset")
            self.buildGraph()
            self.unlock()
        }
    }

    // MARK: Audio session and clock

    func unlock() {
        do {
            let s = AVAudioSession.sharedInstance()
            try s.setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try s.setActive(true)
            startEngine()
            started = engine.isRunning
            impact.prepare(); notify.prepare()
        } catch {
            plog.warn("audio", "start failed", ["err": "\(error)"])
        }
    }

    /// The clock the metronome schedules against, in seconds. Nil until audio has been unlocked.
    var now: Double? { started ? ProcessInfo.processInfo.systemUptime : nil }

    func setVolume(_ v: Double) { volume = min(1, max(0, v)); mixer.outputVolume = Float(volume) }

    // MARK: Synthesised sounds

    private struct Pulse { var f0: Double; var f1: Double?; var at: Double; var len: Double; var wave: Wave; var gain: Double }
    private enum Wave { case sine, square, triangle }

    private func sample(_ w: Wave, _ phase: Double) -> Double {
        switch w {
        case .sine: return sin(phase)
        case .square: return sin(phase) >= 0 ? 1 : -1
        case .triangle: return 2 / .pi * asin(sin(phase))
        }
    }

    /// Renders pulses into one buffer.
    private func render(_ list: [Pulse]) -> AVAudioPCMBuffer? {
        let rate = Self.sampleRate
        let total = (list.map { $0.at + $0.len }.max() ?? 0) + 0.03
        let n = AVAudioFrameCount(total * rate)
        guard n > 0, let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: n), let ch = buf.floatChannelData?[0] else { return nil }
        buf.frameLength = n
        for i in 0..<Int(n) { ch[i] = 0 }
        for p in list {
            let start = Int(p.at * rate)
            let len = Int(p.len * rate)
            var phase = 0.0
            // Exponential decay from the gain to 0.001, as in the web version. The ratio is constant, so the
            // envelope is built by repeated multiplication instead of a pow call for every sample.
            let step = pow(0.001 / p.gain, 1 / Double(max(1, len)))
            var env = p.gain
            for k in 0..<len where start + k < Int(n) {
                let u = Double(k) / Double(max(1, len))
                let f = p.f1.map { p.f0 + ($0 - p.f0) * u } ?? p.f0
                phase += 2 * .pi * f / rate
                ch[start + k] += Float(sample(p.wave, phase) * env)
                env *= step
            }
        }
        return buf
    }

    /// Plays a cached sound, rendering it the first time. `delayS` shifts the start on the audio clock.
    private func play(_ key: String, delayS: Double = 0, _ pulses: () -> [Pulse]) {
        guard started else { return }
        startEngine()
        guard engine.isRunning else { return }
        let buf: AVAudioPCMBuffer
        if let hit = cache[key] { buf = hit }
        else if let made = render(pulses()) { cache[key] = made; buf = made }
        else { return }
        let t = ProcessInfo.processInfo.systemUptime
        // An idle player if there is one, otherwise the one that frees up first.
        let i = busyUntil.firstIndex { $0 <= t } ?? (busyUntil.indices.min { busyUntil[$0] < busyUntil[$1] } ?? 0)
        let p = players[i]
        p.stop()
        p.scheduleBuffer(buf, at: nil, options: [])
        busyUntil[i] = t + delayS + Double(buf.frameLength) / Self.sampleRate
        if delayS > 0 {
            p.play(at: AVAudioTime(hostTime: mach_absolute_time() + AVAudioTime.hostTime(forSeconds: delayS)))
        } else {
            p.play()
        }
    }

    func scheduleTick(_ sound: TickSound, at: Double) {
        let delay = max(0, at - (now ?? at))
        play("tick-\(sound.rawValue)", delayS: delay) {
            switch sound {
            case .tick: [Pulse(f0: 1800, f1: nil, at: 0, len: 0.03, wave: .square, gain: 0.12)]
            case .wood: [Pulse(f0: 900, f1: 600, at: 0, len: 0.07, wave: .triangle, gain: 0.3)]
            case .soft: [Pulse(f0: 440, f1: nil, at: 0, len: 0.12, wave: .sine, gain: 0.25)]
            }
        }
    }

    /// Each alert has its own shape so they can be told apart without looking.
    func playAlert(_ kind: AlertSound, delayS: Double) {
        play("alert-\(kind.rawValue)", delayS: delayS) {
            switch kind {
            case .speed: [Pulse(f0: 200, f1: nil, at: 0, len: 0.16, wave: .square, gain: 0.3), Pulse(f0: 200, f1: nil, at: 0.22, len: 0.16, wave: .square, gain: 0.3)]
            case .tempo: [0, 0.11, 0.22].map { Pulse(f0: 620, f1: nil, at: $0, len: 0.07, wave: .triangle, gain: 0.35) }
            case .long: [Pulse(f0: 110, f1: 80, at: 0, len: 0.45, wave: .triangle, gain: 0.6)]
            case .short: [Pulse(f0: 1500, f1: nil, at: 0, len: 0.2, wave: .sine, gain: 0.3)]
            case .face: [Pulse(f0: 600, f1: 1400, at: 0, len: 0.3, wave: .sine, gain: 0.35)]
            case .path: [Pulse(f0: 520, f1: 260, at: 0, len: 0.3, wave: .sine, gain: 0.35)]
            }
        }
    }

    func playClimb(finished: Bool) {
        play("climb-\(finished)") {
            let notes: [Double] = finished ? [523, 659, 784] : [660, 880]
            return notes.enumerated().map { Pulse(f0: $1, f1: nil, at: Double($0) * 0.12, len: 0.14, wave: .sine, gain: 0.3) }
        }
    }

    func beep(_ times: Int) {
        let n = max(1, times)
        play("beep-\(n)") { (0..<n).map { Pulse(f0: 880, f1: nil, at: Double($0) * 0.25, len: 0.12, wave: .sine, gain: 0.2) } }
    }

    // MARK: Haptics, speech, wake

    func buzz(ms: Int) {
        if ms >= 150 { notify.notificationOccurred(.warning); notify.prepare() }
        else { impact.impactOccurred(); impact.prepare() }
    }

    func say(_ text: String) {
        synth.stopSpeaking(at: .immediate)
        let u = AVSpeechUtterance(string: text)
        u.voice = AVSpeechSynthesisVoice(language: "en-GB")
        u.volume = Float(volume)
        synth.speak(u)
    }

    func holdScreenOn(_ on: Bool) { UIApplication.shared.isIdleTimerDisabled = on }
}

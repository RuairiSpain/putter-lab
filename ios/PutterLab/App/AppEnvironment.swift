import SwiftUI
import Observation
import PutterLabKit

/// The long-lived objects, created once and shared through the SwiftUI environment.
@MainActor
@Observable
final class AppEnvironment {
    let store: KeyValueStoring
    let settings: SettingsModel
    let head: HeadSensor
    let cues: CueService
    let practice: PracticeSession
    let align: AlignSession
    let bluetooth: BluetoothSensorService
    let motion: PhoneMotionService

    init() {
        let store = UserDefaultsStore()
        self.store = store
        let settings = SettingsModel(store: store)
        let head = HeadSensor()
        let cues = CueService()
        let motion = PhoneMotionService()
        self.settings = settings
        self.head = head
        self.cues = cues
        self.motion = motion
        self.bluetooth = BluetoothSensorService()
        self.practice = PracticeSession(head: head, settings: settings, store: store, cues: cues)
        self.align = AlignSession(head: head, motion: motion, cues: cues, store: store)
        plog.info("app", "launched")
    }

    /// Connect to a sensor the person picked from the scan list.
    func connect(_ device: DiscoveredSensor) async {
        guard let link = bluetooth.link(for: device) else { return }
        await head.attach(link)
    }
}

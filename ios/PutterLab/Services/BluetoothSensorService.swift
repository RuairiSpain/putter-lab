import CoreBluetooth
import Observation
import PutterLabKit

struct DiscoveredSensor: Identifiable, Equatable {
    let id: UUID
    let name: String
    var rssi: Int
}

enum BluetoothError: LocalizedError {
    case off, unauthorised, unsupported, failed(String), noService, timedOut(String)
    var errorDescription: String? {
        switch self {
        case .off: "Bluetooth is off. Turn it on in Settings or Control Centre."
        case .unauthorised: "Bluetooth access is refused. Allow it for Putter Lab in the Settings app."
        case .unsupported: "This device does not support Bluetooth Low Energy."
        case .failed(let m): m
        case .noService: "This sensor has no data service. Check it is a WitMotion BLE 5.0 unit."
        case .timedOut(let m): m
        }
    }
}

/// A weak reference, so the service can route disconnect events to a link without keeping it alive.
private struct WeakLink { weak var link: BLELink? }

/// Scans for WitMotion sensors (names starting WT or BWT) and connects to one.
///
/// Concurrency: the central manager runs on the main queue, so every delegate callback arrives on the main thread
/// and the nonisolated delegate methods assume main-actor isolation. At 200 Hz the sensor sends about 10 to 20
/// notifications a second, which is light work for the main thread. Every wait has a timeout and every timeout task
/// is cancelled when its wait ends, so no task outlives the operation it guards.
@MainActor
@Observable
final class BluetoothSensorService: NSObject {
    private(set) var state: CBManagerState = .unknown
    private(set) var scanning = false
    private(set) var devices: [DiscoveredSensor] = []

    @ObservationIgnored private var central: CBCentralManager?
    @ObservationIgnored private var peripherals: [UUID: CBPeripheral] = [:]
    @ObservationIgnored private var links: [UUID: WeakLink] = [:]
    @ObservationIgnored private var wantScan = false
    @ObservationIgnored private var scanTask: Task<Void, Never>?
    @ObservationIgnored private var attempt: Attempt?

    /// One connection attempt. The id ties the timeout to this attempt only, so a late timer cannot cancel a newer one.
    private struct Attempt {
        let id = UUID()
        let peripheral: UUID
        let continuation: CheckedContinuation<Void, Error>
        var timeout: Task<Void, Never>?
    }

    static let scanLimitS = 30.0
    static let connectTimeoutS = 10.0

    // Creating the manager triggers the Bluetooth permission prompt, so it is created on first use.
    private func ensureCentral() -> CBCentralManager {
        if let central { return central }
        let c = CBCentralManager(delegate: self, queue: .main, options: [CBCentralManagerOptionShowPowerAlertKey: true])
        central = c
        return c
    }

    var problem: BluetoothError? {
        switch state {
        case .poweredOff: .off
        case .unauthorized: .unauthorised
        case .unsupported: .unsupported
        default: nil
        }
    }

    // MARK: Scanning

    func startScan() {
        let c = ensureCentral()
        wantScan = true
        devices = []
        if c.state == .poweredOn { beginScan(c) }
    }

    private func beginScan(_ c: CBCentralManager) {
        if !scanning {
            c.scanForPeripherals(withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: false])
            scanning = true
        }
        // Scanning drains the battery, so it stops by itself.
        scanTask?.cancel()
        scanTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(Self.scanLimitS * 1_000_000_000))
            guard !Task.isCancelled else { return }
            self?.stopScan()
        }
    }

    func stopScan() {
        wantScan = false
        scanTask?.cancel(); scanTask = nil
        if scanning { central?.stopScan() }
        scanning = false
    }

    // MARK: Connecting

    /// A link for a sensor found by the scan. Nil if the sensor has not been seen.
    func link(for device: DiscoveredSensor) -> SensorLink? {
        guard let p = peripherals[device.id] else { return nil }
        let l = BLELink(peripheral: p, service: self, name: device.name)
        links[device.id] = WeakLink(link: l)
        return l
    }

    fileprivate func connect(_ p: CBPeripheral) async throws {
        let c = ensureCentral()
        if let problem { throw problem }
        stopScan()
        // A new attempt replaces an old one for any sensor.
        if let old = attempt { finishAttempt(old.peripheral, .failure(CancellationError())) }
        try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
                var a = Attempt(peripheral: p.identifier, continuation: cont)
                let id = a.id
                a.timeout = Task { [weak self] in
                    try? await Task.sleep(nanoseconds: UInt64(Self.connectTimeoutS * 1_000_000_000))
                    guard !Task.isCancelled else { return }
                    self?.timeOut(id, p)
                }
                attempt = a
                c.connect(p, options: nil)
            }
        } onCancel: { [weak self] in
            Task { @MainActor in self?.finishAttempt(p.identifier, .failure(CancellationError())) }
        }
    }

    private func timeOut(_ id: UUID, _ p: CBPeripheral) {
        guard attempt?.id == id else { return }
        central?.cancelPeripheralConnection(p)
        finishAttempt(p.identifier, .failure(BluetoothError.timedOut("The sensor did not respond. Move the putter close and try again.")))
    }

    /// Ends the attempt for this peripheral exactly once and stops its timer.
    private func finishAttempt(_ peripheral: UUID, _ result: Result<Void, Error>) {
        guard let a = attempt, a.peripheral == peripheral else { return }
        attempt = nil
        a.timeout?.cancel()
        a.continuation.resume(with: result)
    }

    fileprivate func cancel(_ p: CBPeripheral) {
        if attempt?.peripheral == p.identifier { finishAttempt(p.identifier, .failure(CancellationError())) }
        central?.cancelPeripheralConnection(p)
    }
}

extension BluetoothSensorService: CBCentralManagerDelegate {
    nonisolated func centralManagerDidUpdateState(_ central: CBCentralManager) {
        MainActor.assumeIsolated {
            state = central.state
            if central.state == .poweredOn {
                if wantScan { beginScan(central) }
            } else {
                scanning = false
                scanTask?.cancel(); scanTask = nil
                if let a = attempt { finishAttempt(a.peripheral, .failure(problem ?? BluetoothError.off)) }
                // Bluetooth turning off drops every connection, often without a disconnect callback.
                for (_, w) in links { w.link?.disconnected("Bluetooth was turned off.") }
            }
        }
    }

    nonisolated func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
                                    advertisementData: [String: Any], rssi RSSI: NSNumber) {
        MainActor.assumeIsolated {
            let name = peripheral.name ?? (advertisementData[CBAdvertisementDataLocalNameKey] as? String)
            guard WitMotion.isSensorName(name), let name else { return }
            peripherals[peripheral.identifier] = peripheral
            if let i = devices.firstIndex(where: { $0.id == peripheral.identifier }) {
                if devices[i].rssi != RSSI.intValue { devices[i].rssi = RSSI.intValue }
            } else {
                devices.append(DiscoveredSensor(id: peripheral.identifier, name: name, rssi: RSSI.intValue))
            }
        }
    }

    nonisolated func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        MainActor.assumeIsolated { finishAttempt(peripheral.identifier, .success(())) }
    }

    nonisolated func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        MainActor.assumeIsolated {
            finishAttempt(peripheral.identifier, .failure(BluetoothError.failed(error?.localizedDescription ?? "Could not connect.")))
        }
    }

    nonisolated func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        MainActor.assumeIsolated {
            links = links.filter { $0.value.link != nil }
            links[peripheral.identifier]?.link?.disconnected(error?.localizedDescription ?? "The sensor disconnected.")
        }
    }
}

/// One connected sensor. Discovers the notify and write characteristics, sets the output rate once, then streams bytes.
@MainActor
final class BLELink: NSObject, SensorLink, CBPeripheralDelegate {
    let label: String
    private let peripheral: CBPeripheral
    private let service: BluetoothSensorService
    private var onData: (@MainActor (Data) -> Void)?
    private var onLost: (@MainActor (String) -> Void)?
    private var setup: (cont: CheckedContinuation<Void, Error>, timeout: Task<Void, Never>)?
    private var commandTask: Task<Void, Never>?
    private var notify: CBCharacteristic?
    private var write: CBCharacteristic?
    private var stopped = false
    private var sendCommands = true

    static let setupTimeoutS = 8.0
    static let commandGapMs: UInt64 = 120

    fileprivate init(peripheral: CBPeripheral, service: BluetoothSensorService, name: String) {
        self.peripheral = peripheral; self.service = service; self.label = "Head (\(name))"
        super.init()
    }

    // MARK: SensorLink

    func start(onData: @escaping @MainActor (Data) -> Void, onLost: @escaping @MainActor (String) -> Void) async throws {
        self.onData = onData; self.onLost = onLost
        stopped = false
        sendCommands = true
        try await open()
    }

    func reconnect() async throws {
        guard !stopped else { throw CancellationError() }
        // The rate was saved to the sensor on the first connection, so it is not sent again.
        sendCommands = false
        try await open()
    }

    func stop() async {
        stopped = true
        commandTask?.cancel(); commandTask = nil
        finishSetup(CancellationError())
        if let n = notify, peripheral.state == .connected { peripheral.setNotifyValue(false, for: n) }
        service.cancel(peripheral)
        peripheral.delegate = nil
        notify = nil; write = nil
        onData = nil; onLost = nil
    }

    /// Called by the service when the connection ends without our asking.
    fileprivate func disconnected(_ why: String) {
        commandTask?.cancel(); commandTask = nil
        if setup != nil { finishSetup(BluetoothError.failed(why)); return }
        if !stopped { onLost?(why) }
    }

    // MARK: Setup

    private func open() async throws {
        try await service.connect(peripheral)
        if stopped { throw CancellationError() }
        peripheral.delegate = self
        notify = nil; write = nil
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            let timeout = Task { [weak self] in
                try? await Task.sleep(nanoseconds: UInt64(Self.setupTimeoutS * 1_000_000_000))
                guard !Task.isCancelled, let self else { return }
                self.service.cancel(self.peripheral)
                self.finishSetup(BluetoothError.timedOut("The sensor connected but did not answer. Wake it by moving it and try again."))
            }
            setup = (c, timeout)
            peripheral.discoverServices([CBUUID(string: WitMotion.notifyService)])
        }
        if sendCommands { sendSetupCommands() }
    }

    /// Ends the setup wait exactly once. A nil error means success.
    private func finishSetup(_ error: Error?) {
        guard let s = setup else { return }
        setup = nil
        s.timeout.cancel()
        if let error { s.cont.resume(throwing: error) } else { s.cont.resume() }
    }

    /// Writes the rate commands one at a time with a gap. The sensor ignores commands that arrive too close together,
    /// and write without response has no flow control. Best effort: the rate meter catches a wrong rate.
    private func sendSetupCommands() {
        guard let w = write else { plog.warn("ble", "no write characteristic, rate not set"); return }
        let type: CBCharacteristicWriteType = w.properties.contains(.writeWithoutResponse) ? .withoutResponse : .withResponse
        let peripheral = peripheral
        commandTask?.cancel()
        commandTask = Task { [weak self] in
            for cmd in WitMotion.setupCommands() {
                guard !Task.isCancelled, self != nil else { return }
                peripheral.writeValue(cmd, for: w, type: type)
                try? await Task.sleep(nanoseconds: Self.commandGapMs * 1_000_000)
            }
        }
    }

    // MARK: CBPeripheralDelegate

    nonisolated func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        MainActor.assumeIsolated {
            if let error { finishSetup(error); return }
            guard let s = peripheral.services?.first(where: { $0.uuid == CBUUID(string: WitMotion.notifyService) }) else {
                finishSetup(BluetoothError.noService); return
            }
            peripheral.discoverCharacteristics([CBUUID(string: WitMotion.notifyChar), CBUUID(string: WitMotion.writeChar)], for: s)
        }
    }

    nonisolated func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        MainActor.assumeIsolated {
            if let error { finishSetup(error); return }
            for c in service.characteristics ?? [] {
                if c.uuid == CBUUID(string: WitMotion.notifyChar) { notify = c }
                if c.uuid == CBUUID(string: WitMotion.writeChar) { write = c }
            }
            guard let n = notify else { finishSetup(BluetoothError.noService); return }
            peripheral.setNotifyValue(true, for: n)
        }
    }

    nonisolated func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: Error?) {
        MainActor.assumeIsolated {
            if characteristic.uuid == CBUUID(string: WitMotion.notifyChar) { finishSetup(error) }
        }
    }

    nonisolated func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        MainActor.assumeIsolated {
            guard error == nil, let d = characteristic.value else { return }
            onData?(d)
        }
    }
}

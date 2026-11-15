import SwiftUI
import PutterLabKit

/// Pick a putter sensor from the Bluetooth scan, or use the simulated putter.
struct SensorSheet: View {
    @Environment(AppEnvironment.self) private var env
    @Environment(\.dismiss) private var dismiss
    @State private var errorText: String?

    var body: some View {
        let bt = env.bluetooth
        let head = env.head
        NavigationStack {
            List {
                Section {
                    HStack {
                        Image(systemName: head.source == .none ? "circle" : "checkmark.circle.fill")
                            .foregroundStyle(head.source == .none ? Theme.muted : Theme.good)
                        VStack(alignment: .leading) {
                            Text(head.source == .ble ? "Putter sensor connected" : head.source == .sim ? "Simulated putter" : "No sensor")
                            Text(head.status).font(.footnote).foregroundStyle(.secondary)
                        }
                        Spacer()
                        if head.source != .none {
                            Button("Disconnect") { Task { await head.disconnect() } }
                        }
                    }
                }
                Section("Sensors nearby") {
                    if let p = bt.problem {
                        Label(p.localizedDescription, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Theme.near)
                    } else if bt.devices.isEmpty {
                        HStack(spacing: 10) {
                            if bt.scanning { ProgressView() }
                            Text(bt.scanning ? "Looking for sensors. Wake the sensor by moving it." : "No sensors found.")
                                .foregroundStyle(.secondary)
                        }
                    }
                    ForEach(bt.devices) { d in
                        Button {
                            errorText = nil
                            Task {
                                await env.connect(d)
                                if env.head.source == .ble { dismiss() } else { errorText = env.head.status }
                            }
                        } label: {
                            HStack {
                                Text(d.name)
                                Spacer()
                                Text("\(d.rssi) dBm").font(.footnote.monospacedDigit()).foregroundStyle(.secondary)
                            }
                        }
                        .disabled(head.connecting)
                    }
                    if let errorText { Text(errorText).font(.footnote).foregroundStyle(Theme.miss) }
                    if head.connecting { HStack { ProgressView(); Text("Connecting") } }
                }
                Section {
                    Button("Use simulated putter") {
                        head.simStill(1.0)
                        dismiss()
                    }
                } footer: {
                    Text("Simulated swings let you try the app without a sensor. Nothing is measured from real movement.")
                }
            }
            .themedList()
            .navigationTitle("Putter sensor")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .onAppear { bt.startScan() }
            .onDisappear { bt.stopScan() }
        }
        .presentationDetents([.medium, .large])
    }
}

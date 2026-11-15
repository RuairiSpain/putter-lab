import SwiftUI
import PutterLabKit

struct PracticeView: View {
    @Environment(PracticeSession.self) private var s
    @Environment(AppEnvironment.self) private var env
    @AppStorage("putterlab.ui.firstRunDone") private var firstRunDone = false
    @State private var showSensors = false
    @State private var locked = false

    var body: some View {
        NavigationStack {
            GeometryReader { geo in
                // Two columns need room. The window can be regular width but narrow, for example in Split View or
                // beside the iPad sidebar, so the choice follows the real width.
                let wide = geo.size.width >= 760
                ScrollView {
                    Group {
                        if wide {
                            VStack(spacing: 14) {
                                HStack(alignment: .top, spacing: 16) {
                                    VStack(spacing: 14) { top; drillArea }.frame(maxWidth: .infinity)
                                    VStack(spacing: 14) { cards }.frame(maxWidth: .infinity)
                                }
                                resultArea
                            }
                        } else {
                            VStack(spacing: 14) { top; drillArea; resultArea; cards }
                        }
                    }
                    .padding()
                    .frame(maxWidth: 1100)
                    .frame(maxWidth: .infinity)
                }
            }
            .scrollIndicators(.hidden)
            .background(AppBackground())
            .navigationTitle("Practice")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showSensors = true } label: { chip }.buttonStyle(.plain)
                        .accessibilityLabel("Putter sensor")
                        .accessibilityHint("Opens the sensor list")
                }
            }
            .safeAreaInset(edge: .bottom) { actionBar }
        }
        .sheet(isPresented: $showSensors) { SensorSheet() }
        .overlay { if locked { LockOverlay { withAnimation { locked = false } } } }
        .onChange(of: s.running) { _, running in if !running { locked = false } }
        .onChange(of: env.head.source) { _, src in if src == .none && s.running { s.sensorLost() } }
        .onChange(of: env.head.reconnecting) { was, now in if was && !now && env.head.source == .ble { s.sensorReconnected() } }
        .animation(.snappy, value: locked)
    }

    private var chip: some View {
        switch env.head.source {
        case .ble: StatusChip(text: "Putter sensor connected", kind: .ok)
        case .sim: StatusChip(text: "Simulated swings", kind: .warn)
        case .none: StatusChip(text: env.head.connecting ? "Connecting" : "No sensor", kind: .none)
        }
    }

    @ViewBuilder private var top: some View {
        if env.head.reconnecting { Banner(text: "Sensor dropped out. Reconnecting.") }
        else if s.running && env.head.source == .none { Banner(text: "Sensor lost. Check it is on and in range.") }
        if let hz = env.head.rateHz, env.head.lowRate, s.running {
            Banner(text: "The sensor sends only \(hz) readings a second. Set it to 200 Hz for accurate swings.")
        }
        if s.measuringArc {
            Banner(text: "Measuring your arc: \(s.arcSwings.count) of \(Arc.minSwings) swings. Alerts are off.", warning: false)
        }
        if !firstRunDone && s.swings == 0 { firstRun }
        Picker("Drill", selection: Binding(get: { s.drill }, set: { s.setDrill($0) })) {
            ForEach(Drill.allCases) { Text($0.label).tag($0) }
        }
        .pickerStyle(.segmented)
    }

    private var firstRun: some View {
        SectionCard("How it works", trailing: {
            Button("Got it") { firstRunDone = true }.font(.subheadline.weight(.semibold))
        }) {
            ForEach(Array(["Put the phone down where you can hear it.", "Press Start. Rest the putter still.", "Swing. Sounds tell you what was out."].enumerated()), id: \.offset) { i, t in
                Label { Text(t).foregroundStyle(Theme.ink) } icon: {
                    Image(systemName: "\(i + 1).circle.fill").foregroundStyle(Theme.accent)
                }
            }
        }
    }

    @ViewBuilder private var drillArea: some View {
        @Bindable var s = s
        if s.drill == .free {
            SectionCard("Ball") {
                Picker("Ball", selection: $s.ballPresent) {
                    Text("Ball in position").tag(true)
                    Text("No ball").tag(false)
                }
                .pickerStyle(.segmented)
                Explain(s.ballPresent
                        ? "Hit putts as normal. Each swing is checked for speed, face, tempo and arc."
                        : "Practise the stroke with no ball. Backswing, follow-through and head height are checked too.")
            }
            HeroCard()
        } else {
            HeroCard()
            LadderCard()
        }
    }

    /// The bento grid of tiles for the last swing. On a wide screen it spans both columns.
    @ViewBuilder private var resultArea: some View {
        if s.drill == .free { ResultSection() }
    }

    @ViewBuilder private var cards: some View {
        MetronomeCard()
        ArcCard()
        SoundCard()
        SessionCard()
        CalibrateCard()
        SimulatorCard()
        Explain("Readings are estimates from one sensor on the putter head. Treat path and attack as a guide, not a measurement.")
            .padding(.horizontal, 4)
        Spacer(minLength: 80)
    }

    private var actionBar: some View {
        HStack(spacing: 12) {
            Button(s.running ? "Stop" : "Start") {
                if s.running { s.stop() }
                else if s.canStart { s.start() }
                else { showSensors = true }
            }
            .buttonStyle(BigButtonStyle(running: s.running))
            .accessibilityHint(s.running ? "Ends the session" : "Begins a practice session")
            if s.running {
                Button { withAnimation { locked = true } } label: { Image(systemName: "lock.fill").font(.title3) }
                    .buttonStyle(PillButtonStyle()).frame(width: 64, height: 56)
                    .accessibilityLabel("Lock screen")
            }
        }
        .padding(.horizontal).padding(.vertical, 10)
        .background(.bar)
    }
}

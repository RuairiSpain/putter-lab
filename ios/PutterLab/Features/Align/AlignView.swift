import SwiftUI
import PutterLabKit

struct AlignView: View {
    @Environment(AlignSession.self) private var a
    @Environment(SettingsModel.self) private var settings
    @Environment(AppEnvironment.self) private var env
    @State private var sim: [(al: Double, cr: Double)] = [(0.5, 1.8), (0.8, 2.8), (0.6, 3.4)]
    @State private var offset = 0.3
    @State private var showSensors = false
    @State private var puttError: String?

    private var multi: Bool { a.points == .multi }
    private var step: Int { a.phase == .measuring ? 0 : (a.phase == .aligning && a.tap == .ok ? 2 : 1) }
    private var simIndex: Int { multi ? min(a.active, 2) : 0 }

    var body: some View {
        let _ = settings.version
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    stepper
                    puttCard
                    readCard
                    resultCards
                    if a.stage == .failed { Banner(text: a.message) }
                    if a.phase == .aligning { tapCard }
                    if a.phase == .aligning && a.tap == .ok { positionCard }
                    Explain("Tilt readings and the break plan use the phone's sensors. They have only been tested on simulated data.")
                        .padding(.horizontal, 4)
                }
                .padding()
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .background(AppBackground())
            .navigationTitle("Align")
        }
        .sheet(isPresented: $showSensors) { SensorSheet() }
        .onDisappear { a.stop() }
    }

    // MARK: Stepper

    private var stepper: some View {
        HStack(spacing: 0) {
            ForEach(Array(["Set up", "Aim", "Position"].enumerated()), id: \.offset) { i, label in
                HStack(spacing: 6) {
                    ZStack {
                        Circle().fill(i <= step ? Theme.accent : Theme.muted.opacity(0.2)).frame(width: 24, height: 24)
                        if i < step { Image(systemName: "checkmark").font(.caption.bold()).foregroundStyle(Theme.onAccent) }
                        else { Text("\(i + 1)").font(.caption.bold()).foregroundStyle(i == step ? Theme.onAccent : Theme.muted) }
                    }
                    Text(label).font(.subheadline.weight(i == step ? .bold : .regular))
                        .foregroundStyle(i == step ? Theme.ink : Theme.muted)
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(i == step ? .isSelected : [])
            }
        }
        .padding(.vertical, 6)
    }

    // MARK: Putt

    private var puttCard: some View {
        let dist = settings.value("distanceM")
        let shown = a.units == .m ? dist : (dist / feetToMetres * 10).rounded() / 10
        return SectionCard("Putt") {
            HStack {
                Text("Distance").foregroundStyle(Theme.ink)
                Spacer()
                TextField("", value: Binding(get: { shown }, set: { v in
                    let m = ((a.units == .m ? v : v * feetToMetres) * 100).rounded() / 100
                    puttError = settings.set("distanceM", m)
                }), format: .number.precision(.fractionLength(0...2)))
                    .keyboardType(.decimalPad).multilineTextAlignment(.trailing).frame(width: 80).textFieldStyle(.roundedBorder)
                    .accessibilityLabel("Putt distance")
                Picker("Units", selection: Binding(get: { a.units }, set: { a.units = $0 })) { Text("m").tag(AlignUnits.m); Text("ft").tag(AlignUnits.ft) }
                    .pickerStyle(.segmented).frame(width: 100)
            }
            NumberField(title: "Stimp", value: Binding(get: { settings.value("stimpFt") }, set: { puttError = settings.set("stimpFt", $0) }),
                        step: 0.5, range: 4...16)
            if let puttError { Text(puttError).font(.footnote).foregroundStyle(Theme.miss) }
        }
    }

    // MARK: Read the slope

    private var readCard: some View {
        let dist = settings.value("distanceM")
        let motionOk = a.motionAvailable
        return SectionCard("1. Read the slope") {
            Picker("Points", selection: Binding(get: { a.points }, set: { a.setPoints($0) })) {
                Text("1 point").tag(AlignPoints.one); Text("Multi point").tag(AlignPoints.multi)
            }
            .pickerStyle(.segmented)
            Explain(multi ? "Advanced. Read the slope at the ball and 2 m from the hole, with an optional third point. The putter lines appear when you are back at the ball."
                          : "Default. One reading at the ball.")
            if multi && dist < 3.5 {
                Explain("This putt is short, so the points sit close together. Multi point suits putts longer than about 3.5 m.")
            }
            if multi { spotList }
            Explain("\(multi ? "At each point, lay" : "Lay") the phone face down on the green with the camera end towards the hole. Keep it still until it beeps. Turn it about half a turn on the spot and keep it still until it beeps again.")
            Text(a.message).font(.subheadline.weight(.semibold)).foregroundStyle(Theme.ink)
                .accessibilityAddTraits(.updatesFrequently)
            HStack {
                Button("Start with phone sensors") { a.start() }
                    .buttonStyle(PillButtonStyle()).disabled(!motionOk || a.listening)
                Button("Start again") { a.reset() }.buttonStyle(PillButtonStyle())
            }
            if !motionOk { Explain("This device has no motion sensors. Use the simulation below.") }
            if let e = a.error { Text(e).font(.footnote).foregroundStyle(Theme.miss) }
            simulator
        }
    }

    private var spotList: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(a.spots.enumerated()), id: \.element.id) { i, p in
                let current = a.phase == .measuring && i == a.active
                VStack(alignment: .leading, spacing: 4) {
                    Text("Point \(i + 1): \(p.label)").font(.subheadline.weight(.semibold)).foregroundStyle(Theme.ink)
                    Text(p.solution.map { "Measured. \(Slope.words(alongPct: $0.alongPct, crossPct: $0.crossPct).joined(separator: ", "))." }
                         ?? (current ? "Measure this one now." : "Waiting."))
                        .font(.footnote).foregroundStyle(p.solution != nil ? Theme.good : (current ? Theme.near : Theme.muted))
                    if p.id != .ball {
                        NumberField(title: "Distance from the ball", value: Binding(
                            get: { a.units == .m ? p.xM : (p.xM / feetToMetres * 10).rounded() / 10 },
                            set: { v in if v >= 0 { a.setSpotX(i, ((a.units == .m ? v : v * feetToMetres) * 100).rounded() / 100) } }),
                                    step: a.units == .m ? 0.1 : 0.5, range: 0...60, unit: a.units.rawValue)
                    }
                    if p.solution != nil { Button("Measure point \(i + 1) again") { a.measureAgain(i) }.buttonStyle(PillButtonStyle()) }
                }
                .padding(10)
                .background(current ? Theme.accent.opacity(0.14) : Theme.muted.opacity(0.08), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            }
        }
    }

    private var simulator: some View {
        DisclosureGroup("Simulate a phone") {
            VStack(alignment: .leading, spacing: 8) {
                NumberField(title: "Uphill along the line" + (multi ? " (point \(simIndex + 1))" : ""),
                            value: Binding(get: { sim[simIndex].al }, set: { sim[simIndex].al = $0 }), step: 0.1, range: -15...15, unit: "%")
                NumberField(title: "Ground rises to the right",
                            value: Binding(get: { sim[simIndex].cr }, set: { sim[simIndex].cr = $0 }), step: 0.1, range: -15...15, unit: "%")
                NumberField(title: "Sensor and bump offset", value: $offset, step: 0.1, range: -5...5, unit: "°")
                HStack {
                    Button("Run simulation") {
                        var o = PhoneSimOptions()
                        o.alongPct = sim[simIndex].al; o.crossPct = sim[simIndex].cr; o.offsetDeg = (offset, -offset * 0.7)
                        a.runSim(o)
                    }.buttonStyle(PillButtonStyle())
                    Button("Simulate a rocking phone") {
                        var o = PhoneSimOptions()
                        o.alongPct = sim[simIndex].al; o.crossPct = sim[simIndex].cr; o.rockDeg = 1
                        a.runSim(o)
                    }.buttonStyle(PillButtonStyle())
                }
            }
            .padding(.top, 6)
        }
        .tint(Theme.muted)
        .foregroundStyle(Theme.ink)
    }

    // MARK: Results

    @ViewBuilder private var resultCards: some View {
        if !multi, a.phase == .aligning, let s = a.slope, let plan = a.plan {
            startLine(plan, words: Slope.words(alongPct: s.alongPct, crossPct: s.crossPct) + ["Total \(f1(s.totalPct))%"],
                      turn: a.turnDeg, offset: s.offsetDeg)
        }
        if multi, a.phase == .plan, let plan = a.plan { multiPlan(plan) }
        if multi, a.phase == .aligning, let plan = a.plan {
            startLine(plan, words: a.spots.enumerated().map { i, p in
                "Point \(i + 1): " + (p.solution.map { Slope.words(alongPct: $0.alongPct, crossPct: $0.crossPct).joined(separator: ", ") } ?? "")
            }, turn: nil, offset: nil)
        }
    }

    private func startLine(_ plan: Plan, words: [String], turn: Double?, offset: Double?) -> some View {
        SectionCard("2. Slope and start line") {
            Text(words.joined(separator: ". ")).font(.subheadline).foregroundStyle(Theme.ink)
            Text(PuttPlanner.words(plan).joined(separator: " ")).font(.body.weight(.semibold)).foregroundStyle(Theme.ink)
            Explain((turn.map { "Turned \(Int($0.rounded()))° between readings. Offset removed: \(fixed(offset ?? 0, 2))°. " } ?? "") + plan.note)
            if plan.feasible {
                Explain("Flip the phone. Turn it until the dashed hole line points at the hole. The long arrow is then on the start line. Tap the putter face against the bottom edge.")
                PhoneDiagram(aimRightDeg: plan.aimRightDeg).frame(maxWidth: .infinity)
            }
        }
    }

    private func multiPlan(_ plan: Plan) -> some View {
        SectionCard("2. Slope along the putt") {
            ForEach(Array(a.spots.enumerated()), id: \.element.id) { i, p in
                Text("Point \(i + 1), \(f1(p.xM)) m out: " + (p.solution.map { Slope.words(alongPct: $0.alongPct, crossPct: $0.crossPct).joined(separator: ", ") } ?? "") + ".")
                    .font(.subheadline).foregroundStyle(Theme.ink)
            }
            Text(PuttPlanner.words(plan).joined(separator: " ")).font(.body.weight(.semibold)).foregroundStyle(Theme.ink)
            if let b = a.ballOnlyPlan, b.feasible, plan.feasible {
                Explain("One reading at the ball alone would aim \(f1(abs(b.aimRightDeg)))° \(b.aimRightDeg >= 0 ? "right" : "left") and play like \(f1(b.playsLikeM)) m.")
            }
            if AlignSession.wantsThird(a.spots) {
                Explain("The slope changes by more than \(fixed(settings.value("multiSuggestPct"), 1))% between the two points. A third reading near the middle, or where it looks steepest, would help.")
            }
            HStack {
                if a.spots.count == 2 { Button("Add a third point") { a.addMid() }.buttonStyle(PillButtonStyle()) }
                if a.spots.count == 3 { Button("Remove the third point") { a.removeMid() }.buttonStyle(PillButtonStyle()) }
            }
            Button("I am back at the ball") { a.backAtBall() }.buttonStyle(BigButtonStyle())
            Explain("The start line and hole line show when you are back at the ball.")
        }
    }

    // MARK: Tap and position

    private var tapCard: some View {
        SectionCard("3. Tap the putter to the bottom edge") {
            Text(a.tap == .waiting ? "Waiting for the tap. Keep the phone still."
                 : a.tap == .ok ? "Tap recorded. The putter face is now the square reference."
                 : "The tap moved the phone. Reposition it and tap again.")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(a.tap == .ok ? Theme.good : a.tap == .moved ? Theme.miss : Theme.ink)
                .accessibilityAddTraits(.updatesFrequently)
            if a.tap == .waiting {
                HStack {
                    Button("Simulate a tap") { a.simulateTap(moved: false) }.buttonStyle(PillButtonStyle())
                    Button("Simulate a moved tap") { a.simulateTap(moved: true) }.buttonStyle(PillButtonStyle())
                }
            }
            if a.tap == .moved { Button("Try the tap again") { a.retryTap() }.buttonStyle(PillButtonStyle()) }
            Explain("After the tap, put the phone away. The putter angle is tracked by the head sensor alone.")
        }
    }

    private var positionCard: some View {
        let head = env.head
        let live = head.source != .none
        let d = head.delta
        let band = head.band
        return SectionCard("Back in position", trailing: { Badge(text: head.source == .ble ? "Head sensor" : head.source == .sim ? "Simulated putter" : "No sensor") }) {
            Text(d == nil ? (live && !head.ready ? "Rest the putter still so the sensor can settle." : "Waiting for the tap.")
                 : "Putter face is \(f1(abs(d ?? 0)))° \((d ?? 0) >= 0 ? "left" : "right") of the tap. \(band == .good ? "In position." : band == .near ? "Close." : "Hold still inside the angle.")")
                .font(.title3.weight(.bold))
                .foregroundStyle(band == .good ? Theme.good : band == .near ? Theme.near : Theme.ink)
                .accessibilityAddTraits(.updatesFrequently)
            Explain(head.status)
            HStack {
                if head.source != .ble { Button("Connect head sensor") { showSensors = true }.buttonStyle(PillButtonStyle()) }
                else { Button("Disconnect head sensor") { Task { await head.disconnect() } }.buttonStyle(PillButtonStyle()) }
            }
            if head.source == .sim {
                HStack {
                    Button("Turn 1.5° right") { head.simTurn(-1.5) }.buttonStyle(PillButtonStyle())
                    Button("Turn 1.5° left") { head.simTurn(1.5) }.buttonStyle(PillButtonStyle())
                    Button("Hold still") { head.simStill(1) }.buttonStyle(PillButtonStyle())
                }
            } else if head.source == .none {
                Button("Use a simulated head stream") { head.simStill(1) }.buttonStyle(PillButtonStyle())
            }
        }
    }
}

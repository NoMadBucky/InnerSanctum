import SwiftUI

/// A preflight for the local playtest. Results live only while this sheet
/// is open and never enter the notebook or gameplay response statistics.
struct DeviceCheckView: View {
    @Environment(Pilot.self) private var p
    @Environment(\.scenePhase) private var phase
    @State private var running = true
    @State private var speech = ""
    @State private var engine = ""
    @State private var results: [TurnSample] = []
    @State private var status = "Checking this device…"
    private var speechOnly: Bool { p.requestedSpeechCheck || p.game.phase != .welcome }

    var body: some View {
        PageTitle(tag: "Private playtest", title: speechOnly ? "Test dictation" : "Before your voyage")
        Aside(speechOnly
              ? "A synthetic voice reads a fixed sentence silently. Your microphone stays off. Your drafts and notes stay private."
              : "Four fixed examples test Apple Intelligence. A silent, synthetic voice tests dictation. The microphone stays off. Nothing is saved.")
        Block("On this device") {
            if !speechOnly { Text(engine) }
            ForEach(results, id: \.role) { sample in
                CaptionValue(sample.role.rawValue, "\(sample.source.rawValue) · \(sample.latency)")
            }
            if !speech.isEmpty { Aside(speech, Sea.foam).accessibilityIdentifier("speechResult") }
            if running {
                ProgressView(status)
                Button("Stop check") { finish("Check stopped.") }.frame(minHeight: 44)
            } else {
                Text(status).foregroundStyle(Sea.gold).accessibilityIdentifier("checkResult")
                if !speechOnly {
                    Aside("A local rules response is always available. These examples measure readiness; response times during play can vary.")
                }
                Action(p.playing ? "Return to voyage" : "Return to title", "arrow.left", key: "endCheck", primary: true) { p.room = nil }
            }
        }
        .task(id: running) {
            guard running else { return }
            if speechOnly {
                status = "Testing local English dictation…"
                let result = await LocalSpeech.check()
                guard running, !Task.isCancelled else { return }
                finish(result.rawValue)
                return
            }
            p.availability = LocalMind.availability
            engine = p.useOffline ? (p.file.models ? p.availability ?? p.engineName : "On-device generation is off.") : p.engineName
            let available = !p.useOffline
            let id = UUID()
            for role in TurnSample.Role.allCases {
                status = "Checking \(role.rawValue)…"
                let start = ContinuousClock.now
                let generated = await LocalMind.example(role, enabled: available)
                guard running, !Task.isCancelled else { return }
                results.append(TurnSample(meeting: id, role: role, source: generated ? .model : .rules,
                                          elapsed: start.duration(to: .now)))
            }
            status = "Testing local English dictation…"
            let result = await LocalSpeech.check()
            guard running, !Task.isCancelled else { return }
            speech = result.rawValue
            finish("\(results.filter { $0.source == .model }.count) of \(results.count) samples used Apple’s model.")
        }
        .task(id: running) {
            guard running else { return }
            do { try await Task.sleep(for: .seconds(30)) } catch { return }
            finish("Check timed out.")
        }
        .onChange(of: phase) { _, new in
            if new == .background { finish("Check interrupted.") }
        }
    }

    private func finish(_ label: String) {
        guard running else { return }
        status = label
        running = false
        // Only a developer-launched check emits a summary, with fixed labels,
        // no model text, personal identifiers or access to the save container.
        if p.requestedCheck {
            let metrics = results.map(\.summary).joined(separator: " | ")
            let fields = [label, engine, speech, metrics].filter { !$0.isEmpty }
            let receipt = "THE_OTHERS_CHECK: \(fields.joined(separator: " | "))\n"
            try? FileHandle.standardOutput.write(contentsOf: Data(receipt.utf8))
        }
    }
}

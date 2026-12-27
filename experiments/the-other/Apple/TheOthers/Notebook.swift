import SwiftUI
import AVFoundation
import UniformTypeIdentifiers

struct NoteButton: View {
    @Environment(Pilot.self) var p
    var body: some View {
        IconButton("Save a Note", "square.and.pencil", key: "note") {
            if p.notesBlocked { p.message = "Your test notebook couldn’t be opened. No notes have been replaced." }
            else { p.bookmark() }
        }.keyboardShortcut("n", modifiers: .command)
    }
}

struct NoteSheet: ViewModifier {
    @Environment(Pilot.self) var p
    @Environment(\.dynamicTypeSize) var type
    var insideRoom: Bool
    func body(content: Content) -> some View {
        let shown = Binding<Feedback?>(get: { (p.room != nil) == insideRoom ? p.note : nil },
                                      set: { p.note = $0 })
        content.sheet(item: shown, onDismiss: { p.presentPendingReview() }) { note in
            Notebook(initial: note).presentationBackground(Sea.night)
                .environment(\.dynamicTypeSize, type)
                .interactiveDismissDisabled().tideTheme().privacyCover()
        }
    }
}
extension View {
    func noteSheet(insideRoom: Bool) -> some View { modifier(NoteSheet(insideRoom: insideRoom)) }
}

struct VoiceControls: View {
    @Bindable var voice: Voice
    @Binding var text: String
    let feedback: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if voice.active {
                TimelineView(.periodic(from: .now, by: 1)) { _ in
                    HStack {
                        Image(systemName: "record.circle.fill").foregroundStyle(Sea.coral)
                        Text("Recording").bold()
                        Text(voice.started, style: .timer).monospacedDigit()
                    }
                }
                Action("Stop recording", "stop.fill", key: "stopRecording", danger: true) {
                    voice.stop()
                    if !feedback { transcribe() }
                }
            } else if voice.transcribing {
                ProgressView("Transcribing on this device…")
                Button("Stop transcription") { voice.end() }.frame(minHeight: 44)
            } else if voice.working {
                ProgressView("Preparing on-device audio…")
            } else {
                Action(voice.audio == nil ? (feedback ? "Record a note" : "Dictate a draft") : "Record again",
                       "mic", key: feedback ? "recordNote" : "dictate") { Task { await voice.start(forDictation: !feedback) } }
                if voice.audio != nil {
                    HStack {
                        Button(voice.playing ? "Stop" : "Listen") {
                            if voice.playing { voice.stopPlayback() }
                            else { Task { await voice.listen() } }
                        }.frame(minHeight: 44)
                        Spacer()
                        Button("Transcribe") { transcribe() }.frame(minHeight: 44)
                        Spacer()
                        IconButton("Delete recording", "trash") {
                            voice.end()
                            voice.audio = nil
                            voice.issue = nil
                        }
                    }
                }
            }
            if let issue = voice.issue { Aside(issue, Sea.gold) }
        }
    }
    func transcribe() {
        voice.transcribe { result in
            text += (text.isEmpty ? "" : " ") + result
        }
    }
}

struct Notebook: View {
    @Environment(Pilot.self) var p
    @Environment(\.scenePhase) var scenePhase
    @State private var voice = Voice()
    @State private var entry: Feedback
    @State private var includeAudio = true
    @State private var page = 0
    @State private var removeAll = false
    @State private var discard = false
    @State private var lastVersion: [Feedback]?
    @State private var removal: Feedback?
    @State private var selected: Set<UUID> = []
    @State private var includeText = false
    @State private var csv = true
    @State private var export = false
    @State private var error: String?
    var initial: Feedback
    init(initial: Feedback) {
        self.initial = initial
        _entry = State(initialValue: initial)
    }
    var old: Feedback? { p.notes.first { $0.id == entry.id } }
    var dirty: Bool {
        voice.active || (old?.text ?? "") != entry.text || old?.recording != voice.audio || (!includeAudio && voice.audio != nil) ||
            (old?.tag ?? "General") != entry.tag || entry.priority != (old?.priority ?? false)
    }
    var report: String { Feedback.report(p.notes.filter { selected.contains($0.id) }, csv: csv, withText: includeText) }
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Picker("Page", selection: $page) {
                        Text("Write").tag(0)
                        Text("Saved · \(p.notes.count)").tag(1)
                        Text("Review").tag(2)
                    }.pickerStyle(.segmented).frame(minHeight: 44)
                    if let error { Aside(error, Sea.coral) }
                    if lastVersion != nil {
                        HStack {
                            Aside("Saved to test notebook.", Sea.tide)
                            Spacer()
                            Button("Undo") {
                                if let lastVersion, p.replaceNotes(lastVersion) {
                                    self.lastVersion = nil
                                    selected.formIntersection(lastVersion.map(\.id))
                                    reset()
                                }
                            }.disabled(dirty).frame(minHeight: 44)
                        }
                    }
                    if page == 0 { editor }
                    else if page == 1 { saved }
                    else { review }
                }.padding(17).frame(maxWidth: 740)
            }
            .scrollDismissesKeyboard(.interactively)
            .frame(maxWidth: .infinity).background(Sea.night)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if page == 0 {
                    saveAction.padding(.horizontal, 17).padding(.vertical, 8)
                        .frame(maxWidth: 740).background(Sea.night)
                }
            }
            .navigationTitle("Save a Note").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") {
                        if dirty { discard = true } else { p.note = nil }
                    }.accessibilityIdentifier("closeNotes")
                }
            }
            .alert("Discard unsaved feedback?", isPresented: $discard) {
                Button("Keep editing", role: .cancel) { page = 0 }
                Button("Discard", role: .destructive) { p.note = nil }
            }
            .alert("Delete all saved feedback?", isPresented: $removeAll) {
                Button("Cancel", role: .cancel) {}
                Button("Delete all", role: .destructive) {
                    if p.replaceNotes([]) { lastVersion = nil; selected = []; reset() }
                }
            }
            .alert("Delete this note and its audio?", isPresented: Binding(get: { removal != nil }, set: { if !$0 { removal = nil } }),
                   presenting: removal) { item in
                Button("Cancel", role: .cancel) {}
                Button("Delete", role: .destructive) {
                    if p.replaceNotes(p.notes.filter { $0.id != item.id }) {
                        selected.remove(item.id)
                        lastVersion = nil
                        if entry.id == item.id { reset() }
                    }
                }
            }
            .fileExporter(isPresented: $export, document: FeedbackExport(text: report),
                          contentType: csv ? .commaSeparatedText : .plainText,
                          defaultFilename: csv ? "The-Others-feedback.csv" : "The-Others-feedback.jsonl") { result in
                if case .failure = result { error = "The export didn’t complete. Your notes are still available." }
            }
        }
        .onChange(of: page) { _, _ in voice.end() }
        .onChange(of: scenePhase) { _, s in if s == .background { voice.end() } }
        .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) { _ in
            if voice.active { voice.stop() }
        }
        .onDisappear { voice.end(); voice.audio = nil }
    }

    @ViewBuilder var editor: some View {
        let point = entry.point
        SectionTag("Private · \(point.scene)")
        Aside("\(point.screen.capitalized) · exchange \(point.turn) · \(point.disclosed ? "after reveal" : "before reveal"). Your draft and game are unchanged.")
        if let sample = point.sample { Aside("Most recent response: \(sample.summary).", Sea.tide) }
        DraftField(prompt: "What stood out? What did you expect?", text: $entry.text, key: "feedbackText", lines: 4...12)
        VoiceControls(voice: voice, text: $entry.text, feedback: true)
        if voice.audio != nil {
            Toggle("Keep the recording with this note", isOn: $includeAudio)
        }
        Picker("Tag", selection: $entry.tag) {
            ForEach(Feedback.tags, id: \.self) { item in Text(item).tag(item) }
        }.frame(minHeight: 44)
        Toggle("Needs urgent review", isOn: $entry.priority)
        Aside("Saved only on this device. Your notes and recordings never reach the Other, the Guide or a model prompt.")
    }

    var saveAction: some View {
        Action(old == nil ? "Save privately" : "Save changes", "checkmark.seal", key: "saveNote", primary: true) {
            let before = p.notes
            var saved = entry
            saved.recording = includeAudio ? voice.audio : nil
            if let old {
                saved.revision = old.revision + 1
                saved.edited = Date()
            }
            if p.replaceNotes([saved] + before.filter { $0.id != entry.id }) {
                lastVersion = before
                reset()
                page = 1
            } else { error = "Couldn’t save the note. Check available space and try again." }
        }
        .disabled(voice.working || voice.active ||
                  (entry.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && (!includeAudio || voice.audio == nil)))
    }

    @ViewBuilder var saved: some View {
        if p.notes.isEmpty { Aside("No saved notes on this device.") }
        else {
            Aside("Select individual notes to include in Review. Nothing is shared automatically.")
            ForEach(p.notes) { item in
                Block("\(item.point.scene) · \(item.tag)") {
                    Text(item.point.time, format: .dateTime.month().day().hour().minute()).font(.caption)
                    Aside("\(item.point.screen.capitalized) · exchange \(item.point.turn) · \(item.point.disclosed ? "after reveal" : "before reveal")")
                    if let s = item.point.sample { Aside(s.summary) }
                    if !item.text.isEmpty { Text(item.text) }
                    if item.recording != nil { Label("Private audio", systemImage: "waveform") }
                    Toggle("Include in export preview", isOn: Binding(get: { selected.contains(item.id) },
                            set: { if $0 { selected.insert(item.id) } else { selected.remove(item.id) } }))
                    HStack {
                        Button("Open & edit") {
                            entry = item
                            voice.audio = item.recording
                            includeAudio = true
                            page = 0
                        }.disabled(dirty).frame(minHeight: 44)
                        Spacer()
                        IconButton("Delete note", "trash") { removal = item }.disabled(dirty)
                    }
                }
            }
            Button("Delete all notes and recordings", role: .destructive) { removeAll = true }
                .disabled(dirty).frame(minHeight: 44)
        }
    }
    @ViewBuilder var review: some View {
        let notes = p.notes
        Block("Local summary") {
            CaptionValue("Notes", "\(notes.count)")
            CaptionValue("Meetings", "\(Set(notes.map(\.point.meeting)).count)")
            CaptionValue("Urgent", "\(notes.filter(\.priority).count)")
            CaptionValue("Last response used Apple’s model", "\(notes.filter(\.point.generated).count)")
            ForEach(Feedback.tags, id: \.self) { tag in
                let total = notes.filter { $0.tag == tag }.count
                if total > 0 { CaptionValue(tag, "\(total)") }
            }
        }
        if !p.samples.isEmpty {
            Block("Response times · this session") {
                Aside("Up to 200 recent requests, including local rules. These totals stay in memory. Timing is end to end.")
                ForEach(TurnSample.Role.allCases, id: \.self) { role in
                    let calls = p.samples.filter { $0.role == role }
                    if !calls.isEmpty {
                        CaptionValue(role.rawValue, "\(calls.filter { $0.source == .model }.count) of \(calls.count) generated")
                        Aside("Most recent: \(calls.last?.summary ?? "")")
                    }
                }
                CaptionValue("Timeouts", "\(p.samples.filter { $0.source == .timeout }.count)")
                CaptionValue("Use rules tapped", "\(p.samples.filter { $0.source == .manual }.count)")
            }
        }
        SectionTag("Export · \(selected.count) selected")
        Aside("Choose notes on the Saved page. Only metadata is included by default. Audio and game drafts stay private.")
        Picker("Format", selection: $csv) {
            Text("CSV").tag(true)
            Text("JSON Lines").tag(false)
        }.pickerStyle(.segmented)
        Toggle("Include the written feedback", isOn: $includeText)
        if includeText { Aside("Check for names or other private details before saving a copy.", Sea.gold) }
        if !selected.isEmpty {
            Text(report).textSelection(.enabled).font(.system(.caption, design: .monospaced)).inkField()
            Action("Save this file…", "square.and.arrow.up", primary: true) { export = true }
        }
    }
    func reset() {
        entry = Feedback(point: initial.point)
        voice.end()
        voice.audio = nil
        voice.issue = nil
        includeAudio = true
    }
}

struct FeedbackExport: FileDocument {
    static var readableContentTypes: [UTType] { [.plainText, .commaSeparatedText] }
    var text: String
    init(text: String) { self.text = text }
    init(configuration: ReadConfiguration) throws {
        text = String(decoding: configuration.file.regularFileContents ?? Data(), as: UTF8.self)
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: Data(text.utf8))
    }
}

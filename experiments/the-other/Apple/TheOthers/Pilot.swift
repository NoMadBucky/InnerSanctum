import SwiftUI

enum Room: String, Identifiable {
    case journal = "Field Journal", market = "Exchange", instruments = "Artifacts"
    case settings = "Voyage settings", council = "Home council", holds = "Your hold", review = "Review signal"
    case order = "Review order", call = "Decision call", history = "Past meetings", deviceCheck = "Device check"
    var id: Self { self }
}

enum Shelf: String, CaseIterable, Identifiable {
    case home = "My Civilization", discoveries = "My Discoveries", manual = "How to Play", guide = "AI Guide"
    var id: Self { self }
    var icon: String {
        switch self {
        case .home: "building.columns"
        case .discoveries: "sparkle.magnifyingglass"
        case .manual: "book"
        case .guide: "sparkles"
        }
    }
}

@MainActor @Observable final class Pilot {
    private(set) var file = SaveFile()
    private(set) var notes: [Feedback] = []
    private(set) var blocked = false
    private(set) var notesBlocked = false
    private let archive: LocalArchive
    var message: String?
    private(set) var busy: TurnSample.Role?
    private(set) var samples: [TurnSample] = []
    var lastSample: TurnSample? {
        guard samples.last?.meeting == game.encounter.id else { return nil }
        return samples.last
    }
    var room: Room?
    var note: Feedback?
    var sideJournal = true
    var wide = false
    var shelf = Shelf.manual
    var search = ""
    var selectedFact: UUID?
    var marketPage = 0
    var onTitle = false
    var translated: String?
    var useOffline: Bool { !file.models || availability != nil }
    var availability: String?
    var game: Voyage { file.game }
    var playing: Bool { !onTitle && game.phase != .welcome }
    var showRail: Bool { wide && sideJournal && playing }
    var engineName: String { useOffline ? "Rules-based AI" : "Apple Intelligence" }
    var requestedSpeechCheck: Bool {
        ProcessInfo.processInfo.environment["OTHERS_CHECK_SPEECH"] == "1" && !blocked
    }
    var requestedCheck: Bool {
        requestedSpeechCheck ||
            (ProcessInfo.processInfo.environment["OTHERS_CHECK_DEVICE"] == "1" && game.phase == .welcome && !blocked)
    }
    var build: String {
        let info = Bundle.main.infoDictionary
        return "\(info?["CFBundleShortVersionString"] as? String ?? "0.1") (\(info?["CFBundleVersion"] as? String ?? "1"))"
    }

    @ObservationIgnored private var task: Task<Void, Never>?
    @ObservationIgnored private var deadline: Task<Void, Never>?
    @ObservationIgnored private var fallback: ((TurnSample.Source) -> Void)?
    @ObservationIgnored private var reviewWhenReady = false
    @ObservationIgnored private var job = UUID()
    @ObservationIgnored let testing: Bool
    init() {
        let args = ProcessInfo.processInfo.arguments
        #if DEBUG && targetEnvironment(simulator)
        testing = args.contains("-UITest")
        #else
        testing = false
        #endif
        let url = URL.applicationSupportDirectory.appendingPathComponent(testing ? "UI-fixtures" : "SeaWritesBack", isDirectory: true)
        archive = LocalArchive(directory: url)
        if testing && args.contains("-FreshFixture") { try? FileManager.default.removeItem(at: url) }
        availability = LocalMind.availability
        restore()
    }

    func restore() {
        do {
            try archive.prepare()
            file = try archive.load() ?? SaveFile(models: !testing, sounds: !testing)
            blocked = false
        } catch { blocked = true }
        do {
            notes = try archive.loadNotes()
            notesBlocked = false
        } catch { notesBlocked = true }
    }

    @discardableResult private func write(_ next: SaveFile) -> Bool {
        guard !blocked else { return false }
        do {
            try archive.store(next)
            file = next
            return true
        } catch {
            message = "This change couldn’t be saved. Your last saved voyage is intact. Check free space and try again."
            return false
        }
    }

    @discardableResult func update(_ change: (inout Voyage) -> Void) -> Bool {
        var next = file
        change(&next.game)
        if testing, next.game.encounter.id != game.encounter.id {
            // Fixed fixtures on all three legs, including the identity of the card at risk.
            next.game.encounter.draw = 2
            next.game.encounter.temperament = 24
            next.game.encounter.consultRoll = 0
            next.game.encounter.prizeRoll = 0
            next.game.encounter.rewardRoll = 0
            next.game.encounter.giftRoll = 0
            next.game.encounter.flightRoll = 1
            next.game.encounter.quizRoll = 80
        }
        if next.game == file.game { return false }
        let changed = next.game.revision != file.game.revision
        if changed { selectedFact = nil }
        return write(next)
    }

    func bind<T>(_ path: WritableKeyPath<Voyage, T>) -> Binding<T> {
        Binding(get: { self.game[keyPath: path] }, set: { value in
            self.update { $0[keyPath: path] = value }
        })
    }

    func option(_ path: WritableKeyPath<SaveFile, Bool>) -> Binding<Bool> {
        Binding(get: { self.file[keyPath: path] }, set: { value in
            guard self.busy == nil else { return }
            var next = self.file
            next[keyPath: path] = value
            self.write(next)
        })
    }

    func create(_ people: People, difficulty: Difficulty, mode: GuideMode) {
        cancelJob()
        var game = Voyage(side: people, difficulty: difficulty, mode: mode)
        game.phase = .briefing
        if update({ $0 = game }) {
            onTitle = false
            room = nil
            sideJournal = true
            shelf = .home
            selectedFact = nil
            search = ""
            translated = nil
            reviewWhenReady = false
        }
    }

    func journal(_ page: Shelf? = nil) {
        if let page { shelf = page; search = "" }
        if wide && playing {
            sideJournal = page != nil || !sideJournal
        } else {
            room = .journal
        }
    }
    func showMarket(_ page: Int = 0) { marketPage = page; room = .market }
    func bookmark() {
        guard !notesBlocked else {
            message = "Your test notebook couldn’t be opened. No notes have been replaced."
            return
        }
        let surface = room?.rawValue ?? (playing ? game.phase.rawValue : "Title")
        note = Feedback(point: Bookmark(game, screen: surface, build: build, sample: lastSample))
    }
    func presentPendingReview() {
        guard reviewWhenReady, room == nil, note == nil else { return }
        reviewWhenReady = false
        if game.phase == .contact, game.encounter.mode == .speak { room = .review }
    }
    @discardableResult func replaceNotes(_ value: [Feedback]) -> Bool {
        guard !notesBlocked else { return false }
        do {
            try archive.storeNotes(value)
            notes = value
            return true
        } catch {
            message = "Couldn’t save feedback. Keep this sheet open and check free space."
            return false
        }
    }

    // The only operation in flight has a generation token. Changing permission,
    // superseding the decision, backgrounding or a timeout invalidates late replies.
    func cancelJob() {
        job = UUID()
        task?.cancel()
        deadline?.cancel()
        task = nil
        deadline = nil
        fallback = nil
        busy = nil
    }
    var canUseFallback: Bool { busy != nil && fallback != nil }
    func useFallback(_ why: TurnSample.Source = .manual) {
        guard let invoke = fallback else { return }
        cancelJob()
        invoke(why)
    }

    private func run<T: Sendable>(_ role: TurnSample.Role,
                                   work: @escaping @Sendable (Bool) async -> T,
                                   generated: @escaping (T) -> Bool,
                                   apply: @escaping @MainActor (T) -> Void) {
        guard busy == nil else { return }
        let id = game.id, revision = game.revision
        let started = ContinuousClock.now
        func start(_ enabled: Bool, override: TurnSample.Source? = nil) {
            let ticket = UUID()
            job = ticket
            busy = role
            task = Task { [weak self] in
                let answer = await work(enabled)
                guard let self, job == ticket, !Task.isCancelled else { return }
                deadline?.cancel()
                fallback = nil
                busy = nil
                task = nil
                guard game.id == id, game.revision == revision else { return }
                let source = override ?? (generated(answer) ? TurnSample.Source.model : .rules)
                samples.append(TurnSample(meeting: game.encounter.id, role: role, source: source, elapsed: started.duration(to: .now)))
                if samples.count > 200 { samples.removeFirst() }
                apply(answer)
            }
            if enabled {
                fallback = { [weak self] reason in
                    guard let self, game.id == id, game.revision == revision else { return }
                    start(false, override: reason)
                }
                deadline = Task { [weak self] in
                    try? await Task.sleep(for: .seconds(16))
                    guard let self, !Task.isCancelled, job == ticket else { return }
                    useFallback(.timeout)
                }
            }
        }
        start(!useOffline)
    }

    func guideMode(_ mode: GuideMode) {
        guard !game.final else { return }
        if busy == .guide { cancelJob() }
        update { $0.guideMode = mode }
    }
    var currentFact: Record? {
        game.guideObservations.first { $0.id == selectedFact } ?? game.guideObservations.last
    }
    var advice: Reading? {
        guard game.humanGuide, let item = currentFact else { return nil }
        return game.encounter.readings.first { $0.source == item.id && $0.revision == game.revision }
    }
    func ask() {
        guard let item = currentFact, advice == nil, let view = game.guidance(for: item.id) else { return }
        run(.guide, work: { await LocalMind.read(view, enabled: $0) }, generated: { $0?.generated == true }) { [weak self] reading in
            guard let self, let reading, game.humanGuide else { return }
            update { $0.receive(reading) }
        }
    }
    func translate() {
        let text = game.draft, tide = game.encounter.crossing
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        run(.interpreter, work: { await LocalMind.translate(text, crossing: tide, enabled: $0) }, generated: { $0.1 }) { [weak self] answer in
            guard let self, game.draft == text else { return }
            if game.signal != answer.0 && !update({ $0.signal = answer.0 }) { return }
            translated = answer.1 ? "On-device interpretation" : "Local sign dictionary"
            reviewWhenReady = true
            presentPendingReview()
        }
    }
    func transmit() {
        guard game.phase == .contact else { return }
        let sign = game.signal
        let mode = game.encounter.mode
        let mark = mode == .draw ? game.drawing : nil
        let detail = mark.flatMap { Sketch.summary($0) }
        let scene = game.scene(sign, drawing: detail)
        let caption = detail.map { "\($0) · \(scene.sent)" }
        let name = game.blank.trimmingCharacters(in: .whitespacesAndNewlines)
        guard mode != .complete || !name.isEmpty, mode != .draw || detail != nil,
              mode != .speak || !game.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        room = nil
        run(.director, work: { await LocalMind.direct(scene, enabled: $0) }, generated: { $0.generated }) { [weak self] reaction in
            guard let self else { return }
            if update({ v in
                if mode == .complete {
                    v.nickname = name
                    v.annotations.append(Annotation(leg: v.leg, observation: v.encounter.records.last?.id, text: "I named the mark “\(name)”."))
                    v.blank = ""
                }
                if mode == .speak { v.draft = "" }
                v.respond(to: sign, draft: reaction, drawing: mark, caption: caption)
            }) {
                if file.sounds { Chime.shared.play(sign == .pair ? .two : .one) }
            }
        }
    }

    func lockOrder() {
        guard let mine = game.pendingOrder, game.legal.contains(mine), let opponent = game.opponent else { return }
        room = nil
        run(.opponent, work: { await LocalMind.play(opponent, enabled: $0) }, generated: { $0.generated }) { [weak self] answer in
            guard let self, game.pendingOrder == mine else { return }
            if update({ v in
                v.sealOpponent(answer.order, considered: answer.considered, consulted: answer.consulted, generated: answer.generated)
                v.resolve(mine)
            }) {
                if file.sounds { Chime.shared.play(game.phase == .result ? .settled : .two) }
            }
        }
    }
}

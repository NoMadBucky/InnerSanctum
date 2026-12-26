import Foundation

struct SaveFile: Codable, Equatable, Sendable {
    let version: Int
    var game: Voyage
    var models: Bool
    var sounds: Bool
    init(game: Voyage = Voyage(), models: Bool = true, sounds: Bool = true) {
        self.version = 1
        self.game = game
        self.models = models
        self.sounds = sounds
    }
}

/// Measured on the caller's device. The other seat's private Guide is never
/// identified separately from the time spent waiting for a sealed order.
struct TurnSample: Equatable, Codable, Sendable {
    enum Role: String, Codable, CaseIterable, Sendable {
        case director = "Scene", opponent = "Opponent", guide = "My Guide", interpreter = "Interpreter"
        var pending: String {
            switch self {
            case .director: "Listening across the ice"
            case .opponent: "Sealing both orders"
            case .guide: "Reading the evidence"
            case .interpreter: "Preparing a sign"
            }
        }
    }
    enum Source: String, Codable, Sendable {
        case model = "Apple Intelligence"
        case rules = "Local rules"
        case manual = "Use rules tapped"
        case timeout = "Timed out"
    }
    let meeting: UUID
    let role: Role
    let source: Source
    let latency: String
    init(meeting: UUID, role: Role, source: Source, elapsed: Duration) {
        self.meeting = meeting
        self.role = role
        self.source = source
        if elapsed < .seconds(1) { latency = "<1s" }
        else if elapsed < .seconds(3) { latency = "1–3s" }
        else if elapsed < .seconds(8) { latency = "3–8s" }
        else if elapsed < .seconds(16) { latency = "8–16s" }
        else { latency = "16s or more" }
    }
    var summary: String { "\(role.rawValue) · \(source.rawValue) · \(latency)" }
}

struct Bookmark: Equatable, Codable, Sendable {
    let meeting: UUID
    let event: UUID?
    let scene: String
    let phase: Phase
    let screen: String
    let turn: Int
    let mode: Prompt
    let level: Difficulty
    let seat: People
    let generated: Bool
    let disclosed: Bool
    let build: String
    let time: Date
    let sample: TurnSample?

    init(_ v: Voyage, screen: String, build: String, sample: TurnSample? = nil) {
        meeting = v.encounter.id
        event = v.encounter.records.last?.id
        scene = v.phase == .welcome ? "Departure" : v.encounter.site
        phase = v.phase
        self.screen = screen
        turn = v.encounter.signs
        mode = v.encounter.mode
        level = v.difficulty
        seat = v.mySide
        self.sample = sample?.meeting == meeting ? sample : nil
        generated = self.sample?.source == .model
        disclosed = [.reveal, .dock, .complete].contains(v.phase)
        self.build = build
        time = Date()
    }
}

struct Feedback: Identifiable, Equatable, Codable, Sendable {
    static let tags = ["General", "Delight", "Confusing rule", "Bad inference", "Unfair result",
                       "Missed clue", "Pacing", "Accessibility", "Technical problem"]
    var id = UUID()
    var point: Bookmark
    var tag = "General"
    var text = ""
    var recording: Data?
    var revision = 1
    var edited: Date?
    var priority = false

    var canSave: Bool {
        !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || recording?.isEmpty == false
    }
    // Exports omit audio, raw evidence, identifiers for the person/device, and
    // by default all free text. The tester can preview every exported field.
    static func report(_ notes: [Self], csv: Bool, withText: Bool) -> String {
        let keys = ["note", "revision", "build", "meeting", "scene", "screen", "exchange",
                     "level", "seat", "input", "revealed", "generated", "role", "source", "wait",
                     "tag", "urgent", "text"]
        func quoted(_ value: String) -> String {
            let dangerous = value.trimmingCharacters(in: .whitespacesAndNewlines).first.map { "=+-@".contains($0) } ?? false
            return "\"" + (dangerous ? "'" : "") + value.replacingOccurrences(of: "\"", with: "\"\"") + "\""
        }
        var lines = csv ? [keys.joined(separator: ",")] : []
        for n in notes {
            let p = n.point
            let fields = [n.id.uuidString, String(n.revision), p.build, p.meeting.uuidString, p.scene, p.screen,
                          String(p.turn), p.level.rawValue, p.seat.short, p.mode.rawValue, String(p.disclosed),
                          String(p.generated), p.sample?.role.rawValue ?? "", p.sample?.source.rawValue ?? "",
                          p.sample?.latency ?? "", n.tag, String(n.priority), withText ? n.text : ""]
            if csv { lines.append(fields.map(quoted).joined(separator: ",")) }
            else {
                let entry = Dictionary(uniqueKeysWithValues: zip(keys, fields))
                if let data = try? JSONSerialization.data(withJSONObject: entry, options: [.sortedKeys]) {
                    lines.append(String(decoding: data, as: UTF8.self))
                }
            }
        }
        return lines.joined(separator: "\n") + "\n"
    }
}

/// One local writer. Persist the complete validated change before publishing it
/// to SwiftUI. There is no second window, network ledger or external document.
struct LocalArchive: Sendable {
    enum Failure: Error { case invalid }
    let directory: URL
    var saveURL: URL { directory.appendingPathComponent("Voyage-v1.plist") }
    var noteURL: URL { directory.appendingPathComponent("Private-feedback-v1.plist") }

    func prepare() throws {
        var dir = directory
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var flags = URLResourceValues()
        flags.isExcludedFromBackup = true
        try dir.setResourceValues(flags)
    }
    func load() throws -> SaveFile? {
        guard FileManager.default.fileExists(atPath: saveURL.path) else { return nil }
        let file = try PropertyListDecoder().decode(SaveFile.self, from: Data(contentsOf: saveURL))
        guard file.version == 1, file.game.valid else { throw Failure.invalid }
        return file
    }
    func loadNotes() throws -> [Feedback] {
        guard FileManager.default.fileExists(atPath: noteURL.path) else { return [] }
        let notes = try PropertyListDecoder().decode([Feedback].self, from: Data(contentsOf: noteURL))
        try validate(notes)
        return notes
    }
    func store(_ file: SaveFile) throws {
        guard file.version == 1, file.game.valid else { throw Failure.invalid }
        try write(file, at: saveURL)
    }
    func storeNotes(_ notes: [Feedback]) throws {
        try validate(notes)
        try write(notes, at: noteURL)
    }
    private func validate(_ notes: [Feedback]) throws {
        guard Set(notes.map(\.id)).count == notes.count,
              notes.allSatisfy({ $0.canSave && $0.revision > 0 && Feedback.tags.contains($0.tag) })
        else { throw Failure.invalid }
    }
    private func write(_ value: some Encodable, at url: URL) throws {
        let data = try PropertyListEncoder().encode(value)
        #if os(iOS)
        try data.write(to: url, options: [.atomic, .completeFileProtection])
        #else
        try data.write(to: url, options: [.atomic])
        #endif
    }
}

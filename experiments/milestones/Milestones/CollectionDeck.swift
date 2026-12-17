import Foundation
import TabularData

// Only the chosen theme can influence decoration. Never key artwork to a
// clue, its year, or its source collection in a mixed round.
struct CardArtwork {
    private let designs: [String]
    private var remaining: [String] = []
    private(set) var current: String

    init(theme: String, onlineTurn: Int? = nil) {
        designs = [theme, "\(theme)-1", "\(theme)-2", "\(theme)-3"]
        if let onlineTurn {
            // All displays use the same illustration, independent of the clue.
            remaining = designs
            current = remaining.remove(at: onlineTurn % designs.count)
            return
        }
        current = ""
        advance()
    }

    func openingCover(at index: Int) -> String {
        remaining.indices.contains(index - 1) ? remaining[index - 1] : current
    }

    // Keep the picked illustration through the reveal. The other designs
    // are still available for the rest of this four-card cycle.
    mutating func chooseOpening(at index: Int) {
        guard remaining.indices.contains(index - 1) else { return }
        swap(&current, &remaining[index - 1])
    }

    mutating func advance() {
        if remaining.isEmpty {
            remaining = designs.shuffled()
            if remaining.count > 1, remaining.last == current {
                remaining.swapAt(0, remaining.count - 1)
            }
        }
        current = remaining.removeLast()
    }
}

struct CollectionDeck: Identifiable, Hashable {
    static let nameLimit = 45
    let id: String
    let name: String
    var components: [Self] = []
    var isCustom: Bool { UUID(uuidString: id) != nil }
    var isMix: Bool { id.hasPrefix("mix:") }
    var style: String?
    var cover: String {
        if isCustom { return style ?? "personal" }
        return isMix ? "tiedye" : id
    }
    var packNames: String { components.map(\.name).joined(separator: " · ") }
    private var styleKey: String { "\(GameStorage.prefix).style.\(id)" }

    mutating func applyStyle(_ value: String?) {
        guard isCustom else { return }
        style = value
        UserDefaults.standard.set(value, forKey: styleKey)
    }

    static let classic = Self(id: "classic", name: "Classic Mix")
    static let government = Self(id: "apgov", name: "AP U.S. Government and Politics")
    static let themed: [Self] = [
        Self(id: "world", name: "World History"),
        Self(id: "america", name: "U.S. History"), Self(id: "packers", name: "Green Bay Packers"),
        Self(id: "court", name: "U.S. Supreme Court"), government,
        Self(id: "cinema", name: "Movie History"),
        Self(id: "synth", name: "Electronic Music & Synth History"),
        Self(id: "wisconsin", name: "Wisconsin History"),
        Self(id: "madison", name: "UW–Madison History"),
        Self(id: "badgers", name: "Badgers Sports History"),
        Self(id: "brewers", name: "Milwaukee Brewers"),
        Self(id: "bucks", name: "Milwaukee Bucks"),
        Self(id: "starlake", name: "Star Lake")
    ]
    static let allWisconsin = Self(id: "heartland", name: "All Things Wisconsin",
                                  components: themed.filter {
                                      ["wisconsin", "packers", "madison", "badgers", "brewers", "bucks"].contains($0.id)
                                  })
    static let singles = [classic] + themed
    static let library = singles + [allWisconsin]

    // Store only source IDs. Reopening a mix reads the current cards and styles.
    static func combine(_ ids: Set<String>, saved: [Self]) -> Self? {
        let packs = (singles + saved).filter { ids.contains($0.id) }
        guard packs.count == ids.count, packs.count >= 2 else { return nil }
        let id = "mix:" + ids.sorted().joined(separator: "+")
        return Self(id: id, name: "Combined · \(packs.count) packs", components: packs)
    }

    static func resolve(_ id: String, saved: [Self]) -> Self {
        if id.hasPrefix("mix:") {
            let ids = id.dropFirst(4).split(separator: "+").map(String.init)
            return combine(Set(ids), saved: saved) ?? .classic
        }
        return (library + saved).first { $0.id == id } ?? .classic
    }

    func scoresKey(_ mode: GameMode) -> String {
        self == Self.classic ? mode.scoresKey : "\(mode.scoresKey).\(id)"
    }

    private static var directory: URL {
        URL.applicationSupportDirectory.appending(path: "Collections", directoryHint: .isDirectory)
    }
    private var file: URL { Self.directory.appendingPathComponent("\(id)-\(name).csv") }

    static func saved() -> [Self] {
        let files = (try? FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)) ?? []
        return files.compactMap { url -> Self? in
            let stem = url.deletingPathExtension().lastPathComponent
            guard url.pathExtension == "csv", UUID(uuidString: String(stem.prefix(36))) != nil,
                  stem.dropFirst(36).first == "-" else { return nil }
            var deck = Self(id: String(stem.prefix(36)), name: String(stem.dropFirst(37)))
            deck.style = UserDefaults.standard.string(forKey: deck.styleKey)
            return deck
        }.sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    static func save(_ data: Data, named name: String) throws -> Self {
        let name = String(name.prefix(nameLimit))
        guard !name.contains("/"), !name.utf8.contains(0) else {
            throw DeckCSV.Problem(message: "Choose a pack name without slashes or null characters.")
        }
        let deck = Self(id: UUID().uuidString, name: name)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try data.write(to: deck.file, options: .atomic)
        return deck
    }

    func remove() throws {
        guard isCustom else { return }
        try FileManager.default.removeItem(at: file)
        UserDefaults.standard.removeObject(forKey: styleKey)
        for mode in GameMode.allCases { UserDefaults.standard.removeObject(forKey: scoresKey(mode)) }
    }

    func data(in bundle: Bundle = .main) throws -> Data {
        if isCustom { return try Data(contentsOf: file) }
        let original = self == Self.classic
        guard let url = bundle.url(forResource: original ? "events" : id,
                                   withExtension: original ? "json" : "csv")
        else { throw CocoaError(.fileNoSuchFile) }
        return try Data(contentsOf: url)
    }

    func events(mode: GameMode, in bundle: Bundle = .main) throws -> [Event] {
        if !components.isEmpty {
            return try mixedEvents(mode: mode) { try $0.events(mode: mode, in: bundle) }
        }
        if self == Self.classic { return try JSONDecoder().decode([Event].self, from: data(in: bundle)) }
        return try DeckCSV.read(data(in: bundle))
    }

    // Rank competing stories only within a year. Entries at the front override
    // the usual ordering for that year; personal milestones get first choice.
    private static let highlights: [Int: [String]] = [
        1789: ["world"], 1818: ["classic"], 1846: ["classic"], 1851: ["classic"],
        1855: ["classic"], 1866: ["classic"], 1868: ["world", "classic"],
        1895: ["classic"], 1896: ["classic"], 1903: ["classic"], 1913: ["madison"],
        1914: ["classic"], 1919: ["packers"], 1925: ["classic", "packers"],
        1926: ["classic"], 1927: ["cinema", "starlake"], 1937: ["cinema"], 1938: ["classic"],
        1939: ["cinema", "packers"], 1945: ["america"], 1950: ["wisconsin"], 1951: ["madison"],
        1954: ["court", "wisconsin"],
        1957: ["world", "classic", "packers"], 1959: ["packers"], 1960: ["classic"],
        1961: ["world", "classic", "wisconsin"], 1962: ["apgov"], 1963: ["america"], 1967: ["packers"],
        1968: ["america", "classic", "packers"], 1969: ["world", "classic", "bucks"],
        1970: ["wisconsin", "brewers"], 1971: ["court", "bucks"], 1972: ["cinema", "bucks"],
        1973: ["court", "america"], 1974: ["court", "brewers"], 1975: ["america", "cinema"],
        1976: ["classic", "brewers"], 1977: ["cinema", "badgers"], 1979: ["cinema", "bucks"],
        1980: ["classic"], 1981: ["court", "brewers"], 1982: ["cinema", "brewers"],
        1983: ["synth", "classic", "badgers"], 1985: ["classic", "bucks"], 1987: ["cinema", "brewers"],
        1988: ["bucks"], 1989: ["world", "brewers"],
        1990: ["world", "america", "classic", "badgers"], 1993: ["apgov"], 1994: ["world", "classic", "badgers"],
        1995: ["cinema", "badgers"], 1998: ["madison"], 1999: ["badgers"], 2000: ["court", "badgers"],
        2001: ["classic", "cinema", "brewers"], 2005: ["classic"], 2006: ["badgers"],
        2008: ["classic", "packers"], 2009: ["court", "badgers"], 2010: ["apgov"], 2013: ["court", "bucks"],
        2014: ["badgers"], 2015: ["court", "badgers"], 2018: ["classic", "brewers"],
        2019: ["cinema", "bucks", "badgers"], 2021: ["bucks", "badgers"],
        2024: ["court", "bucks"]
    ]
    private static let priority = ["world", "america", "court", "apgov", "cinema", "synth", "wisconsin", "packers",
                                   "badgers", "madison", "brewers", "bucks", "starlake", "classic"]

    func mixedEvents(mode: GameMode, handSize: Int = Round.guesses + 1,
                     load: (Self) throws -> [Event]) rethrows -> [Event] {
        var winners: [Int: (pack: String, card: Event, rank: Int)] = [:]
        for pack in components.sorted(by: { $0.id < $1.id }) {
            for card in try load(pack) {
                let order = (Self.highlights[card.year] ?? []) + Self.priority
                let rank = pack.isCustom ? -1 : order.firstIndex(of: pack.id) ?? order.count
                if let previous = winners[card.year], previous.rank <= rank { continue }
                winners[card.year] = (pack.id, card, rank)
            }
        }
        // Give each contributing pack a place in Standard, even alongside the
        // much larger Classic Mix. Round shuffles the resulting hand again.
        guard mode == .standard, winners.count > handSize else { return winners.values.map(\.card) }
        var represented = Set<String>()
        var hand: [Event] = [], extras: [Event] = []
        for winner in winners.values.shuffled() {
            if represented.insert(winner.pack).inserted { hand.append(winner.card) }
            else { extras.append(winner.card) }
        }
        // When more packs than slots survive, sample packs uniformly: the
        // first card drawn from a large source would otherwise have an edge.
        if hand.count > handSize { hand.shuffle() }
        return Array((hand + extras).prefix(handSize))
    }
}

enum DeckCSV {
    static let template = "Date,Milestone,Details,Source\r\n"
    static let fileSizeLimit = 1_000_000
    private static let fields = ["Date", "Milestone", "Details", "Source"]

    struct Row: Identifiable {
        let id = UUID()
        var date = ""
        var title = ""
        var details = ""
        var source = ""

        fileprivate var values: [String] { [date, title, details, source] }
        var isEmpty: Bool { values.allSatisfy { $0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } }
    }

    private static let months: [String] = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = Locale(identifier: "en_US_POSIX")
        return calendar.monthSymbols
    }()
    struct Problem: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    // Parse components directly: a bare year or month should never turn into January 1.
    private static func date(_ text: String) -> (Int, String)? {
        let bce = text.hasSuffix(" BCE")
        let approximate = text.hasPrefix("c. ")
        let parts = text.dropFirst(approximate ? 3 : 0).dropLast(bce ? 4 : 0)
            .split(separator: "-", omittingEmptySubsequences: false)
        guard (1...3).contains(parts.count), parts[0].count == 4,
              parts.allSatisfy({ $0.allSatisfy { $0.isASCII && $0.isNumber } }),
              let number = Int(parts[0]), number > 0 else { return nil }
        let year = bce ? -number : number
        let yearLabel = bce ? "\(number) BCE" : String(number)
        if parts.count == 1 { return (year, approximate ? "c. \(yearLabel)" : yearLabel) }
        guard !approximate else { return nil }
        guard parts[1].count == 2, let month = Int(parts[1]), (1...12).contains(month) else { return nil }
        let label = "\(months[month - 1]) \(yearLabel)"
        if parts.count == 2 { return (year, label) }
        let calendarYear = bce ? year + 1 : year
        let leap = calendarYear % 4 == 0 && (calendarYear % 100 != 0 || calendarYear % 400 == 0)
        let days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
        guard parts[2].count == 2, let day = Int(parts[2]), (1...days[month - 1]).contains(day) else { return nil }
        return (year, "\(day) \(label)")
    }

    static func rows(in data: Data) throws -> [Row] {
        let csv = data.starts(with: [239, 187, 191]) ? data.dropFirst(3) : data[...]
        let table = try DataFrame(csvData: Data(csv), types: Dictionary(uniqueKeysWithValues: fields.map { ($0, CSVType.string) }),
                                  options: CSVReadingOptions(nilEncodings: [""]))
        let names = Set(table.columns.map(\.name))
        guard names.isSuperset(of: ["Date", "Milestone"]) else {
            throw Problem(message: "Use Date and Milestone as column headings. Details and Source are optional.")
        }
        return table.rows.map { row in
            func field(_ key: String) -> String {
                guard names.contains(key), let text = row[key] as? String else { return "" }
                return text.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            return Row(date: field("Date"), title: field("Milestone"), details: field("Details"), source: field("Source"))
        }
    }

    static func sourceURL(_ text: String) -> URL? {
        let url = URL(string: text.trimmingCharacters(in: .whitespacesAndNewlines))
        guard ["http", "https"].contains(url?.scheme?.lowercased()), url?.host != nil else { return nil }
        return url
    }

    static func read(_ data: Data) throws -> [Event] {
        try events(in: rows(in: data), firstRow: 2)
    }

    static func makeDraft(_ rows: [Row]) throws -> Data {
        let lines = rows.map { row in
            let fields = row.values.map { value in
                let escaped = value.replacingOccurrences(of: "\"", with: "\"\"")
                return "\"\(escaped)\""
            }
            return fields.joined(separator: ",")
        }
        let data = Data((template + lines.joined(separator: "\r\n") + "\r\n").utf8)
        guard data.count <= fileSizeLimit else { throw Problem(message: "Keep the pack CSV under 1 MB.") }
        _ = try events(in: Self.rows(in: data), firstRow: 1)
        return data
    }

    private static func events(in rows: [Row], firstRow: Int) throws -> [Event] {
        var years = Set<Int>()
        var events: [Event] = []
        for (index, row) in rows.enumerated() where !row.isEmpty {
            let number = firstRow + index
            guard let (year, label) = date(row.date), !row.title.isEmpty else {
                throw Problem(message: "Row \(number) needs a milestone and a valid date: YYYY, YYYY-MM or YYYY-MM-DD. Add BCE for ancient dates.")
            }
            guard years.insert(year).inserted else {
                let repeated = year < 0 ? "\(-year) BCE" : String(year)
                throw Problem(message: "Row \(number) repeats \(repeated). Choose one milestone per year so every answer has one slot.")
            }
            let source = sourceURL(row.source)
            guard row.source.isEmpty || source != nil else {
                throw Problem(message: "Row \(number): use a web link for Source or leave it empty.")
            }
            events.append(Event(id: "csv:\(year)", year: year, date: label, title: row.title, note: row.details,
                                source: source, attribution: nil))
        }
        guard events.count > Round.guesses else {
            throw Problem(message: "Found \(events.count) milestones. Use at least \(Round.guesses + 1) different years for a starting card and ten guesses.")
        }
        return events
    }
}

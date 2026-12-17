import Foundation

struct Event: Codable, Identifiable, Equatable {
    let id: String // Stable English Wikipedia article key
    let year: Int
    let date, title, note: String
    let source: URL?
    let attribution: String?
    var article: URL { URL(string: "https://en.wikipedia.org/wiki/")!.appendingPathComponent(id) }
    var yearLabel: String {
        let label = year < 0 ? "\(-year) BCE" : String(year)
        return date.hasPrefix("c. ") ? "c. \(label)" : label
    }

    // Historical dates go directly from 1 BCE to 1 CE.
    var yearIndex: Int { year < 0 ? year + 1 : year }
}

enum DeckError: Error { case insufficientCards, duplicateYear, duplicateID }

enum GameStorage {
    // Earlier builds used the last component of the app ID for all defaults.
    static let prefix = Bundle.main.bundleIdentifier?.components(separatedBy: ".").last ?? "milestones"
    static let introDismissedKey = "\(prefix).introDismissed"
}

enum GameMode: String, CaseIterable, Codable {
    case standard = "Standard"
    case longPlay = "Long Play"

    var scoresKey: String {
        GameStorage.prefix + (self == .standard ? ".scores.v1" : ".longPlay.scores.v1")
    }
}

struct Round {
    static let guesses = 10
    static let missLimit = 3
    let mode: GameMode
    private let limitMisses: Bool
    struct Reveal: Codable, Equatable {
        let chosen, actual, yearsOutsideGap: Int
        var correct: Bool { chosen == actual }
        var gapsOff: Int { abs(chosen - actual) }
        var verdict: String {
            if correct { return "Correct!" }
            if gapsOff > 4 || yearsOutsideGap > 500 {
                return "Your time machine has been repossessed."
            }
            switch gapsOff {
            case 1: return "Almost!"
            case 2...3: return "History begs to differ."
            default: return "Did you shuffle the centuries?"
            }
        }
    }

    private var hand: [Event]
    private var openingIndices: [Int]
    var openingTitles: [String] { openingIndices.map { hand[$0].title } }
    private(set) var table: [Event] = []
    private(set) var turn = 0
    private(set) var reveal: Reveal?
    private(set) var misses = 0
    private(set) var finished = false
    var isFinalReveal: Bool {
        reveal != nil && (turn == hand.count - 1 || (limitMisses && misses == Self.missLimit))
    }
    var drawn: Event? { turn == 0 || finished ? nil : hand[turn] }
    var score: Int { max(0, table.count - 1) }

    init(deck: [Event], mode: GameMode = .standard, shuffle: Bool = true, limitMisses: Bool = true) throws {
        guard deck.count >= (mode == .standard ? Self.guesses + 1 : 2) else { throw DeckError.insufficientCards }
        guard Set(deck.map(\.year)).count == deck.count else { throw DeckError.duplicateYear }
        guard Set(deck.map(\.id)).count == deck.count else { throw DeckError.duplicateID }
        self.mode = mode
        self.limitMisses = mode == .longPlay && limitMisses
        hand = shuffle ? deck.shuffled() : deck
        // Sample independently of draw order so passing on a title doesn't
        // tell the player which cards will come up next.
        var eligible = Array(deck.indices)
        if shuffle { eligible.shuffle() }
        openingIndices = Array(eligible.prefix(3))
    }

    mutating func chooseOpening(at index: Int) {
        guard openingIndices.indices.contains(index) else { return }
        hand.swapAt(0, openingIndices[index])
        openingIndices.removeAll()
        if mode == .standard { hand = Array(hand.prefix(Self.guesses + 1)) }
        table = [hand[0]]
    }

    mutating func drawFirst() {
        guard turn == 0, !table.isEmpty else { return }
        turn = 1
    }

    mutating func place(at gap: Int) {
        guard reveal == nil, let drawn, (0...table.count).contains(gap) else { return }
        let actual = table.firstIndex { $0.year > drawn.year } ?? table.count
        // A guess is an interval, not a year. Measure to its nearest crossed boundary.
        let yearsOutside: Int
        if gap < actual { yearsOutside = drawn.yearIndex - table[gap].yearIndex }
        else if gap > actual { yearsOutside = table[gap - 1].yearIndex - drawn.yearIndex }
        else { yearsOutside = 0 }
        reveal = Reveal(chosen: gap, actual: actual, yearsOutsideGap: yearsOutside)
        if gap == actual { table.insert(drawn, at: gap) } else { misses += 1 }
    }

    mutating func advance() {
        guard reveal != nil else { return }
        finished = isFinalReveal
        reveal = nil
        turn += 1
    }
}

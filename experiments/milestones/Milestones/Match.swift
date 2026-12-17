import Foundation

enum GameCode {
    // Accept spoken or pasted codes with spaces or hyphens, in any case.
    static func normalize(_ input: String) -> String? {
        let words = input.lowercased().split { $0.isWhitespace || $0 == "-" || $0 == "–" || $0 == "—" }
        guard words.count == 3, Set(words).count == 3,
              words.allSatisfy({ (3...5).contains($0.count) && $0.allSatisfy { $0.isASCII && $0.isLetter } })
        else { return nil }
        return words.joined(separator: " ")
    }
}

// Only the public board crosses the wire. Each seat's Round includes
// every future answer and stays on the server.
struct Match {
    static let playerCounts = 2...4
    static let handoffSeconds: Int64 = 5

    struct Settings: Codable {
        let mode: GameMode
        let collectionID: String

        // Never treat a guest-supplied string as a filename or a personal pack.
        var collection: CollectionDeck? {
            let pack = CollectionDeck.resolve(collectionID, saved: [])
            return pack.id == collectionID ? pack : nil
        }
    }

    struct Lobby: Codable {
        let settings: Settings
        let names: [String]
        let disconnected: [Int]
        var valid: Bool {
            (1...playerCounts.upperBound).contains(names.count) && settings.collection != nil
                && disconnected.allSatisfy(names.indices.contains)
        }
        var ready: Bool { playerCounts.contains(names.count) && disconnected.isEmpty }
    }

    struct Player: Codable {
        let name: String
        let table: [Event]
        let attempts: Int
        var score: Int { max(0, table.count - 1) }
    }

    struct Clue: Codable {
        let id: UUID
        let title: String
    }

    struct Board: Codable {
        let players: [Player]
        let settings: Settings
        let rotationLimit: Int
        let endVotes: Set<Int>
        let turnID: Int
        let openingTitles: [String]
        let clue: Clue?
        let answer: Event?
        let reveal: Round.Reveal?
        var gap: Int
        // Seat → gap on the timeline before placement. Omit to disable Guess Along.
        let observerGuesses: [Int: Int]?

        var active: Int { turnID % players.count }
        var next: Int { (active + 1) % players.count }
        var rotation: Int { turnID / players.count + 1 }
        var turn: Int { openingTitles.isEmpty ? rotation : 0 }
        var mode: GameMode { settings.mode }
        var table: [Event] { players[active].table }
        var finalRotation: Bool { rotation == rotationLimit || endVotes.count == players.count }
        var isFinalReveal: Bool { next == 0 && finalRotation && reveal != nil }
        var needsHandoff: Bool { reveal != nil && !isFinalReveal }
        var standings: [Int] {
            players.indices.sorted { players[$0].table.count > players[$1].table.count }
        }
        func observers(at index: Int) -> [Int] {
            players.indices.filter { observerGuesses?[$0] == index }
        }

        func allows(_ action: Action, from seat: Int) -> Bool {
            guard players.indices.contains(seat) else { return false }
            switch action {
            case .choose(let index):
                return seat == active && openingTitles.indices.contains(index)
            case .preview(let index), .place(let index):
                return seat == active && clue != nil && (0...table.count).contains(index)
            case .guess(let index):
                guard let observerGuesses, observerGuesses[seat] == nil else { return false }
                return seat != active && clue != nil && (0...table.count).contains(index)
            case .endVote(let agree):
                return mode == .longPlay && !finalRotation && endVotes.contains(seat) != agree
            }
        }

        // Validate indices before using a snapshot from a configured server.
        var valid: Bool {
            guard playerCounts.contains(players.count), settings.collection != nil,
                  rotationLimit >= 2, rotationLimit < Int.max / players.count,
                  (0..<(rotationLimit * players.count)).contains(turnID),
                  endVotes.isSubset(of: players.indices),
                  mode == .longPlay || (endVotes.isEmpty && rotationLimit == Round.guesses) else { return false }
            for (index, player) in players.enumerated() {
                let played = index < active || (index == active && reveal != nil)
                guard player.attempts == rotation - (played ? 0 : 1),
                      player.table.count <= player.attempts + 1 else { return false }
            }
            let count = table.count - (reveal?.correct == true ? 1 : 0)
            guard count >= 0, (0...count).contains(gap) else { return false }
            for (seat, guess) in observerGuesses ?? [:] {
                guard players.indices.contains(seat), seat != active, count > 0,
                      (0...count).contains(guess) else { return false }
            }
            if let reveal {
                return count > 0 && answer != nil && clue == nil && openingTitles.isEmpty
                    && (0...count).contains(reveal.actual) && reveal.chosen == gap
            }
            return answer == nil && (table.isEmpty
                ? openingTitles.count == 3 && clue == nil
                : openingTitles.isEmpty && clue != nil)
        }
    }

    enum Action: Codable {
        case choose(index: Int)
        case preview(gap: Int)
        case guess(gap: Int)
        case place(gap: Int)
        case endVote(agree: Bool)
    }

    private let names: [String]
    private let settings: Settings
    private let rotationLimit: Int
    private var endVotes = Set<Int>()
    private var rounds: [Round]
    private var turnID = 0
    private var clueID = UUID()
    private var gap = 0
    private var observerGuesses: [Int: Int] = [:]

    enum SetupError: Error { case invalidRoster, invalidCollection }

    init(names: [String], settings: Settings, deck: [Event], shuffle: Bool = true) throws {
        guard Self.playerCounts.contains(names.count),
              Set(names.map { $0.lowercased() }).count == names.count else { throw SetupError.invalidRoster }
        guard settings.collection != nil else { throw SetupError.invalidCollection }
        // Reserve an equal hand for every seat, leaving any incomplete
        // rotation out of the deal. Each hand must offer three openers.
        let size = settings.mode == .standard ? Round.guesses + 1 : deck.count / names.count
        guard size >= 3, deck.count >= names.count * size else { throw DeckError.insufficientCards }
        guard Set(deck.map(\.year)).count == deck.count else { throw DeckError.duplicateYear }
        guard Set(deck.map(\.id)).count == deck.count else { throw DeckError.duplicateID }
        let cards = shuffle ? deck.shuffled() : deck
        self.names = names
        self.settings = settings
        rotationLimit = size - 1
        rounds = try names.indices.map { index in
            let start = size * index
            return try Round(deck: Array(cards[start..<(start + size)]), mode: settings.mode,
                             shuffle: shuffle, limitMisses: false)
        }
    }

    var board: Board {
        let round = rounds[turnID % rounds.count]
        let players = zip(names, rounds).map { name, hand in
            Player(name: name, table: hand.table, attempts: hand.score + hand.misses)
        }
        let hidden = round.reveal == nil
        return Board(players: players, settings: settings, rotationLimit: rotationLimit, endVotes: endVotes,
                     turnID: turnID, openingTitles: round.openingTitles,
                     clue: hidden ? round.drawn.map { Clue(id: clueID, title: $0.title) } : nil,
                     answer: hidden ? nil : round.drawn, reveal: round.reveal, gap: gap,
                     observerGuesses: observerGuesses)
    }

    // Only previews are replaceable. A spectator's guess never changes the
    // active marker, grades the card or holds up the turn.
    mutating func apply(_ action: Action, seat: Int, turn: Int) -> Bool {
        guard turnID == turn, board.allows(action, from: seat) else { return false }
        switch action {
        case .choose(let index):
            rounds[seat].chooseOpening(at: index)
            rounds[seat].drawFirst()
        case .guess(let index):
            observerGuesses[seat] = index
        case .endVote(let agree):
            if agree { endVotes.insert(seat) } else { endVotes.remove(seat) }
        case .preview(let index), .place(let index):
            gap = index
            if case .place = action { rounds[seat].place(at: index) }
        }
        return true
    }

    // Handoff belongs to the server clock, never to a guest's device.
    mutating func advance(after turn: Int) -> Bool {
        guard turn == turnID, board.needsHandoff else { return false }
        rounds[turnID % rounds.count].advance()
        turnID += 1
        if turnID.isMultiple(of: rounds.count) { endVotes.removeAll() }
        clueID = UUID()
        gap = 0
        observerGuesses.removeAll()
        return true
    }
}

enum RoomRequest: Codable {
    case createLobby(name: String, settings: Match.Settings)
    case joinLobby(name: String, code: String)
    case resume(code: String, key: UUID)
    case start(roster: [String])
    case play(turn: Int, action: Match.Action)
    case chat(text: String)
    case leave
}

enum RoomUpdate: Codable {
    case seat(code: String, index: Int, key: UUID)
    case lobby(room: Match.Lobby)
    case state(board: Match.Board, disconnected: [Int], handoffMilliseconds: Int64?)
    case preview(turn: Int, gap: Int)
    case chat(seat: Int, text: String)
    case closed(reason: String)
}

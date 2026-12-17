import Foundation

// Two independent Standard hands. Only Board crosses the wire; a Round
// includes every answer, even when nothing has been placed yet.
struct Match {
    struct Player: Codable {
        let name: String
        let table: [Event]
        let attempts: Int
    }

    struct Clue: Codable {
        let id: UUID
        let title: String
    }

    struct Board: Codable {
        let players: [Player]
        let turnID: Int
        let openingTitles: [String]
        let clue: Clue?
        let answer: Event?
        let reveal: Round.Reveal?
        var gap: Int
        // Seat → gap on the timeline before placement. Older servers omit
        // this field, so their clients can still watch without sending guesses.
        let observerGuesses: [Int: Int]?

        var active: Int { turnID % 2 }
        var turn: Int { openingTitles.isEmpty ? turnID / 2 + 1 : 0 }
        var table: [Event] { players[active].table }
        var isFinalReveal: Bool { turnID == Round.guesses * 2 - 1 && reveal != nil }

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
            case .pass:
                return seat == active && reveal != nil && !isFinalReveal
            }
        }

        // Validate indices before using a snapshot from a configured server.
        var valid: Bool {
            guard players.count == 2, (0..<(Round.guesses * 2)).contains(turnID),
                  players.allSatisfy({ (0...Round.guesses).contains($0.attempts) && $0.table.count <= $0.attempts + 1 })
            else { return false }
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
        case pass
    }

    private let names: [String]
    private var rounds: [Round]
    private var turnID = 0
    private var clueID = UUID()
    private var gap = 0
    private var observerGuesses: [Int: Int] = [:]

    init(host: String, guest: String, deck: [Event], shuffle: Bool = true) throws {
        let size = Round.guesses + 1
        guard deck.count >= 2 * size else { throw DeckError.insufficientCards }
        let cards = shuffle ? deck.shuffled() : deck
        names = [host, guest]
        rounds = try [0, size].map { start in
            try Round(deck: Array(cards[start..<(start + size)]), shuffle: shuffle)
        }
    }

    var board: Board {
        let round = rounds[turnID % 2]
        let players = zip(names, rounds).map { name, hand in
            Player(name: name, table: hand.table, attempts: hand.score + hand.misses)
        }
        let hidden = round.reveal == nil
        return Board(players: players, turnID: turnID, openingTitles: round.openingTitles,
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
        case .preview(let index), .place(let index):
            gap = index
            if case .place = action { rounds[seat].place(at: index) }
        case .pass:
            rounds[seat].advance()
            turnID += 1
            clueID = UUID()
            gap = 0
            observerGuesses.removeAll()
        }
        return true
    }
}

enum RoomRequest: Codable {
    case create(name: String)
    case join(name: String, code: String)
    case resume(code: String, key: UUID)
    case play(turn: Int, action: Match.Action)
    case chat(text: String)
    case leave
}

enum RoomUpdate: Codable {
    case seat(code: String, index: Int, key: UUID)
    case state(board: Match.Board, bothConnected: Bool)
    case preview(turn: Int, gap: Int)
    case chat(seat: Int, text: String)
    case closed(reason: String)
}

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

        var active: Int { turnID % 2 }
        var turn: Int { openingTitles.isEmpty ? turnID / 2 + 1 : 0 }
        var table: [Event] { players[active].table }
        var isFinalReveal: Bool { turnID == Round.guesses * 2 - 1 && reveal != nil }

        // Validate indices before using a snapshot from a configured server.
        var valid: Bool {
            guard players.count == 2, (0..<(Round.guesses * 2)).contains(turnID),
                  players.allSatisfy({ (0...Round.guesses).contains($0.attempts) && $0.table.count <= $0.attempts + 1 }),
                  (0...table.count).contains(gap) else { return false }
            if let reveal {
                let count = table.count - (reveal.correct ? 1 : 0)
                return count > 0 && answer != nil && clue == nil && openingTitles.isEmpty
                    && (0...count).contains(reveal.actual) && reveal.chosen == gap && gap <= count
            }
            return answer == nil && (table.isEmpty
                ? openingTitles.count == 3 && clue == nil
                : openingTitles.isEmpty && clue != nil)
        }
    }

    enum Action: Codable {
        case choose(index: Int)
        case preview(gap: Int)
        case place(gap: Int)
        case pass
    }

    private let names: [String]
    private var rounds: [Round]
    private var turnID = 0
    private var clueID = UUID()
    private var gap = 0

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
                     answer: hidden ? nil : round.drawn, reveal: round.reveal, gap: gap)
    }

    // (turnID, action) uniquely identifies each one-shot transition. A
    // preview is replaceable and never supplies the gap for a confirmation.
    mutating func apply(_ action: Action, seat: Int, turn: Int) -> Bool {
        guard turnID == turn, seat == turnID % 2 else { return false }
        let round = rounds[seat]
        switch action {
        case .choose(let index):
            guard round.openingTitles.indices.contains(index) else { return false }
            rounds[seat].chooseOpening(at: index)
            rounds[seat].drawFirst()
        case .preview(let index), .place(let index):
            guard round.drawn != nil, round.reveal == nil,
                  (0...round.table.count).contains(index) else { return false }
            gap = index
            if case .place = action { rounds[seat].place(at: index) }
        case .pass:
            guard round.reveal != nil, turnID < Round.guesses * 2 - 1 else { return false }
            rounds[seat].advance()
            turnID += 1
            clueID = UUID()
            gap = 0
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

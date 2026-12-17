import Foundation

// Run against the actual bundle input, independently of the simulator.
let clock = ContinuousClock()
let start = clock.now
let bytes = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
let deck = try JSONDecoder().decode([Event].self, from: bytes)
let collectionFolder = URL(fileURLWithPath: CommandLine.arguments[1])
    .deletingLastPathComponent().appendingPathComponent("Collections")
let targetPerPack = 52
var totalTowardTarget = 0
let assets = collectionFolder.deletingLastPathComponent().appendingPathComponent("Assets.xcassets")
let combine = CollectionDeck.combine(["classic", "starlake"], saved: [])!
let importedPack = CollectionDeck(id: UUID().uuidString, name: "Imported pack")
precondition(importedPack.cover == "personal")
for theme in [CollectionDeck.classic.cover, importedPack.cover, combine.cover] {
    for choice in 0..<3 {
        var artwork = CardArtwork(theme: theme)
        let covers = (0..<3).map { artwork.openingCover(at: $0) }
        precondition(Set(covers).count == 3)
        artwork.chooseOpening(at: choice)
        precondition(artwork.current == covers[choice])
        var cycle = Set([artwork.current])
        for _ in 1..<4 {
            artwork.advance()
            cycle.insert(artwork.current)
        }
        precondition(cycle.count == 4)
    }
}
for pack in CollectionDeck.library + [combine, importedPack] {
    var artwork = CardArtwork(theme: pack.cover)
    var previous: String?
    for _ in 0..<10 {
        var designs = Set<String>()
        for _ in 0..<4 {
            let name = artwork.current
            let unique = designs.insert(name).inserted
            precondition(name != previous && unique)
            precondition(FileManager.default.fileExists(atPath: assets.appendingPathComponent("\(name).imageset/\(name).jpg").path))
            previous = name
            artwork.advance()
        }
        precondition(designs.contains(pack.cover))
    }
}
var inputs = ["classic": deck]
for pack in CollectionDeck.themed {
    let file = collectionFolder.appendingPathComponent("\(pack.id).csv")
    let cards = try DeckCSV.read(Data(contentsOf: file))
    inputs[pack.id] = cards
    _ = try Round(deck: cards)
    precondition(cards.count >= targetPerPack, "\(pack.name) needs at least \(targetPerPack) distinct years")
    precondition(cards.allSatisfy { $0.source?.host != nil && !$0.note.isEmpty })
    precondition(pack.scoresKey(.standard) != GameMode.standard.scoresKey)
    totalTowardTarget += min(cards.count, targetPerPack)
    print("\(pack.name): \(cards.count)/\(targetPerPack) source-linked cards")
}
print("Themed pack progress: \(totalTowardTarget)/\(targetPerPack * CollectionDeck.themed.count)")
// A pick is final, free, and separate from the first scored draw. Any of
// the three can start the timeline, even in a minimum-size imported hand.
for mode in GameMode.allCases {
    for choice in 0..<3 {
        let cards = Array(deck.prefix(Round.guesses + 1))
        var game = try Round(deck: cards, mode: mode, shuffle: false)
        game.drawFirst()
        game.chooseOpening(at: -1)
        game.chooseOpening(at: 3)
        game.place(at: 0)
        precondition(game.openingTitles == cards.prefix(3).map(\.title))
        precondition(game.table.isEmpty && game.score == 0 && game.drawn == nil && game.reveal == nil)
        game.chooseOpening(at: choice)
        game.chooseOpening(at: (choice + 1) % 3)
        game.place(at: 0)
        precondition(game.openingTitles.isEmpty && game.table == [cards[choice]])
        precondition(game.turn == 0 && game.drawn == nil && game.reveal == nil && game.score == 0 && game.misses == 0)
        game.drawFirst()
        var remaining = Set(cards.map(\.id).filter { $0 != cards[choice].id })
        while let guess = game.drawn {
            precondition(remaining.remove(guess.id) != nil)
            game.place(at: game.table.filter { $0.year < guess.year }.count)
            game.advance()
        }
        precondition(remaining.isEmpty && game.finished && game.score == Round.guesses)
    }
}
print("Validated all three free choices, artwork, and the ten remaining guesses in both modes.")

let music = inputs["synth"]!
let loff = music.first { $0.source?.absoluteString == "https://derrickwoods.bandcamp.com/track/loff" }!
precondition(loff.date == "23 December 2019" && loff.title.contains("Derrick Woods"))
var synth = try Round(deck: [loff] + music.filter { $0 != loff }, shuffle: false)
synth.chooseOpening(at: 0)
precondition(synth.table == [loff])
var shortSet = try Round(deck: music, shuffle: false)
shortSet.chooseOpening(at: 0)
shortSet.drawFirst()
for card in music.dropFirst().prefix(Round.guesses) {
    precondition(shortSet.drawn == card)
    shortSet.place(at: 0)
    shortSet.advance()
}
precondition(shortSet.finished)
var concert = try Round(deck: music, mode: .longPlay, shuffle: false)
concert.chooseOpening(at: 0)
concert.drawFirst()
for card in music.dropFirst() {
    precondition(concert.drawn == card)
    concert.place(at: concert.table.filter { $0.year < card.year }.count)
    concert.advance()
}
precondition(concert.finished && concert.score == music.count - 1)
print("Validated the Electronic Music deck in Standard and Long Play.")
// Every government card must be reachable from exactly one of the five unit lists.
let government = inputs[CollectionDeck.government.id]!
let units = (1...5).map { number in government.filter { $0.note.hasPrefix("AP \(number).") } }
precondition(units.allSatisfy { !$0.isEmpty } && units.joined().count == government.count)
let civics = CollectionDeck.combine(["apgov", "america", "court"], saved: [])!
let musicMix = CollectionDeck.combine(["synth", "cinema"], saved: [])!
let wisconsin = CollectionDeck.allWisconsin
precondition(Set(wisconsin.components.map(\.id)) == ["wisconsin", "packers", "madison", "badgers", "brewers", "bucks"])
precondition(CollectionDeck.combine(["classic"], saved: []) == nil)
precondition(CollectionDeck.resolve(combine.id, saved: []) == combine && combine.cover == "tiedye")
precondition(CollectionDeck.resolve("mix:classic+missing", saved: []) == .classic)
let everything = CollectionDeck.combine(Set(inputs.keys), saved: [])!
precondition(combine.scoresKey(.standard) != everything.scoresKey(.standard))
for mix in [wisconsin, combine, civics, musicMix, everything] {
    let sources = mix.components.map { inputs[$0.id]! }
    let full = mix.mixedEvents(mode: .longPlay) { inputs[$0.id]! }
    _ = try Round(deck: full, mode: .longPlay)
    precondition(Set(full.map(\.year)) == Set(sources.joined().map(\.year)))
    let hand = mix.mixedEvents(mode: .standard) { inputs[$0.id]! }
    _ = try Round(deck: hand)
    precondition(hand.count == Round.guesses + 1 && hand.allSatisfy(full.contains))
    let represented = sources.filter { source in hand.contains(where: source.contains) }
    precondition(represented.count == min(hand.count, sources.count))
    if mix == musicMix || mix == everything {
        precondition(full.first { $0.year == 2019 }?.title == "Parasite opens in South Korea")
        precondition(full.first { $0.year == 1983 }?.title.contains("MIDI") == true)
    }
    if mix == wisconsin {
        precondition(full.first { $0.year == 1848 }?.title == "Wisconsin becomes a state")
        precondition(full.first { $0.year == 1967 }?.title == "The Packers win the first Super Bowl")
        precondition(full.first { $0.year == 1982 }?.date == "10 October 1982")
        precondition(full.first { $0.year == 2021 }?.date == "20 July 2021")
        let handoff = full.first { $0.year == 2008 }
        precondition(handoff?.date == "8 September 2008" && handoff?.note.contains("January 20, 2008") == true)
    }
    print("\(mix.name): \(full.count) distinct years")
}
let csv = "\u{feff}Date,Milestone\r\n1848,\"Madison, Wisconsin\"\r\n1924-04,Hospital\r\n"
    + (2000...2008).map { "\($0)-01-15,Event \($0)\r\n" }.joined()
let imported = try DeckCSV.read(Data(csv.utf8))
precondition(imported[0].title == "Madison, Wisconsin" && imported[0].date == "1848")
precondition(imported[1].date == "April 1924" && imported[2].date == "15 January 2000")
let ancient = try DeckCSV.read(Data((csv + "c. 2560 BCE,Pyramid\n0044-03-15 BCE,Caesar\n0044,CE\n").utf8))
precondition(ancient.suffix(3).map(\.year) == [-2560, -44, 44])
precondition(ancient.suffix(3).map(\.yearLabel) == ["c. 2560 BCE", "44 BCE", "44"])
precondition(ancient.dropLast().last?.date == "15 March 44 BCE")
var draft = try DeckCSV.rows(in: Data((csv + "c. 2560 BCE,Pyramid\n0044-03-15 BCE,Caesar\n").utf8))
draft[0].title = "Madison, then “Madison”"
draft[0].details = "First line, with a comma.\nA second line with \"quotes\"."
draft[0].source = "https://example.com/history"
let authored = try DeckCSV.read(DeckCSV.makeDraft(draft))
precondition(authored[0].title == draft[0].title)
precondition(authored[0].note == draft[0].details && authored[0].source?.absoluteString == draft[0].source)
precondition(authored.suffix(2).map(\.date) == ["c. 2560 BCE", "15 March 44 BCE"])
draft.append(DeckCSV.Row(date: "1848", title: "Same year"))
do {
    _ = try DeckCSV.makeDraft(draft)
    fatalError("Saved a duplicate year in an authored pack")
} catch let error as DeckCSV.Problem {
    precondition(error.message.hasPrefix("Row \(draft.count) repeats 1848"))
}
for line in ["1848-06-01,Repeated", "1900-02-29,Invalid", "1911-04-31,Invalid", "1934,",
             "0000 BCE,Invalid", "0000,Invalid", "c. 0044 BCE,First\n0044 BCE,Repeated"] {
    do {
        _ = try DeckCSV.read(Data((csv + line).utf8))
        fatalError("Accepted \(line)")
    } catch is DeckCSV.Problem {}
}
precondition(CollectionDeck.classic.scoresKey(.standard) == GameMode.standard.scoresKey)
_ = try Round(deck: deck)
print("Read \(bytes.count) bytes, decoded \(deck.count) events and dealt a round in \(start.duration(to: clock.now)).")
let sorted = deck.sorted { $0.year < $1.year }
var round = try Round(deck: Array(sorted[1...10]) + [sorted[0]], shuffle: false)
round.chooseOpening(at: 0)
round.drawFirst()
for turn in 1...9 {
    round.place(at: round.table.count)
    round.place(at: 0)
    precondition(round.score == turn && round.table.count == turn + 1)
    round.advance()
}
round.place(at: 10)
precondition(round.reveal?.chosen == 10 && round.reveal?.actual == 0)
precondition(round.score == 9 && !round.finished && round.table.count == 10)
round.advance()
precondition(round.finished && round.drawn == nil)
var perfect = try Round(deck: deck)
let favorite = perfect.openingTitles[2]
perfect.chooseOpening(at: 2)
precondition(perfect.table.first?.title == favorite)
perfect.drawFirst()
var seen = Set([perfect.table[0].id])
while let card = perfect.drawn {
    precondition(seen.insert(card.id).inserted)
    perfect.place(at: perfect.table.filter { $0.year < card.year }.count)
    precondition(perfect.table.map(\.year) == perfect.table.map(\.year).sorted())
    perfect.advance()
}
precondition(perfect.score == 10 && seen.count == 11)
do {
    _ = try Round(deck: deck + [deck[0]])
    fatalError("Duplicate year accepted")
} catch DeckError.duplicateYear {}
print("Validated \(deck.count) cards, perfect round, and final opposite-end miss.")

var long = try Round(deck: sorted, mode: .longPlay, shuffle: false)
long.chooseOpening(at: 0)
long.drawFirst()
for guess in 1...15 {
    let miss = [1, 8, 15].contains(guess)
    long.place(at: miss ? 0 : long.table.count)
    precondition(long.isFinalReveal == (guess == 15))
    long.place(at: 0) // A second tap cannot spend another miss.
    precondition(!long.finished && long.drawn != nil)
    long.advance()
}
precondition(long.finished && long.drawn == nil && long.score == 12 && long.misses == 3)

var marathon = try Round(deck: deck, mode: .longPlay)
marathon.chooseOpening(at: 1)
marathon.drawFirst()
var dealt = Set([marathon.table[0].id])
while let card = marathon.drawn {
    precondition(dealt.insert(card.id).inserted)
    marathon.place(at: marathon.table.filter { $0.year < card.year }.count)
    precondition(marathon.isFinalReveal == (dealt.count == deck.count))
    marathon.advance()
}
precondition(dealt.count == deck.count && marathon.score == deck.count - 1 && marathon.misses == 0)
print("Validated Long Play beyond ten guesses, third miss, and full-deck exhaustion.")

precondition(GameCode.normalize("  Lake   BLUE-Owl\n") == "lake blue owl")
precondition(GameCode.normalize("Cedar – Mint  Peach") == "cedar mint peach")
for invalid in ["", "A2CDEF89", "lake cat", "red fox dog owl", "fly fly day", "ice age2 star", "sky summer sea"] {
    precondition(GameCode.normalize(invalid) == nil)
}

// A known deal: each player's guesses are later than all their table cards.
// Both seats can guess on the same clue; only the active seat can place it.
let standard = Match.Settings(mode: .standard, collectionID: "classic")
var match = try Match(names: ["A", "B"], settings: standard, deck: sorted, shuffle: false)
var played = Set<String>()
for turn in 0..<(2 * Round.guesses) {
    let seat = turn % 2
    let observer = 1 - seat
    precondition(match.board.active == seat && match.board.valid)
    precondition(match.board.observerGuesses == [:])
    if turn < 2 {
        precondition(match.board.openingTitles.count == 3 && match.board.table.isEmpty)
        precondition(!match.apply(.guess(gap: 0), seat: observer, turn: turn))
        precondition(!match.apply(.choose(index: 0), seat: observer, turn: turn))
        precondition(match.apply(.choose(index: 0), seat: seat, turn: turn))
        precondition(!match.apply(.choose(index: 1), seat: seat, turn: turn))
        precondition(played.insert(match.board.table[0].id).inserted)
    }
    let count = match.board.table.count
    precondition(match.board.players[seat].attempts == turn / 2)
    precondition(!match.apply(.place(gap: 0), seat: observer, turn: turn))
    precondition(!match.apply(.place(gap: count + 1), seat: seat, turn: turn))
    precondition(!match.advance(after: turn))
    precondition(match.apply(.preview(gap: count), seat: seat, turn: turn))
    let publicBoard = match.board
    precondition(publicBoard.valid && publicBoard.gap == count && publicBoard.answer == nil)
    let json = try JSONSerialization.jsonObject(with: JSONEncoder().encode(publicBoard)) as! [String: Any]
    let clue = json["clue"] as! [String: Any]
    precondition(Set(clue.keys) == ["id", "title"] && UUID(uuidString: clue["id"] as! String) != nil)
    precondition(!match.apply(.guess(gap: 0), seat: seat, turn: turn))
    precondition(!match.apply(.guess(gap: 0), seat: 2, turn: turn))
    precondition(!match.apply(.guess(gap: 0), seat: observer, turn: turn - 1))
    precondition(!match.apply(.guess(gap: -1), seat: observer, turn: turn))
    precondition(!match.apply(.guess(gap: count + 1), seat: observer, turn: turn))
    precondition(!match.apply(.preview(gap: 0), seat: observer, turn: turn))
    if turn == 0 {
        var legacy = json
        legacy.removeValue(forKey: "observerGuesses")
        let old = try JSONDecoder().decode(Match.Board.self, from: JSONSerialization.data(withJSONObject: legacy))
        precondition(old.valid && !old.allows(.guess(gap: 0), from: observer))
    }
    // Include both end gaps, an interior guess, and a turn with no guess.
    let guess = seat == 0 ? count - 1 : count
    if turn != 3 {
        precondition(match.apply(.guess(gap: guess), seat: observer, turn: turn))
        precondition(!match.apply(.guess(gap: 0), seat: observer, turn: turn))
        let shared = try JSONDecoder().decode(Match.Board.self, from: JSONEncoder().encode(match.board))
        precondition(shared.valid && shared.observerGuesses == [observer: guess])
        precondition(shared.gap == count && shared.clue?.id == publicBoard.clue?.id && shared.answer == nil)
        precondition(shared.players.map(\.attempts) == publicBoard.players.map(\.attempts))
        precondition(shared.players.map(\.table) == publicBoard.players.map(\.table))
        precondition(match.apply(.preview(gap: 0), seat: seat, turn: turn))
    }
    // A places correctly at the end. B misses at the beginning.
    let chosen = seat == 0 ? count : 0
    precondition(match.apply(.place(gap: chosen), seat: seat, turn: turn))
    precondition(!match.apply(.place(gap: count), seat: seat, turn: turn))
    precondition(!match.apply(.preview(gap: 0), seat: seat, turn: turn))
    precondition(!match.apply(.guess(gap: 0), seat: observer, turn: turn))
    precondition(!match.advance(after: turn - 1))
    let result = match.board
    precondition(result.valid && result.reveal?.actual == count && result.gap == chosen)
    precondition(result.observerGuesses == (turn == 3 ? [:] : [observer: guess]))
    if turn == 0 {
        // A correct placement creates a new gap that didn't exist when B guessed.
        var malformed = try JSONSerialization.jsonObject(with: JSONEncoder().encode(result)) as! [String: Any]
        malformed["observerGuesses"] = [String(observer): count + 1]
        let invalid = try JSONDecoder().decode(Match.Board.self, from: JSONSerialization.data(withJSONObject: malformed))
        precondition(!invalid.valid)
    }
    precondition(result.clue == nil && result.answer?.title == publicBoard.clue?.title)
    precondition(played.insert(result.answer!.id).inserted)
    precondition(result.players[seat].attempts == turn / 2 + 1)
    if turn == 1 { precondition(result.players.map(\.table.count) == [2, 1]) }
    if !result.isFinalReveal { precondition(match.advance(after: turn)) }
    precondition(!match.advance(after: turn))
}
precondition(match.board.isFinalReveal && match.board.players.map(\.attempts) == [10, 10])
precondition(match.board.players.map(\.table.count) == [11, 1] && played.count == 22)
print("Validated two guests, unscored observer guesses, private answers, previews, retries and twenty turns.")

let roster = ["Ada", "Ben", "Cam", "Dee"]
for invalid in [[], ["Ada"], ["Ada", "ada"], roster + ["Eli"]] {
    do {
        _ = try Match(names: invalid, settings: standard, deck: deck)
        fatalError("Accepted an invalid roster")
    } catch Match.SetupError.invalidRoster {}
}
for invalid in ["../classic", importedPack.id, "mix:classic+missing", "mix:classic+classic"] {
    precondition(Match.Settings(mode: .standard, collectionID: invalid).collection == nil)
}
do {
    _ = try Match(names: roster, settings: standard, deck: Array(deck.prefix(43)))
    fatalError("Accepted too few cards for four players")
} catch DeckError.insufficientCards {}
for pack in CollectionDeck.library + [musicMix, everything] {
    let groupDeck = inputs[pack.id] ?? pack.mixedEvents(mode: .standard, handSize: 44) { inputs[$0.id]! }
    let setup = Match.Settings(mode: .standard, collectionID: pack.id)
    let group = try Match(names: roster, settings: setup, deck: groupDeck)
    precondition(group.board.valid && group.board.settings.collection == pack)
    if !pack.components.isEmpty { precondition(groupDeck.count == 44) }
}

// Play every seat with a known deal. Repeated misses never end online Long Play.
// The incomplete final rotation (two surplus cards) must not be started.
func rotationCheck(count: Int, mode: GameMode, stopAt: Int? = nil) throws {
    let limit = mode == .standard ? 10 : 13
    let pool = Array(sorted.prefix((limit + 1) * count + 2))
    var game = try Match(names: Array(roster.prefix(count)), settings: .init(mode: mode, collectionID: "classic"),
                         deck: pool, shuffle: false)
    let total = (stopAt ?? limit) * count
    var seen = Set<Int>()
    for turn in 0..<total {
        let seat = turn % count
        let rotation = turn / count + 1
        let start = game.board
        precondition(start.valid && start.turnID == turn && start.active == seat && start.rotation == rotation)
        precondition(start.next == (seat + 1) % count && start.rotationLimit == limit)
        precondition(start.observerGuesses == [:])
        if seat == 0 { precondition(start.endVotes.isEmpty) }
        if mode == .standard || rotation == limit {
            precondition(!game.apply(.endVote(agree: true), seat: seat, turn: turn))
        } else if rotation == stopAt && seat == 1 {
            for voter in 0..<count { precondition(game.apply(.endVote(agree: true), seat: voter, turn: turn)) }
            precondition(game.board.finalRotation && !game.apply(.endVote(agree: false), seat: 2, turn: turn))
        } else if rotation == 1 && seat == 0 {
            precondition(game.apply(.endVote(agree: true), seat: 1, turn: turn))
            precondition(!game.apply(.endVote(agree: true), seat: 1, turn: turn))
            precondition(game.apply(.endVote(agree: false), seat: 1, turn: turn))
            precondition(game.apply(.endVote(agree: true), seat: 0, turn: turn))
        }
        if rotation == 1 {
            precondition(game.apply(.choose(index: 0), seat: seat, turn: turn))
            precondition(seen.insert(game.board.table[0].year).inserted)
        }
        let end = game.board.table.count
        precondition(game.apply(.preview(gap: end), seat: seat, turn: turn))
        let observers = (0..<count).filter { $0 != seat }
        for (i, other) in observers.enumerated() {
            precondition(game.apply(.guess(gap: i < 2 ? 0 : end), seat: other, turn: turn))
            precondition(!game.apply(.guess(gap: 0), seat: other, turn: turn))
        }
        let snapshot = try JSONDecoder().decode(Match.Board.self, from: JSONEncoder().encode(game.board))
        precondition(snapshot.valid && snapshot.gap == end && snapshot.observers(at: 0) == Array(observers.prefix(2)))
        precondition(snapshot.answer == nil && snapshot.observerGuesses?.count == count - 1)
        // Seats 1 and 2 tie for first; a later seat can win as easily as the host.
        let gap = seat == 1 || seat == 2 ? end : 0
        precondition(game.apply(.place(gap: gap), seat: seat, turn: turn))
        let result = game.board
        precondition(result.valid && result.reveal?.actual == end && seen.insert(result.answer!.year).inserted)
        precondition(result.observerGuesses == snapshot.observerGuesses)
        precondition(result.isFinalReveal == (turn == total - 1))
        precondition(game.advance(after: turn) == (turn < total - 1))
    }
    let final = game.board
    precondition(final.players.allSatisfy { $0.attempts == total / count })
    precondition(final.standings.prefix(2) == [1, 2] && final.players[0].score == 0)
    precondition(seen.count == count + total)
}
try rotationCheck(count: 3, mode: .standard)
try rotationCheck(count: 4, mode: .standard)
try rotationCheck(count: 3, mode: .longPlay)
try rotationCheck(count: 4, mode: .longPlay, stopAt: 5)
print("Validated all online packs, 3–4 players, overlapping guesses, tied leaders, voting and deck exhaustion.")

let legacy = ScoreEntry(id: UUID(), score: 8, date: Date(timeIntervalSince1970: 0))
var board = try JSONEncoder().encode(Array(repeating: legacy, count: 10))
precondition(ScoreHistory.entries(board).count == 5)
let below = ScoreEntry(id: UUID(), score: 7, date: Date())
precondition(ScoreHistory.record(below, in: board) == nil)
let tied = ScoreEntry(id: UUID(), score: 8, date: Date())
board = ScoreHistory.record(tied, in: board)!
precondition(ScoreHistory.sign(tied.id, with: "a1", in: board) == board)
board = ScoreHistory.sign(tied.id, with: "a-c3e!", in: board)
let ranked = ScoreHistory.entries(board)
precondition(ranked.count == 5 && ranked.first?.initials == "ACE" && ranked.last?.initials == nil)
print("Validated legacy boards, initials and the top-five cutoff with ties.")

func verdict(_ years: [Int], guess: Int) throws -> Round.Reveal {
    let cards = years.map { Event(id: "\($0)", year: $0, date: "\($0)", title: "", note: "", source: nil, attribution: nil) }
    var game = try Round(deck: cards, mode: .longPlay, shuffle: false)
    game.chooseOpening(at: 0)
    game.drawFirst()
    for year in years.dropFirst().dropLast() {
        game.place(at: game.table.filter { $0.year < year }.count)
        game.advance()
    }
    game.place(at: guess)
    return game.reveal!
}
let near = try verdict([1000, 1500], guess: 0)
let acrossEras = try verdict([-1, 1], guess: 0)
precondition(acrossEras.yearsOutsideGap == 1 && acrossEras.actual == 1)
let far = try verdict([1501, 1000], guess: 1)
precondition(near.yearsOutsideGap == 500 && near.verdict == "Almost!")
precondition(far.yearsOutsideGap == 501 && far.verdict != near.verdict)
let timeline = [1000, 1010, 1020, 1030, 1040, 1050, 1055]
let misses = try (0...6).map { try verdict(timeline, guess: $0) }
precondition(misses[1].verdict == far.verdict && misses[2].verdict != far.verdict)
precondition(misses[3].verdict == misses[4].verdict && misses[2].verdict != misses[3].verdict)
precondition(misses[4].yearsOutsideGap == 15 && misses[5].verdict == near.verdict && misses[6].correct)

import Foundation
import Testing
@testable import OthersRules

func launched(_ seat: People = .fleet, difficulty: Difficulty = .standard,
              draw: Int = 2, personal: Bool = true) -> Voyage {
    var v = Voyage(side: seat, difficulty: difficulty)
    v.phase = .briefing
    v.encounter.draw = draw
    v.exposureAcknowledged = true
    v.takeSurvey(personal: personal)
    v.depart(personal: v.surveySelected ?? false, answer: seat.solution(0))
    v.respond(to: .greet, draft: Reaction())
    return v
}

func lock(_ mine: Order, _ theirs: Order, in v: inout Voyage) {
    v.call()
    v.sealOpponent(theirs, considered: true, consulted: true, generated: false)
    v.resolve(mine)
}

@Test func orchardTree() {
    for current in 1...6 {
        var results: [Ending: Int] = [:]
        let legal = Order.legal(.fleet, crossing: false)
        func walk(_ v: Voyage) {
            for a in legal {
                for b in legal {
                    var next = v
                    lock(a, b, in: &next)
                    #expect(next.valid && next.encounter.draw == current)
                    if let result = next.finished {
                        results[result.outcome, default: 0] += 1
                        #expect(result.myChange == next.me.lumens - 485)
                        #expect(next.me.lumens + next.them.lumens + Voyage.distantHoldings == 6000)
                        let snapshot = next
                        next.resolve(a)
                        next.withdraw()
                        #expect(snapshot == next)
                    } else {
                        #expect(next.encounter.cracked && !v.encounter.cracked && !next.encounter.canFlee)
                        #expect(next.me == v.me && next.them == v.them)
                        if !v.encounter.cracked { walk(next) }
                    }
                }
            }
        }
        walk(launched(draw: current))
        #expect(results == [.shared: 6, .fleet: 15, .shoal: 15, .draw: 3, .ruin: 7])
    }
}

@Test func crossingTree() {
    var results: [Ending: Int] = [:]
    func walk(_ tide: Tide) {
        for a in Order.legal(.fleet, crossing: true) {
            for b in Order.legal(.shoal, crossing: true) {
                var t = tide
                if let result = t.play(a, b) { results[result, default: 0] += 1 }
                else { walk(t) }
            }
        }
    }
    walk(Tide())
    #expect(results == [.shared: 118, .fleet: 222, .shoal: 222, .draw: 142, .ruin: 17])
}

@Test func protectedStakesAndRankGates() {
    for (balance, fee) in [(0,0),(1,1),(17,17),(25,25),(26,25),(50,25),(51,25),(90,45),(250,80)] {
        #expect(Rules.payment(balance: balance, rank: 0, distinction: false) == fee)
    }
    for (rank, fee) in [100,125,150,200,200].enumerated() {
        #expect(Rules.payment(balance: 800, rank: rank, distinction: true) == fee)
    }
    var c = Crew(.fleet)
    c.lumens = 900
    c.hold[.salt] = 6
    c.hold[.crystal] = 5
    c.qualify(startRank: 1)
    #expect(c.rank == 1)
    c.hold[.crystal] = 4
    c.qualify(startRank: 1, sealed: .salt)
    #expect(c.rank == 1)
    c.qualify(startRank: 1)
    #expect(c.rank == 2)
    c.lumens = 0
    #expect(c.rank == 0)
    c.lumens = 501
    c.hold.removeAll()
    #expect(c.rank == 2)
}

@Test func workedReceiptAndReplay() throws {
    var v = launched()
    v.propose(Exchange(give: .crystal, count: 4, receive: .salt, requested: 3))
    let counter = try #require(v.encounter.counter)
    #expect(counter == v.suggestedTrade)
    let version = v.revision
    v.decideTrade(counter, revision: version - 1, accept: true)
    #expect(v.me.total == 30)
    v.decideTrade(counter, revision: version, accept: true)
    v.decideTrade(counter, revision: version, accept: true)
    #expect(v.me.total == 27 && v.them.total == 25)
    var shared = v
    lock(.pair, .pair, in: &shared)
    #expect(shared.me.lumens == 485 && shared.them.lumens == 490)
    #expect(shared.winningPowers.count == 2 && shared.winningLots == 6)
    shared.disclose()
    #expect(shared.phase == .result && shared.disclosedHistory.isEmpty)
    shared.claim(.lots(.silk, 7))
    #expect(shared.rewardDue)
    shared.claim(.card(shared.winningPowers[0]))
    shared.claim(.lots(.silk, 6))
    #expect(shared.me.cards.count == 4 && shared.me.total == 27)
    shared.disclose()
    #expect(shared.disclosedHistory.count == 1)
    lock(.brace, .drive, in: &v)
    #expect(v.me.lumens == 610 && v.them.lumens == 365 && v.homeHoldings == 1235)
    #expect(v.me.cards.count == 4 && v.them.cards.count == 2)
    let replay = try JSONDecoder().decode(Voyage.self, from: JSONEncoder().encode(v))
    #expect(replay == v && replay.valid)
    v.disclose()
    v.arrive()
    #expect(v.me.rank == 2 && v.them.rank == 0)
}

@Test func fullHoldAndConditionalReservation() {
    var v = launched()
    v.me.hold[.silk, default: 0] += 18
    v.them.hold[.amber, default: 0] += 28
    let trade = Exchange(give: .salt, count: 3, receive: .silk, requested: 3, conditional: true)
    v.propose(trade)
    v.decideTrade(trade, revision: v.revision, accept: true)
    #expect(v.available(.salt, mine: true) == 1)
    #expect(!v.canSend(trade))
    #expect(!v.canSend(Exchange(give: .amber, count: -1, receive: .salt, requested: Int.max)))
    #expect(!v.canSend(Exchange(give: .salt, count: 1, receive: .silk, requested: 2)))
    lock(.long, .pair, in: &v)
    #expect(v.encounter.covenant == trade && v.me.hold[.salt] == 4)
    var ruin = v
    lock(.drive, .drive, in: &ruin)
    #expect(ruin.me.hold[.salt] == 4 && ruin.encounter.covenant == nil)
    lock(.long, .long, in: &v)
    #expect(v.me.hold[.salt] == 1 && v.encounter.covenant == nil && v.winningLots == 0 && v.valid)
}

@Test func giftsNeverRepriceOrLeak() {
    var v = launched()
    let before = v.encounter.risk(true, extra: true)
    v.give(.light(v.freeLight + 1))
    #expect(!v.encounter.given)
    v.give(.light(v.freeLight))
    #expect(v.me.lumens == before)
    v.give(.cargo(.salt))
    #expect(v.me.hold[.salt] == 4)
    v.encounter.incoming = .cargo(.silk)
    var twin = v
    twin.encounter.incoming = .light(22)
    #expect(twin.guideObservations == v.guideObservations)
    twin.receiveGift(accept: false)
    v.receiveGift(accept: false)
    #expect(twin.encounter.records.last?.text == v.encounter.records.last?.text)
    #expect(twin.me == v.me)
    lock(.drive, .brace, in: &v)
    #expect(v.valid && v.me.lumens >= 0)
    var f = launched()
    lock(.brace, .drive, in: &f)
    f.disclose()
    f.give(.light(f.me.lumens))
    #expect(f.me.lumens == 0 && f.finished?.myEnd.lumens == 610 && f.valid)
    var s = launched()
    s.encounter.incoming = .cargo(.mercury)
    s.receiveGift(accept: true)
    #expect(s.available(.mercury, mine: true) == 0 && s.me.hold[.mercury] == 1)
}

@Test func flightSurrenderAndProtest() {
    for roll in 0...2 {
        var v = launched()
        v.encounter.flightRoll = roll
        v.withdraw()
        #expect(v.finished?.myChange == -100 && v.me.cards.count == (roll == 0 ? 2 : 3))
    }
    var v = launched()
    v.respond(to: .amber, draft: Reaction())
    #expect(v.phase == .contact)
    v.respond(to: .amber, draft: Reaction())
    #expect(v.maySurrender && !v.encounter.canFlee)
    v.withdraw()
    #expect(v.me.cards.count == 2 && v.finished?.myChange == -100)
}

@Test func projectionsAndRevocation() async throws {
    var v = launched(.shoal, personal: true)
    let event = try #require(v.guideObservations.last)
    let prompt = v.guidance(for: event.id)
    let reading = try #require(await LocalMind.read(prompt, enabled: false))
    v.encounter.draw = 5
    v.encounter.rivalTarget = nil
    v.encounter.rivalOrder = .drive
    v.encounter.incoming = .light(23)
    v.opinion = "secret private theory"
    #expect(v.guidance(for: event.id) == prompt)
    v.guideMode = .off
    v.receive(reading)
    #expect(v.encounter.readings.isEmpty && v.guidance(for: event.id) == nil)
    v.guideMode = .ask
    v.respond(to: .question, draft: Reaction())
    v.receive(reading)
    #expect(v.encounter.readings.isEmpty)
    var a = launched(.fleet)
    a.encounter.rivalCalibrated = false
    a.call()
    let original = a.opponent
    a.encounter.draw = 5 // same Shoal echo, different hidden Fleet wake
    a.draft = "force"
    a.pendingOrder = .drive
    a.encounter.target = nil
    a.me.hold[.amber] = 0
    a.guideMode = .off
    #expect(a.opponent == original)
    var expert = launched(difficulty: .expert)
    expert.encounter.consultRoll = 0
    #expect(!expert.humanGuide && expert.guideObservations.isEmpty)
    expert.call()
    #expect(expert.opponent?.guide == nil)
}

@Test func linkedVoyageBothSeats() async throws {
    for side in People.allCases {
        var v = launched(side)
        for leg in 0...2 {
            #expect(v.leg == leg && v.phase == .contact)
            if leg == 2 { #expect(!v.humanGuide) }
            for _ in 0..<(leg == 1 ? 3 : 1) {
                v.encounter.consultRoll = 0
                v.call()
                let view = try #require(v.opponent)
                #expect((view.guide == nil) == (leg == 2))
                let reply = await LocalMind.play(view, enabled: false)
                if leg == 2 { #expect(!reply.consulted) }
                let mine: Order = leg == 1 ? (side == .fleet ? .hooded : .split) : .brace
                v.sealOpponent(reply.order, considered: reply.considered,
                               consulted: reply.consulted, generated: reply.generated)
                let saved = try JSONDecoder().decode(Voyage.self, from: JSONEncoder().encode(v))
                #expect(saved.valid && saved == v && !saved.maySurrender)
                v.resolve(mine)
            }
            #expect(v.phase == .result && v.valid)
            if v.rewardDue { v.claim(.card(v.winningPowers[0])) }
            v.disclose()
            v.arrive()
            v.rule(.shelter)
            v.refuge(good: .salt, discard: false)
            v.continueVoyage()
            if leg < 2 {
                v.exposureAcknowledged = true
                v.takeSurvey(personal: true)
                v.depart(personal: true, answer: side.solution(v.leg))
                v.respond(to: .greet, draft: Reaction())
            }
        }
        #expect(v.phase == .complete && v.history.count == 3 && v.valid && v.encounter.otherGuideCount == 0)
    }
}

@Test(.enabled(if: ProcessInfo.processInfo.environment["OTHERS_MODEL_TEST"] == "1"))
func freshOnDeviceSessions() async throws {
    #expect(LocalMind.availability == nil)
    var v = launched()
    let frame = await LocalMind.direct(v.scene(.ask), enabled: true)
    #expect(frame.generated)
    let id = try #require(v.guideObservations.last?.id)
    let reading = try #require(await LocalMind.read(v.guidance(for: id), enabled: true))
    #expect(reading.generated)
    let translation = await LocalMind.translate("I want to mend the offence.", crossing: false, enabled: true)
    #expect(translation.1)
    v.encounter.consultRoll = 0
    v.call()
    let view = try #require(v.opponent)
    let reply = await LocalMind.play(view, enabled: true)
    #expect(reply.generated && reply.consulted)
    print("Local model: \(frame.motif) Form: \(frame.next.rawValue), Guide test: \(reading.sign.rawValue), translated: \(translation.0.rawValue), legal order: \(reply.order.rawValue)")
}

@Test func requestsAndRefusalsKeepPrivateReadingsPrivate() async {
    for (draft, sign) in [("Can you show your reading?", Sign.ask), ("What do you hear?", Sign.ask),
                          ("I won’t show you my reading.", Sign.cover), ("Do not share my reading", Sign.cover)] {
        let value = await LocalMind.translate(draft, crossing: false, enabled: true)
        #expect(value.0 == sign && !value.1)
    }
}

@Test func localSaveNotesAndInvalidWrite() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let archive = LocalArchive(directory: dir)
    defer { try? FileManager.default.removeItem(at: dir) }
    try archive.prepare()
    #expect(try archive.load() == nil)
    var game = launched()
    game.drawing = Data([7, 12, 4, 5])
    game.draft = "private draft"
    game.propose(game.suggestedTrade)
    let saved = SaveFile(game: game)
    try archive.store(saved)
    var bad = saved
    bad.game.me.lumens += 1
    #expect(throws: LocalArchive.Failure.self) { try archive.store(bad) }
    #expect(try archive.load() == saved)
    let tag = Bookmark(game, screen: "Receipt", build: "test")
    let note = Feedback(point: tag, text: " =1+1, \n\"private feedback\"", recording: Data([99, 78]))
    try archive.storeNotes([note])
    #expect(try archive.loadNotes() == [note])
    let basic = Feedback.report([note], csv: false, withText: false)
    #expect(!basic.contains("private") && !basic.contains("recording"))
    let exports = Feedback.report([note], csv: true, withText: true)
    #expect(exports.contains("' =1+1") && exports.contains("\"\"private feedback\"\""))
    try archive.storeNotes([])
    #expect(try archive.loadNotes().isEmpty)
    #expect(try archive.load() == saved)
}

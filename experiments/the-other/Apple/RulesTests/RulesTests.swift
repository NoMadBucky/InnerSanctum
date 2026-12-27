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
    #expect(c.futureRequirements?.contains("Ambassador · 750 Lumens") == true)
    #expect(Crew(.shoal).futureRequirements?.contains("Spores ≥ 10") == true)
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
    #expect(c.futureRequirements?.contains("Luminary · 1000 Lumens") == true)
    c.lumens = 0
    #expect(c.rank == 0)
    c.lumens = 501
    c.hold.removeAll()
    #expect(c.rank == 2)
}

@Test func aPromiseNeedsTwoWillingParties() {
    for side in People.allCases {
        var v = launched(side)
        v.respond(to: .long, draft: Reaction())
        #expect(v.encounter.pledge == .long && v.encounter.pledgedReply == .long)
        v.respond(to: .warn, draft: Reaction())
        v.respond(to: .pair, draft: Reaction())
        #expect(v.encounter.pledge == nil && v.encounter.pledgedReply == nil)
        #expect(v.encounter.records.last?.text.contains("No agreement") == true)
        var declined = v
        lock(.drive, .long, in: &declined)
        #expect(declined.finished?.keptWord == nil && declined.finished?.rivalKeptWord == nil)
        v.respond(to: .sorry, draft: Reaction())
        v.respond(to: .sorry, draft: Reaction())
        #expect(v.encounter.rapport == 0)
        v.respond(to: .pair, draft: Reaction())
        #expect(v.encounter.pledge == .pair && v.encounter.pledgedReply == .pair)
        v.teach(.summons, disclose: true)
        v.respond(to: .sorry, draft: Reaction())
        v.respond(to: .long, draft: Reaction())
        #expect(v.encounter.pledge == nil && v.encounter.oathBroken)
    }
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
    let translation = await LocalMind.translate("Will you leave a space in the circle for us?", crossing: false, enabled: true)
    #expect(translation.1)
    v.encounter.consultRoll = 0
    v.encounter.rivalCalibrated = true
    v.call()
    let view = try #require(v.opponent)
    let reply = await LocalMind.play(view, enabled: true)
    #expect(reply.generated && reply.consulted)
    var second = launched(.shoal)
    second.encounter.rivalCalibrated = false
    second.encounter.consultRoll = 99
    second.call()
    let fleet = try #require(second.opponent)
    let otherReply = await LocalMind.play(fleet, enabled: true)
    #expect(otherReply.generated && !otherReply.consulted)
    print("Local model: \(frame.motif) Form: \(frame.next.rawValue), Guide test: \(reading.sign.rawValue), translated: \(translation.0.rawValue), legal order: \(reply.order.rawValue)")
}

@Test func preflightExamples() async {
    let live = ProcessInfo.processInfo.environment["OTHERS_MODEL_TEST"] == "1"
    for role in TurnSample.Role.allCases {
        let offline = await LocalMind.example(role, enabled: false)
        #expect(!offline)
        if live {
            let generated = await LocalMind.example(role, enabled: true)
            #expect(generated, "Sample failed: \(role.rawValue)")
        }
    }
}

@Test func requestsAndRefusalsKeepPrivateReadingsPrivate() async {
    let examples: [(Sign, [String])] = [
        (.ask, ["Can you show your reading?", "What do you hear?", "Can you show your own reading?",
                "Can you show   your\nreading?", "Can I see your private reading?", "Will you show me your count?",
                "I see two waves. How many do you see?", "Can I see the other reading?", "Tell me what you hear."]),
        (.cover, ["I won’t show you my reading.", "Do not share my reading", "I won't share my reading.",
                  "I can’t reveal my instrument count.", "Never send my reading", "I prefer not to show what I see.",
                  "I don't want to give you my reading.", "I will not, under any circumstances, report our count.",
                  "I’m not sharing what I hear.", "My instrument count is secret.", "My own instrument count secret",
                  "Our own reading is private.", "Don't disclose my exact count.", "My private reading stays here.",
                  "My reading is confidential.", "I want to keep my instrument count to myself.",
                  "I'll keep what I hear to myself.", "Keep our count between us.", "Don't erase that name."]),
        (.greet, ["I'm not sorry."]),
        (.sorry, ["I want to mend the offence."]),
        (.report, ["Show my reading.", "Please share my reading!", "I want to show my reading.",
                   "I’ll report our count.", "I would like to send my instrument count.", "  Reveal   my count\n"])
    ]
    for (sign, drafts) in examples {
        for draft in drafts {
            let value = await LocalMind.translate(draft, crossing: false, enabled: true)
            #expect(value.0 == sign && !value.1, "\(draft) → \(value.0)")
        }
    }
}

@Test func ambiguousDraftsCannotProposeAReport() async {
    let live = ProcessInfo.processInfo.environment["OTHERS_MODEL_TEST"] == "1"
    for draft in ["My reading is three.", "I hear two echoes.", "Show my reading?",
                  "If they agree, share my reading.", "“Show my reading.”", "Share my reading only if you agree.",
                  "Did you say, 'Show my reading'?", "I may show my reading later.", "Please explain my reading.",
                  "Could I show my reading?", "I want to show my reading. Wait, I changed my mind."] {
        for enabled in live ? [false, true] : [false] {
            let value = await LocalMind.translate(draft, crossing: false, enabled: enabled)
            #expect(value.0 != .report, "\(draft) → \(value.0)")
        }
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
    #expect(throws: LocalArchive.Failure.self) { try archive.storeNotes([note, note]) }
    #expect(throws: LocalArchive.Failure.self) { try archive.storeNotes([Feedback(point: tag)]) }
    #expect(try archive.loadNotes() == [note])
    let basic = Feedback.report([note], csv: false, withText: false)
    #expect(!basic.contains("private") && !basic.contains("recording"))
    let exports = Feedback.report([note], csv: true, withText: true)
    #expect(exports.contains("' =1+1") && exports.contains("\"\"private feedback\"\""))
    try archive.storeNotes([])
    #expect(try archive.loadNotes().isEmpty)
    #expect(try archive.load() == saved)
}

@Test func optionalReportsHaveAnEvidenceBoundary() throws {
    for value in [10, 90] {
        var v = launched()
        v.encounter.temperament = value
        v.reportAccount(.deception)
        #expect(v.petitions == nil)
        let goods = v.me.hold
        let turns = v.encounter.signs
        v.showSample(.spores)
        #expect(v.encounter.signs == turns)
        v.showSample(.amber)
        #expect(v.me.hold == goods && v.encounter.incidents == 0 && v.encounter.signs == turns + 1)
        v.askForLesson()
        let publicOnly = v
        v.reportAccount(.deception)
        v.reportAccount(.conflict)
        let report = try #require(v.currentPetition)
        #expect(v.petitions?.count == 1 && report.finding == .pending && report.concern == .deception)
        #expect(v.guideObservations == publicOnly.guideObservations)
        var withdrawn = v
        withdrawn.withdrawReport(report.id)
        #expect(withdrawn.currentPetition?.finding == .withdrawn)
        var comparison = publicOnly
        comparison.call()
        v.call()
        #expect(v.opponent == comparison.opponent && v.me == comparison.me)
        v.withdraw()
        v.disclose()
        v.arrive()
        let before = v.me
        v.rule(.investigate)
        let result = try #require(v.currentPetition)
        #expect(result.finding == (value == 10 ? .corrected : .corroborated))
        #expect(result.reviewedAt == 0 && result.summary.contains("Intent remains unknown"))
        #expect(v.me.lumens == before.lumens && v.me.service == before.service + 2)
        v.refuge(good: .mercury, discard: false)
        v.rule(.report)
        v.withdrawReport(report.id)
        #expect(v.currentPetition == result && v.me.hold == before.hold && v.me.service == before.service + 2)
        v.continueVoyage()
        #expect(v.currentPetition == nil && v.petitions?.first == result && v.valid)
    }
}

@Test func friendshipNeedsReciprocityAndAnUndertaking() {
    for seat in People.allCases {
        var v = launched(seat)
        v.acceptUndertaking()
        #expect(v.undertaking == nil)
        for leg in 0...2 {
            if leg > 0 {
                v.encounter.draw = 3
                if leg == 2 { v.acceptUndertaking() }
                v.exposureAcknowledged = true
                v.takeSurvey(personal: true)
                v.depart(personal: true, answer: seat.solution(leg))
            }
            if leg == 1 {
                for _ in 0..<3 {
                    v.respond(to: .passage, draft: Reaction())
                    lock(seat == .fleet ? .hooded : .split, seat == .fleet ? .split : .hooded, in: &v)
                }
            } else {
                v.respond(to: .long, draft: Reaction())
                var broken = v
                lock(.drive, .long, in: &broken)
                broken.disclose()
                broken.arrive()
                #expect(broken.welcome == .suspended)
                lock(.long, .long, in: &v)
            }
            #expect(v.finished?.outcome == .shared && v.finished?.myChange == 0)
            v.claim(.card(v.winningPowers[0]))
            v.disclose()
            var alternate = v
            alternate.undertaking = nil
            alternate.arrive()
            #expect(alternate.welcome != .friends)
            v.arrive()
            #expect(v.welcome == [Welcome.invited, .trusted, .friends][leg])
            v.rule(.shelter)
            v.continueVoyage()
            #expect(v.valid)
        }
        #expect(v.phase == .complete && v.me.routeCount == 3 && v.welcome == .friends)
    }
}

@Test func separateDraftModesAndStaleGuideReplies() async throws {
    var v = launched()
    v.draft = "I have an idea."
    v.blank = "Fern"
    v.drawing = Data([12, 13])
    let cue = try #require(v.guideObservations.last)
    let original = try #require(await LocalMind.read(v.guidance(for: cue.id), enabled: false))
    v.receive(original)
    v.receive(original)
    #expect(v.encounter.readings.count == 1)
    v.respond(to: .ask, draft: Reaction(next: .draw))
    v.receive(original)
    #expect(v.encounter.readings.isEmpty)
    #expect(v.draft == "I have an idea." && v.blank == "Fern" && !v.drawing.isEmpty)
    v.respond(to: .greet, draft: Reaction(), drawing: v.drawing)
    #expect(v.drawing.isEmpty && v.draft == "I have an idea." && v.blank == "Fern")
    v.call()
    v.receive(original)
    #expect(v.encounter.readings.isEmpty && v.guideObservations.isEmpty)
}

@Test func feedbackAttributesOnlyTheLatestVisibleResponse() throws {
    let v = launched()
    for (millis, wait) in [(999,"<1s"), (1000,"1–3s"), (3000,"3–8s"), (8000,"8–16s"), (16000,"16s or more")] {
        let sample = TurnSample(meeting: v.encounter.id, role: .interpreter, source: .model, elapsed: .milliseconds(millis))
        let mark = Bookmark(v, screen: "Review", build: "0.1", sample: sample)
        #expect(mark.sample?.latency == wait && mark.generated)
        let note = Feedback(point: mark, text: "Local testing only", recording: Data([1,2,3]))
        let text = Feedback.report([note], csv: false, withText: false)
        let result = try JSONDecoder().decode([String: String].self, from: Data(text.utf8))
        #expect(result["wait"] == wait && result["role"] == "Interpreter" && result["text"] == "")
        #expect(!text.contains("Local testing only") && !text.contains("recording"))
        let other = Bookmark(launched(), screen: "Contact", build: "0.1", sample: sample)
        #expect(!other.generated && other.sample == nil)
    }
}

@Test func exposedReserveSurvivesAChangeOfOwner() throws {
    for seat in People.allCases {
        var v = Voyage(side: seat)
        v.phase = .briefing
        for card in v.me.cards where card.equipped { v.equip(card.id) }
        let nominated = try #require(v.me.cards.last)
        v.nominate(nominated.id)
        #expect(v.me.exposed == [nominated])
        v.exposureAcknowledged = true
        v.takeSurvey(personal: false)
        v.equip(nominated.id)
        v.nominate(v.me.cards[1].id)
        #expect(v.me.exposed == [nominated])
        v.depart(personal: false, answer: nil)
        v.respond(to: .greet, draft: Reaction())
        lock(.drive, .brace, in: &v)
        let winner = try #require(v.finished?.rivalEnd)
        #expect(!v.me.cards.contains(nominated) && winner.cards.filter { $0.id == nominated.id } == [nominated])
        v.disclose()
        v.arrive()
        v.rule(.shelter)
        v.continueVoyage()
        let next = try PropertyListDecoder().decode(Voyage.self, from: PropertyListEncoder().encode(v))
        #expect(next.valid && next.encounter.theirsAtStart.cards.contains(nominated))
        #expect(next.disclosedHistory.first?.myStart.cards.contains(nominated) == true)
    }
}

@Test func aLongConversationKeepsDraftsAndUnopenedGiftsPrivate() throws {
    for seat in People.allCases {
        var v = launched(seat)
        let original = v.me
        for _ in 0..<60 {
            v.respond(to: .ask, draft: Reaction())
            v.respond(to: .question, draft: Reaction())
        }
        try #require(v.encounter.incoming != nil && v.phase == .contact && v.encounter.signs == 121)
        #expect(v.me == original && v.valid)
        let event = try #require(v.guideObservations.last)
        let scene = v.scene(.greet)
        let guide = v.guidance(for: event.id)
        #expect(scene.recent.count == 3)
        var twin = v
        twin.encounter.incoming = .light(33)
        twin.blank = "A private name"
        twin.opinion = "A private hypothesis"
        twin.draft = "An unsent sentence"
        twin.annotations = [Annotation(leg: 0, observation: event.id, text: "Tomorrow’s plan")]
        twin.pendingOrder = .drive
        #expect(twin.scene(.greet) == scene && twin.guidance(for: event.id) == guide)
        twin.call()
        v.call()
        let rival = try #require(v.opponent)
        #expect(twin.opponent == rival && rival.recent.count == 4)
        #expect(v.me == original && v.encounter.incoming == nil)
    }
}

@Test func aLaterCouncilCanResolveAnEarlierReport() throws {
    var v = launched(.shoal)
    v.encounter.temperament = 0
    v.askForLesson()
    v.reportAccount(.deception)
    let report = try #require(v.currentPetition)
    lock(.brace, .brace, in: &v)
    v.disclose()
    v.arrive()
    v.rule(.shelter)
    v.continueVoyage()
    try #require(v.petitions == [report])
    v.exposureAcknowledged = true
    v.takeSurvey(personal: false)
    v.depart(personal: false, answer: nil)
    v.encounter.temperament = 99
    v.askForLesson()
    v.reportAccount(.scope)
    let newer = try #require(v.currentPetition)
    v.withdrawReport(newer.id)
    v.call()
    v.withdraw()
    v.disclose()
    v.arrive()
    v.rule(.investigate)
    let reports = try #require(v.petitions)
    try #require(reports.count == 2 && v.valid)
    #expect(reports[0].id == report.id && reports[0].finding == .corrected && reports[0].reviewedAt == 1)
    #expect(reports[1].id == newer.id && reports[1].finding == .withdrawn && reports[1].reviewedAt == nil)
}

@Test func farewellRankPreviewMatchesInspectionAndKeepsConsentPrivate() throws {
    for side in People.allCases {
        var v = launched(side)
        v.propose(v.suggestedTrade)
        v.decideTrade(v.suggestedTrade, revision: v.revision, accept: true)
        v.encounter.incoming = .light(15)
        v.receiveGift(accept: true)
        #expect(v.farewellInspection(.light(15)) == nil)
        lock(.long, .long, in: &v)
        v.claim(.card(v.winningPowers[0]))
        v.disclose()
        for parcel in [Parcel.light(15), .cargo(side == .fleet ? .salt : .crystal)] {
            let original = v
            let preview = try #require(v.farewellInspection(parcel))
            #expect(preview.keeping == "Envoy" && preview.accepted == "Emissary" && original == v)
            var declined = v
            declined.encounter.rapport = -1
            #expect(declined.farewellInspection(parcel)?.accepted == preview.accepted)
            declined.give(parcel)
            declined.arrive()
            #expect(declined.me.title == preview.keeping)
            var accepted = v
            accepted.give(parcel)
            #expect(accepted.farewellInspection(parcel) == nil)
            accepted.arrive()
            #expect(accepted.me.title == preview.accepted && accepted.valid)
        }
        var sealed = v
        let good: Good = side == .fleet ? .salt : .crystal
        sealed.encounter.sealedLot = good
        #expect(sealed.farewellInspection(.light(1))?.keeping == "Emissary")
    }
}

import Foundation
import Testing
@testable import OthersRules

// Play the same rule code the app ships. Vary facts independently of the
// actions produced by the scripted traveller. UUIDs never affect a choice.
private struct Trial {
    let seat: People
    let level: Difficulty
    let current: Int
    let style: Int
    let plan: Int

    func play(live: Bool, offerFarewells: Bool = true) async throws -> Voyage {
        var v = Voyage(side: seat, difficulty: level, mode: plan == 2 ? .off : .ask)
        v.phase = .briefing
        for leg in 0...2 {
            try #require(v.valid && v.phase == .briefing && v.leg == leg)
            v.encounter.draw = (current + leg - 1) % 6 + 1
            v.encounter.temperament = style
            v.encounter.consultRoll = (plan * 37 + leg * 13) % 100
            v.encounter.giftRoll = (current + leg) % 6
            v.encounter.prizeRoll = (current + plan) % 6
            v.encounter.rewardRoll = (style + leg) % 6
            v.encounter.quizRoll = (style + current * 7) % 100
            v.exposureAcknowledged = true
            if leg == 2 { v.acceptUndertaking() }
            v.takeSurvey(personal: plan != 2)
            let personal = try #require(v.surveySelected as Bool?)
            v.depart(personal: personal, answer: seat.solution(leg))
            try #require(v.phase == .contact)
            if plan == 0 {
                v.propose(v.suggestedTrade)
                if let terms = v.encounter.counter {
                    v.decideTrade(terms, revision: v.revision, accept: true)
                }
            } else if plan == 1 {
                v.askForLesson()
                v.reportAccount(.source)
            } else {
                v.give(.light(v.freeLight))
            }
            for window in 1...3 where v.phase == .contact {
                let sign: Sign = leg == 1 ? .passage : .long
                let scene = v.scene(sign)
                let reply = await LocalMind.direct(scene, enabled: live)
                v.respond(to: sign, draft: reply)
                if let item = v.guideObservations.last {
                    let guide = try #require(await LocalMind.read(v.guidance(for: item.id), enabled: live))
                    v.receive(guide)
                    #expect(!v.final && v.signs.contains(guide.sign))
                }
                if v.encounter.incoming != nil { v.receiveGift(accept: plan == 0) }
                let ours: Order
                if leg == 1 {
                    // Each charter puts its own group first in the third plan.
                    ours = seat == .fleet ? (plan == 2 ? .full : .hooded) : (plan == 2 ? .shut : .split)
                } else {
                    ours = [Order.long, .drive, .brace][plan]
                }
                v.pendingOrder = ours
                v.call()
                let view = try #require(v.opponent)
                if v.final { #expect(view.guide == nil && v.encounter.readings.isEmpty) }
                let decision = await LocalMind.play(view, enabled: live)
                if live {
                    print("\(seat.short) · \(v.encounter.site) · \(window) · generated scene \(reply.generated), priority \(decision.generated)")
                    #expect(reply.generated, "Scene used the fallback in \(v.encounter.site), window \(window)")
                    #expect(decision.generated, "Priority used the fallback in \(v.encounter.site), window \(window)")
                }
                try #require(Order.legal(seat.other, crossing: leg == 1).contains(decision.order))
                v.sealOpponent(decision.order, considered: decision.considered, consulted: decision.consulted,
                               generated: decision.generated)
                let before = v.me.lumens
                v.resolve(ours)
                #expect(v.me.lumens - before == (v.finished?.myChange ?? 0))
                try #require(v.valid && v.me.lumens + v.them.lumens + Voyage.distantHoldings == 6000)
            }
            let receipt = try #require(v.finished)
            #expect(v.phase == .result && v.disclosedHistory.count == leg)
            if receipt.outcome.sole == nil { #expect(receipt.myChange == 0) }
            if v.final { #expect(v.encounter.otherGuideCount == 0) }
            if v.rewardDue { v.claim(.card(v.winningPowers[0])) }
            v.disclose()
            if plan == 0 && offerFarewells { v.give(.light(15)) }
            v.arrive()
            v.rule([Motion.shelter, .investigate, .report][plan])
            v.refuge(good: seat == .fleet ? .salt : .crystal, discard: false)
            v.continueVoyage()
            if live {
                let data = try PropertyListEncoder().encode(v)
                let restored = try PropertyListDecoder().decode(Voyage.self, from: data)
                try #require(restored == v)
                v = restored
            }
        }
        try #require(v.valid && v.phase == .complete && v.history.count == 3)
        return v
    }
}

@Test func scriptedPilotMatrix() async throws {
    var meetings = 0
    var outcomes: [Ending: Int] = [:]
    var perMeeting = Array(repeating: [Ending: Int](), count: 3)
    var friendships = 0
    var promotions = 0
    for seat in People.allCases {
        for difficulty in Difficulty.allCases {
            for draw in 1...6 {
                for style in [0, 23, 48, 72, 99] {
                    for plan in 0...2 {
                        let trial = Trial(seat: seat, level: difficulty, current: draw, style: style, plan: plan)
                        let game = try await trial.play(live: false)
                        meetings += game.history.count
                        #expect(game.history.allSatisfy { !$0.usedModel })
                        for receipt in game.history {
                            outcomes[receipt.outcome, default: 0] += 1
                            perMeeting[receipt.leg][receipt.outcome, default: 0] += 1
                            #expect(receipt.myEnd.lumens + receipt.rivalEnd.lumens == 975)
                            let cards = receipt.myEnd.cards + receipt.rivalEnd.cards
                            let ids = Set(cards.map(\.id))
                            #expect(ids.count == cards.count)
                            #expect((receipt.myStart.cards + receipt.rivalStart.cards).allSatisfy { ids.contains($0.id) })
                            if receipt.outcome == .shared {
                                #expect(receipt.reward != nil && receipt.otherReward != nil)
                            }
                        }
                        if game.welcome == .friends { friendships += 1 }
                        if game.me.earned > 1 { promotions += 1 }
                    }
                }
            }
        }
    }
    #expect(meetings == 1620)
    #expect(friendships > 0 && promotions > 0)
    print("Pilot: \(meetings) meetings, \(friendships) friendships, \(promotions) voyages with promotion")
    for result in [Ending.fleet, .shoal, .shared, .draw, .ruin] {
        print("\(result.rawValue): \(outcomes[result, default: 0]) · by meeting \(perMeeting.map { $0[result, default: 0] })")
    }
}

@Test(.enabled(if: ProcessInfo.processInfo.environment["OTHERS_VOYAGE_TEST"] == "1"))
func onDevicePilotMatrix() async throws {
    try #require(LocalMind.availability == nil)
    for seat in People.allCases {
        let trial = Trial(seat: seat, level: .standard, current: 2, style: 35, plan: 0)
        let game = try await trial.play(live: true)
        #expect(game.history.allSatisfy { $0.usedModel })
        print("\(seat.short) · \(game.history.map(\.outcome.rawValue)) · final balance \(game.me.lumens)")
    }
}

@Test func pairedFarewells() async throws {
    for seat in People.allCases {
        var pairs = 0
        var promotedWith = 0
        var promotedWithout = 0
        var newFriends = 0
        var changedResults = 0
        for difficulty in Difficulty.allCases {
            for draw in 1...6 {
                for style in [0, 23, 48, 72, 99] {
                    let trial = Trial(seat: seat, level: difficulty, current: draw, style: style, plan: 0)
                    let with = try await trial.play(live: false)
                    let without = try await trial.play(live: false, offerFarewells: false)
                    pairs += 1
                    #expect(without.history.allSatisfy { $0.farewell == nil })
                    #expect(with.history.first?.myEnd.lumens == without.history.first?.myEnd.lumens)
                    if with.me.earned > 1 { promotedWith += 1 }
                    if without.me.earned > 1 { promotedWithout += 1 }
                    if with.welcome == .friends && without.welcome != .friends { newFriends += 1 }
                    if with.history.map(\.outcome) != without.history.map(\.outcome) { changedResults += 1 }
                }
            }
        }
        #expect(pairs == 90 && promotedWithout > promotedWith)
        print("\(seat.short) · \(pairs) pairs · promoted with gifts \(promotedWith), without \(promotedWithout), new friendships from giving \(newFriends), changed sequences \(changedResults)")
    }
}

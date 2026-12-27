import Foundation
import Testing
@testable import OthersRules

// A reproducible choice stream independent of the system generator used for
// IDs. Keep this separate from the coordinated scripts in VoyageMatrix.
private struct SequenceSource {
    var seed: UInt64
    mutating func value(_ limit: Int) -> Int {
        precondition(limit > 0)
        seed = seed &* 6364136223846793005 &+ 1442695040888963407
        return Int((seed >> 27) % UInt64(limit))
    }
    mutating func pick<T>(_ candidates: [T]) -> T { candidates[value(candidates.count)] }
    mutating func coin() -> Bool { value(2) == 0 }
}

struct MixedVoyages {
    @Test(.enabled(if: ProcessInfo.processInfo.environment["OTHERS_STRESS_TEST"] == "1"))
    func mixedActions() throws {
        var rng = SequenceSource(seed: 261226)
        var counts: [String:Int] = [:]
        func count(_ name: String) { counts[name, default: 0] += 1 }
        func check(_ v: Voyage, at i: Int) throws {
            try #require(v.valid, "Voyage \(i), visit \(v.leg + 1)")
            try #require(v.me.lumens + v.them.lumens + Voyage.distantHoldings == 6000)
            for mine in [true, false] {
                try #require(v.freeSpace(mine: mine) >= 0)
                try #require(Good.allCases.allSatisfy { v.available($0, mine: mine) >= 0 })
            }
            if v.phase == .contact {
                try #require(v.freeLight >= 0)
                try #require(v.them.lumens >= v.encounter.risk(false, extra: true))
            }
            try #require(!v.final || (v.encounter.otherGuideCount == 0 && v.guideObservations.isEmpty))
        }
        func cargo(_ v: Voyage) -> [Int] {
            Good.allCases.map { v.me.hold[$0, default: 0] + v.them.hold[$0, default: 0] }
        }
        for i in 0..<5000 {
            var v = Voyage(side: rng.pick(People.allCases), difficulty: rng.pick(Difficulty.allCases),
                           mode: rng.pick(GuideMode.allCases))
            v.phase = .briefing
            for leg in 0..<3 {
                try #require(v.leg == leg && v.phase == .briefing)
                v.encounter.draw = 1 + rng.value(6)
                v.encounter.temperament = rng.value(100)
                v.encounter.consultRoll = rng.value(100)
                v.encounter.rewardRoll = rng.value(6)
                v.encounter.giftRoll = rng.value(6)
                v.encounter.prizeRoll = rng.value(6)
                v.encounter.flightRoll = rng.value(3)
                v.encounter.quizRoll = rng.value(100)
                for card in v.me.cards where rng.coin() { v.equip(card.id) }
                if !v.me.cards.isEmpty { v.nominate(rng.pick(v.me.cards).id) }
                if rng.coin() { v.acceptUndertaking() }
                v.exposureAcknowledged = true
                v.takeSurvey(personal: rng.coin())
                let survey = try #require(v.surveySelected as Bool?)
                v.depart(personal: survey, answer: rng.pick(v.mySide.targets(leg)))
                var n = 0
                while v.phase == .contact {
                    n += 1
                    try #require(n <= 3)
                    for _ in 0..<(2 + rng.value(10)) where v.phase == .contact {
                        let before = cargo(v)
                        switch rng.value(12) {
                        case 0:
                            v.showSample(rng.pick(Good.allCases))
                        case 1:
                            v.askForLesson()
                            v.reportAccount(rng.pick(Petition.Concern.allCases))
                            if let caseFile = v.currentPetition, rng.coin() { v.withdrawReport(caseFile.id) }
                        case 2:
                            v.teach(rng.pick(Account.allCases), disclose: rng.coin())
                        case 3:
                            let goods = Good.allCases.filter { v.available($0, mine: true) > 0 }
                            if rng.coin() || goods.isEmpty { v.give(.light(rng.coin() ? v.freeLight : 15)) }
                            else { v.give(.cargo(rng.pick(goods))) }
                        case 4,5:
                            var offer = v.suggestedTrade
                            if rng.coin() {
                                offer.give = rng.pick(Good.allCases)
                                offer.receive = rng.pick(Good.allCases)
                                offer.count = rng.value(4) + 1
                                offer.requested = rng.value(4) + 1
                            }
                            if rng.coin() { offer.conditional = true; offer.count = 1; offer.requested = 1 }
                            v.propose(offer)
                            if let reply = v.encounter.counter {
                                let version = v.revision
                                let accept = rng.value(4) > 0
                                v.decideTrade(reply, revision: version, accept: accept)
                                let result = v
                                v.decideTrade(reply, revision: version, accept: true)
                                try #require(v == result, "A stale confirmation changed voyage \(i)")
                                if accept { count(reply.conditional ? "Covenants" : "Trades") }
                            }
                        default:
                            v.respond(to: rng.pick(v.signs), draft: Reaction())
                        }
                        if v.encounter.incoming != nil && rng.coin() {
                            v.receiveGift(accept: rng.coin())
                        }
                        try #require(before == cargo(v), "Cargo changed across both holds in voyage \(i)")
                        try check(v, at: i)
                    }
                    if v.phase == .contact && v.encounter.signs == 0 { v.respond(to: .greet, draft: Reaction()) }
                    if v.phase == .contact && v.encounter.canFlee && rng.value(12) == 0 {
                        count("Flights")
                        v.withdraw()
                        break
                    }
                    v.call(extend: rng.coin())
                    if v.encounter.finalReply { v.respond(to: rng.pick(v.signs), draft: Reaction()) }
                    try #require(v.phase == .orders)
                    let before = v.me.lumens
                    if rng.value(15) == 0 {
                        count("Surrenders")
                        v.withdraw()
                    } else {
                        let view = try #require(v.opponent)
                        let ours = rng.pick(v.legal)
                        v.pendingOrder = ours
                        try #require(v.opponent == view, "Order leaked in voyage \(i)")
                        if v.final { try #require(view.guide == nil) }
                        // Include unusual legal choices even if policy would avoid them.
                        let other = rng.coin() ? Policy.decide(view, proposal: rng.pick(Priority.allCases), reading: nil).order :
                            rng.pick(Order.legal(v.them.people, crossing: v.encounter.crossing))
                        v.sealOpponent(other, considered: false, consulted: false, generated: false)
                        v.resolve(ours)
                    }
                    try #require(v.me.lumens - before == (v.finished?.myChange ?? 0))
                    try check(v, at: i)
                }
                let result = try #require(v.finished)
                try #require(v.phase == .result && v.disclosedHistory.count == leg)
                let ids = Set((v.me.cards + v.them.cards).map(\.id))
                try #require((result.myStart.cards + result.rivalStart.cards).allSatisfy { ids.contains($0.id) })
                count(result.outcome.rawValue)
                if result.outcome.sole == nil { try #require(result.myChange == 0) }
                if v.rewardDue {
                    if v.winningLots > 0 && rng.coin() { v.claim(.lots(rng.pick(Good.allCases), v.winningLots)) }
                    else { v.claim(.card(rng.pick(v.winningPowers))) }
                }
                v.disclose()
                let original = cargo(v)
                let gift: Parcel = rng.coin() ? .light(v.freeLight) : .cargo(rng.pick(Good.allCases))
                var expected: String?
                if let preview = v.farewellInspection(gift) {
                    expected = v.acceptsUnseen ? preview.accepted : preview.keeping
                    count("Farewell previews")
                    v.give(gift)
                    try #require(cargo(v) == original)
                }
                v.arrive()
                if let expected { try #require(v.me.title == expected) }
                v.rule(rng.pick(Motion.allCases))
                v.refuge(good: rng.pick(Good.allCases), discard: rng.coin())
                v.continueVoyage()
                try check(v, at: i)
                if i % 25 == 0 {
                    let data = try PropertyListEncoder().encode(v)
                    let restored = try PropertyListDecoder().decode(Voyage.self, from: data)
                    try #require(v == restored)
                    v = restored
                    count("Save round trips")
                }
            }
            try #require(v.phase == .complete && v.history.count == 3)
        }
        let endings = [Ending.fleet, .shoal, .shared, .draw, .ruin].map { counts[$0.rawValue, default: 0] }
        #expect(endings.reduce(0, +) == 15000 && endings.allSatisfy { $0 > 0 })
        #expect(counts["Save round trips"] == 600)
        for category in ["Covenants", "Farewell previews", "Flights", "Surrenders", "Trades"] {
            #expect(counts[category, default: 0] > 0)
        }
        for category in counts.keys.sorted() { print(category, counts[category, default: 0]) }
    }
}

import Foundation

enum Phase: String, Codable, Sendable {
    case welcome, briefing, contact, orders, result, reveal, dock, complete
}

enum Prompt: String, CaseIterable, Codable, Identifiable, Sendable {
    case choose = "Signs", complete = "Fill in", speak = "Talk", draw = "Draw"
    var id: Self { self }
    var icon: String {
        switch self {
        case .choose: "hand.point.up.left"
        case .complete: "text.cursor"
        case .speak: "bubble.left"
        case .draw: "pencil.tip"
        }
    }
}

enum Sign: String, Codable, CaseIterable, Identifiable, Sendable {
    case greet = "Return their mark", ask = "Ask for a reading", report = "Show my reading"
    case long = "Promise one long note", pair = "Promise two short beats"
    case passage = "Propose a split crossing", question = "What do you protect?"
    case warn = "Threaten to force it", cover = "Cover a name", erase = "Erase a name"
    case amber = "Put a price on Amber", test = "Test an empty recorder", sorry = "Offer a repair"
    var id: Self { self }
    var glyph: String {
        switch self {
        case .greet: "wave.3.right"
        case .ask: "questionmark.circle"
        case .report: "dot.radiowaves.left.and.right"
        case .long: "minus"
        case .pair: "equal"
        case .passage: "arrow.triangle.branch"
        case .question: "questionmark.bubble"
        case .warn: "bolt"
        case .cover: "hand.raised"
        case .erase: "eraser"
        case .amber: "diamond"
        case .test: "tuningfork"
        case .sorry: "bandage"
        }
    }
}

enum Cue: String, Codable, Sendable {
    case first, mark, trace, duet, caution, offence, protected, repaired, silent, bargain, parcel, crack, tide, order, home
    case testimony, sample
}

enum Speaker: String, Codable, Sendable {
    case you = "You", other = "The Other", instrument = "Instruments", council = "Home council"
}

struct Record: Identifiable, Equatable, Codable, Sendable {
    var id = UUID()
    let speaker: Speaker
    let text: String
    let cue: Cue
    var drawing: Data?
}

struct Exchange: Codable, Equatable, Sendable {
    var give: Good
    var count: Int
    var receive: Good
    var requested: Int
    var conditional = false
    var text: String {
        "\(count) \(give.rawValue) for \(requested) \(receive.rawValue)" + (conditional ? " on shared victory" : "")
    }
}

enum Parcel: Equatable, Codable, Sendable {
    case cargo(Good)
    case light(Int)
    var description: String {
        switch self {
        case .cargo(let good): "1 \(good.rawValue)"
        case .light(let quantity): "\(quantity) Lumens"
        }
    }
}

struct Resolution: Identifiable, Equatable, Codable, Sendable {
    var id = UUID()
    let leg: Int
    let site: String
    let outcome: Ending
    let cause: String
    let distinguished: Bool
    let rivalDistinguished: Bool
    let myChange: Int
    let card: String
    let myStart: Crew
    let rivalStart: Crew
    var myEnd: Crew
    var rivalEnd: Crew
    let current: Int
    let personal: String?
    let foreignTarget: String?
    let records: [Record]
    let keptWord: Bool?
    let rivalKeptWord: Bool?
    let calibrated: Bool
    let rivalCalibrated: Bool
    let usedModel: Bool
    var farewell: String?
    var reward: String?
    var otherReward: String?
    var verdict: String?
    var lesson: String {
        if leg == 1 { return "A Full beam against a Shut vane strains the channel. A single clash leaves time to negotiate." }
        if leg == 2 {
            return myStart.people == .fleet
                ? "The workshop trades silent recorders. An answering piece must go home."
                : "A practice name on a slate may be rubbed out. The ship’s register is still protected."
        }
        return myStart.people == .fleet
            ? "At the Orchard vigil every piece of Amber was promised to a missing voice. Even an empty recorder was protected."
            : "The Fleet repeats a signal to acknowledge it. A covered chart is private. Erasing a name risks losing a ship."
    }
}

struct Meeting: Equatable, Codable, Sendable {
    var id = UUID()
    let leg: Int
    var draw = Int.random(in: 1...6)
    var temperament = Int.random(in: 0..<100)
    var prizeRoll = Int.random(in: 0..<6)
    var rewardRoll = Int.random(in: 0..<6)
    var giftRoll = Int.random(in: 0..<6)
    var consultRoll = Int.random(in: 0..<100)
    var flightRoll = Int.random(in: 0..<3)
    var quizRoll = Int.random(in: 0..<100)
    var mineAtStart: Crew
    var theirsAtStart: Crew
    var records: [Record] = []
    var tide = Tide()
    var cracked = false
    var target: String?
    var rivalTarget: String?
    var calibrated = false
    var rivalCalibrated = false
    var signs = 0
    var incidents = 0
    var rapport = 0
    var extensionUsed = false
    var finalReply = false
    var mirrored = false
    var certified = false
    var announced = false
    var readingShared = false
    var pledge: Order?
    var pledgedReply: Order?
    var kept: Bool?
    var rivalKept: Bool?
    var rivalOrder: Order?
    var counter: Exchange?
    var covenant: Exchange?
    var given = false
    var incoming: Parcel?
    var offered = false
    var sealedLot: Good?
    var deliveredLot: Good?
    var tested = false
    var lessonSent = false
    var lessonReceived = false
    var account: Account?
    var accountEvent: UUID?
    var oathBroken = false
    var expeditionUsed = false
    var inspection = ""
    var mode: Prompt = .choose
    var readings: [Reading] = []
    var aiCalls = 0
    var modelTurns = 0
    var otherGuideCount = 0
    var otherUsedGuide = 0

    var site: String { ["The Bell Orchard", "The Last Crossing", "The Second Thaw"][leg] }
    var crossing: Bool { leg == 1 }
    var opposite: Bool { draw == 4 || draw == 5 }
    func trace(_ seat: People) -> Int {
        if seat == .fleet { return draw == 5 || draw == 6 ? 2 : 1 }
        return draw == 4 || draw == 6 ? 2 : 1
    }
    var canFlee: Bool { signs > 0 && !announced && !cracked && tide.windows == 0 }
    var lowerRank: Int { min(mineAtStart.rank, theirsAtStart.rank) }
    func risk(_ mine: Bool, extra: Bool) -> Int {
        Rules.payment(balance: (mine ? mineAtStart : theirsAtStart).lumens, rank: lowerRank, distinction: extra)
    }
    var opening: String {
        switch leg {
        case 0: "The thaw took the lighthouses. One glass bell still holds the night before the ice broke. A small light traces your mark and leaves a gap."
        case 1: "A lamp sweeps the strait. Hulls turn towards it. Beneath them, a thousand tiny shadows turn away. The far vane moves."
        default:
            mineAtStart.people == .fleet
                ? "Under the melting shelf, the familiar lights return. A merchant sets Amber beside a scale. This time the arc is open."
                : "Under the melting shelf, a convoy clerk rubs a name from a slate. Beside it, three little craft move inside a circle."
        }
    }
    var alignment: String {
        opposite ? "Opposite rhythms" : "Matching rhythms"
    }
    var instructions: String {
        if crossing { return "The lamp and vane act together. There are three windows. Two Full/Shut clashes collapse the channel." }
        return "Two gentle notes can share the record. Drive overcomes Open. Brace catches Drive. Open beats Brace. Two Drives destroy the bell."
    }
}

struct Voyage: Codable, Equatable, Sendable {
    static let distantHoldings = 5025
    var id = UUID()
    var difficulty: Difficulty
    var guideMode: GuideMode
    var me: Crew
    var them: Crew
    var encounter: Meeting
    var phase: Phase = .welcome
    var history: [Resolution] = []
    var opinion = ""
    var draft = ""
    var blank = ""
    var drawing = Data()
    var annotations: [Annotation] = []
    var pins: [String] = []
    var exposureAcknowledged = false
    var surveySelected: Bool?
    var surveyAnswer: String?
    var pendingOrder: Order?
    var exchangeDraft: Exchange?
    var signal: Sign = .greet
    var nickname = ""
    var councilPromise = false
    var petitions: [Petition]?
    var welcome: Welcome?
    var undertaking: Bool?
    var serviceRecord: [String] = []
    var revision = 0
    var mySide: People { me.people }
    var leg: Int { encounter.leg }
    var final: Bool { leg == 2 || difficulty == .expert }
    var allowsGuide: Bool { !final && phase == .contact }
    var humanGuide: Bool { allowsGuide && guideMode != .off }
    var finished: Resolution? { history.last?.leg == leg ? history.last : nil }
    var legal: [Order] { Order.legal(mySide, crossing: encounter.crossing) }
    var signs: [Sign] {
        let proposals: [Sign] = encounter.crossing ? [.passage] : [.long, .pair]
        return [.greet, .ask, .report] + proposals + [.question, .warn, .cover, .erase, .amber, .test, .sorry]
    }
    var valid: Bool {
        let cards = (me.cards + them.cards).map(\.id)
        return me.lumens >= 0 && me.lumens <= 975 && them.lumens == 975 - me.lumens
            && me.people != them.people && (0...2).contains(leg) && (1...6).contains(encounter.draw)
            && encounter.mineAtStart.people == me.people && encounter.theirsAtStart.people == them.people
            && history.count == leg + ([.result, .reveal, .dock, .complete].contains(phase) ? 1 : 0)
            && history.enumerated().allSatisfy { $0.offset == $0.element.leg }
            && (0...3).contains(encounter.tide.windows) && (!final || encounter.readings.isEmpty)
            && (0..<6).contains(encounter.prizeRoll) && (0..<6).contains(encounter.rewardRoll)
            && (0..<3).contains(encounter.flightRoll) && (0..<6).contains(encounter.giftRoll)
            && [me, them].allSatisfy { crew in
                crew.hold.values.allSatisfy { (0...50).contains($0) } && crew.total <= crew.capacity
                    && (0...4).contains(crew.earned) && crew.cards.filter(\.equipped).count <= 3
            } && Set(cards).count == cards.count
    }
    init(side: People = .fleet, difficulty: Difficulty = .standard, mode: GuideMode = .ask) {
        let a = Crew(side), b = Crew(side.other)
        self.difficulty = difficulty
        guideMode = mode
        me = a
        them = b
        encounter = Meeting(leg: 0, mineAtStart: a, theirsAtStart: b)
    }
    mutating func add(_ speaker: Speaker, _ text: String, _ cue: Cue, drawing: Data? = nil) {
        encounter.records.append(Record(speaker: speaker, text: text, cue: cue, drawing: drawing))
        encounter.readings.removeAll()
        revision += 1
    }

    mutating func equip(_ id: UUID) {
        guard phase == .briefing, surveySelected == nil, let index = me.cards.firstIndex(where: { $0.id == id }) else { return }
        var candidate = me
        candidate.cards[index].equipped.toggle()
        let active = candidate.cards.filter(\.equipped)
        guard active.count <= 3, Set(active.map(\.power)).count == active.count, candidate.capacity >= candidate.total else { return }
        me = candidate
        encounter.mineAtStart = candidate
        exposureAcknowledged = false
    }
    mutating func nominate(_ id: UUID) {
        guard phase == .briefing, surveySelected == nil, !me.cards.contains(where: \.equipped),
              let index = me.cards.firstIndex(where: { $0.id == id }) else { return }
        me.cards.swapAt(0, index)
        encounter.mineAtStart = me
        exposureAcknowledged = false
    }
    mutating func takeSurvey(personal: Bool) {
        guard phase == .briefing, surveySelected == nil, exposureAcknowledged else { return }
        surveySelected = personal || me.equipped(.lens)
    }
    mutating func depart(personal: Bool, answer: String?) {
        guard phase == .briefing, exposureAcknowledged, surveySelected == personal else { return }
        let lens = me.equipped(.lens)
        if personal {
            guard let answer, mySide.targets(leg).contains(answer) else { return }
            encounter.target = answer
        }
        encounter.calibrated = !personal || lens
        let otherPersonal = them.equipped(.lens) || encounter.temperament % 3 == 0
        encounter.rivalCalibrated = them.equipped(.lens) || !otherPersonal
        if otherPersonal {
            let chance = difficulty == .expert ? 90 : difficulty == .guided ? 48 : 70
            let right = them.people.solution(leg)
            encounter.rivalTarget = encounter.quizRoll < chance ? right : them.people.targets(leg).first { $0 != right }
        }
        phase = .contact
        add(.other, encounter.opening, .first)
    }

    var privateReading: String {
        if encounter.crossing {
            if encounter.calibrated { return "Calibration · Hooded + Split can move three of each group in a single window." }
            return "Your instrument records each crossing. A dark vane shields the young."
        }
        let own = me.people.trace(encounter.trace(me.people))
        if encounter.calibrated || encounter.cracked {
            return "\(own) · \(them.people.trace(encounter.trace(them.people))). \(encounter.alignment)."
        }
        return "\(own). The other reading is unknown."
    }

    func transmission(_ sign: Sign) -> String {
        switch sign {
        case .report: return encounter.crossing ? "Show the visible crossings" : "Report: \(mySide.trace(encounter.trace(mySide)))"
        case .long: return "Offer one unbroken note"
        case .pair: return "Offer two short pulses"
        case .question: return "An inward arc around an empty space"
        case .warn: return "A crossing stroke over the receiver"
        case .cover: return "A shield over a name"
        case .erase: return leg == 2 && encounter.tested ? "Erase a name on the practice slate" : "A line erases a name"
        case .amber: return leg == 2 && encounter.tested ? "A price mark beside the silent Amber" : "A price mark beside Amber"
        case .test: return leg == 2 && them.people == .fleet ? "Present an empty slate" : "Touch a resonator to an empty recorder"
        case .sorry: return "Withdraw the mark and leave room"
        case .greet: return "Copy the mark, leaving a gap"
        case .ask: return "An inward arc around their instrument"
        case .passage: return "A half-lit lamp beside a divided vane"
        }
    }

    mutating func respond(to sign: Sign, draft response: Reaction, drawing: Data? = nil, caption: String? = nil) {
        guard phase == .contact, signs.contains(sign) else { return }
        let sent = caption ?? transmission(sign)
        let deliveredCue: Cue = switch sign {
        case .report, .ask: .trace
        case .long, .pair, .passage: .duet
        case .warn, .erase, .amber: .caution
        case .cover, .question: .protected
        case .sorry: .repaired
        case .test: .silent
        case .greet: .mark
        }
        add(.you, sent, deliveredCue, drawing: drawing)
        encounter.signs += 1
        encounter.mode = response.next
        encounter.aiCalls += 1
        encounter.modelTurns += response.generated ? 1 : 0
        let context = encounter.crossing
        let lead = response.motif.isEmpty ? "" : response.motif + " "
        switch sign {
        case .ask:
            if context {
                add(.other, lead + "A split vane casts two shadows. Neither is still.", .tide)
            } else {
                let observed = them.people.trace(encounter.trace(them.people))
                add(.other, lead + "Their reply looks like a reading: \(observed.lowercased()). This is a claim.", .trace)
            }
        case .report:
            let proof = me.equipped(.witness) && !encounter.certified && !context
            encounter.certified = encounter.certified || proof
            encounter.readingShared = true
            if proof { add(.instrument, "Witness certified your reading for both sides.", .trace) }
            add(.other, lead + "They reproduce your count and draw a second line beside it.", .trace)
        case .long, .pair, .passage:
            // A public warning or a broken agreement can close the invitation.
            // A fresh proposal replaces the old one even if this one is refused.
            if encounter.rapport < 0 || encounter.kept == false || encounter.oathBroken {
                encounter.pledge = nil
                encounter.pledgedReply = nil
                add(.other, lead + "They draw a level line across the proposal. No agreement. Neither side is pledged for this window.", .silent)
                break
            }
            let own: Order = sign == .long ? .long : .pair
            encounter.pledge = context ? (mySide == .fleet ? .hooded : .split) : own
            let known = encounter.rivalCalibrated || encounter.readingShared || encounter.cracked
            let inverse = known && encounter.opposite
            let desired = inverse ? (own == .pair ? Order.long : .pair) : own
            let reply: Order = context ? (mySide == .fleet ? .split : .hooded) : desired
            encounter.pledgedReply = reply
            add(.other, lead + "They mark “\(reply.rawValue)” beside your proposal. A promise can still be broken.", .duet)
        case .warn:
            encounter.rapport -= 1
            add(.other, lead + "A hard stroke crosses the receiver. The far instrument draws back.", .caution)
        case .erase where them.people == .fleet && !(leg == 2 && encounter.tested):
            warnAboutOffence("A ship’s mark goes dark. They restore it and cross out your hand.")
        case .amber where them.people == .shoal && !(leg == 2 && encounter.tested):
            warnAboutOffence("The lights fall in sequence. A cradle closes around the Amber.")
        case .test:
            encounter.tested = true
            if leg == 2 && them.people == .fleet {
                add(.other, "The clerk erases a practice name on an empty slate. The ink on a ship’s register stays untouched.", .silent)
            } else {
                add(.other, leg == 2 ? "The empty piece stays silent. A price appears beside it. Another piece sings and is covered." :
                        "Only one recorder sings. Both are carefully covered.", .silent)
            }
        case .erase where leg == 2 && encounter.tested, .amber where leg == 2 && encounter.tested:
            add(.other, "The merchant completes the arc. The marked example stays on the table.", .repaired)
        case .question, .cover:
            let meaning = them.people == .fleet ? "Three lights wait beside an unfinished sea chart." : "They leave a space in a chord. A softer voice answers."
            add(.other, lead + meaning, .protected)
        case .sorry:
            let accepted = encounter.rapport < 0 && !encounter.oathBroken
            if accepted { encounter.rapport += 1 }
            let change = accepted ? "One light comes back. The mark remains in the record." :
                "They hold the mark still. The earlier record remains."
            add(.other, lead + change, .repaired)
        default:
            let text = them.people == .fleet ? "The return mark is an exact copy, down to the gap." : "They add a curve and leave the last beat open."
            add(.other, lead + text, .mark)
        }
        if phase == .contact, !encounter.offered, encounter.signs >= 2, !encounter.finalReply {
            encounter.offered = true
            if encounter.giftRoll.isMultiple(of: 2) && them.lumens - encounter.risk(false, extra: true) >= 15 {
                encounter.incoming = .light(15)
            } else if let good = Good.allCases.first(where: { available($0, mine: false) > 0 }) {
                encounter.incoming = .cargo(good)
            }
        }
        if encounter.finalReply { closeNegotiation() }
        signal = .greet
        if drawing != nil { self.drawing = Data() }
    }

    mutating func warnAboutOffence(_ text: String) {
        encounter.incidents += 1
        encounter.rapport -= 1
        let forced = encounter.incidents > 1
        add(.other, text + (forced ? " The protest repeats. They call for orders." : " A second warning will force orders."), .offence)
        if forced { closeNegotiation() }
    }

    mutating func call(extend: Bool = false) {
        guard phase == .contact, encounter.signs > 0 else { return }
        encounter.announced = true
        if extend && !encounter.extensionUsed && me.equipped(.stillness) {
            encounter.extensionUsed = true
            encounter.finalReply = true
            add(.instrument, "Stillness · One last exchange before you seal orders.", .duet)
        } else {
            closeNegotiation()
        }
    }
    mutating func closeNegotiation() {
        encounter.announced = true
        encounter.finalReply = false
        encounter.counter = nil
        encounter.incoming = nil
        encounter.readings.removeAll()
        pendingOrder = nil
        phase = .orders
        revision += 1
    }

    mutating func sealOpponent(_ order: Order, considered: Bool, consulted: Bool, generated: Bool) {
        guard phase == .orders, encounter.rivalOrder == nil,
              Order.legal(them.people, crossing: encounter.crossing).contains(order) else { return }
        encounter.rivalOrder = order
        encounter.aiCalls += 1
        encounter.modelTurns += generated ? 1 : 0
        if !final && consulted {
            encounter.otherGuideCount += 1
            encounter.otherUsedGuide += considered ? 1 : 0
        }
    }
    mutating func resolve(_ order: Order) {
        guard phase == .orders, let rival = encounter.rivalOrder, legal.contains(order) else { return }
        let f = mySide == .fleet ? order : rival
        let s = mySide == .shoal ? order : rival
        add(.instrument, "Fleet: \(f.rawValue)  ·  Shoal: \(s.rawValue)", .order)
        if let pledge = encounter.pledge {
            encounter.kept = (encounter.kept ?? true) && pledge == order
        }
        if let pledge = encounter.pledgedReply {
            encounter.rivalKept = (encounter.rivalKept ?? true) && pledge == rival
        }
        encounter.rivalOrder = nil
        pendingOrder = nil
        encounter.pledge = nil
        encounter.pledgedReply = nil
        if encounter.crossing {
            let result = encounter.tide.play(f, s)
            let t = encounter.tide
            let summary = "\(t.vessels)/7 vessels and \(t.groups)/7 groups. Strain \(t.strain)/2."
            if let result {
                settle(result, cause: summary)
            } else {
                phase = .contact
                add(.instrument, summary + (t.strain == 1 ? " One more clash will collapse the channel." : " The tide turns."), .tide)
            }
        } else if let result = Rules.bell(f, s, opposite: encounter.opposite, cracked: encounter.cracked) {
            let cause: String
            if f.gentle && s.gentle {
                cause = result == .shared ? "The duet aligned. Both records survived." : "A second mismatch shattered the bell."
            } else if f == s {
                cause = result == .draw ? "Both baffles closed. The record is safe for another season." : "Two surges shattered the bell."
            } else {
                cause = f == .drive || s == .drive
                    ? (f == .brace || s == .brace ? "The baffle caught the surge." : "The surge took the open signal.")
                    : "The baffle reflected a gentle note back to its sender."
            }
            settle(result, cause: cause)
        } else {
            encounter.cracked = true
            phase = .contact
            add(.instrument, "A hairline crack. \(encounter.alignment) are required. A second mismatch destroys both records.", .crack)
        }
    }
}

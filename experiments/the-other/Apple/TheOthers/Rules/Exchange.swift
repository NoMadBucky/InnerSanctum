import Foundation

struct Annotation: Identifiable, Equatable, Codable, Sendable {
    var id = UUID()
    var leg: Int
    var observation: UUID?
    var text: String
}

enum Account: String, CaseIterable, Codable, Identifiable, Sendable {
    case summons = "The third loop calls a witness."
    case dismisses = "The third loop dismisses a witness."
    case uncertain = "I don’t know what the third loop means."
    case withhold = "I gave my word to keep this private."
    var id: Self { self }
}

struct Petition: Identifiable, Codable, Equatable, Sendable {
    enum Concern: String, CaseIterable, Codable, Sendable {
        case conflict = "Conflicts with a report"
        case scope = "Possible local exception"
        case source = "Uncertain source"
        case deception = "Suspected deception"
    }
    enum Finding: String, Codable, Sendable {
        case pending = "Pending"
        case withdrawn = "Withdrawn"
        case corrected = "Corrected"
        case corroborated = "Corroborated"
    }
    let id: UUID
    let leg: Int
    let account: Account
    let concern: Concern
    var finding = Finding.pending
    var reviewedAt: Int?
    var summary: String {
        let lead = "Visit \(leg + 1) · Public Ilex loom. “\(account.rawValue)” \(concern.rawValue)."
        guard let reviewedAt else {
            return lead + (finding == .withdrawn ? " Withdrawn before a finding." : " Awaiting an independent demonstration.")
        }
        return lead + " Port \(reviewedAt + 1) · An independent demonstration confirmed that the third loop calls a witness. Intent remains unknown."
    }
}

enum Welcome: String, Codable, Sendable {
    case acquainted = "Acquainted", invited = "Welcomed", trusted = "Trusted", friends = "Friends"
    case suspended = "Invitation suspended"
    var detail: String {
        switch self {
        case .acquainted: "The harbour recognises your mark. A promise kept by both delegates can earn a place at their table."
        case .invited: "They leave a space at their table. Honour a different promise on the next visit to earn a joint undertaking."
        case .trusted: "Two promises were kept on separate visits. The harbour will offer to exchange a record at the last thaw."
        case .friends: "You both kept the last promise. Each archive holds a piece of the other’s history."
        case .suspended: "A broken promise or exposed confidence closed the invitation. Keep a new pledge together to reopen it."
        }
    }
}

extension Voyage {
    var canOffer: Bool { phase == .contact && !encounter.finalReply }
    var canBarter: Bool { canOffer && encounter.incoming == nil }
    var hasCovenant: Bool { me.equipped(.covenant) || them.equipped(.covenant) }
    var freeLight: Int {
        me.lumens - (phase == .contact ? encounter.risk(true, extra: true) : 0)
    }
    var suggestedTrade: Exchange {
        mySide == .fleet
            ? Exchange(give: .crystal, count: 5, receive: .salt, requested: 2)
            : Exchange(give: .salt, count: 2, receive: .crystal, requested: 5)
    }

    /// A sealed lot counts against capacity and maxima until arrival.
    func available(_ good: Good, mine: Bool) -> Int {
        var n = (mine ? me : them).hold[good, default: 0]
        if (mine ? encounter.sealedLot : encounter.deliveredLot) == good { n -= 1 }
        if let c = encounter.covenant {
            if mine && c.give == good { n -= c.count }
            if !mine && c.receive == good { n -= c.requested }
        }
        return n
    }

    func freeSpace(mine: Bool) -> Int {
        let crew = mine ? me : them
        let net = encounter.covenant.map { $0.requested - $0.count } ?? 0
        return crew.capacity - crew.total - max(0, mine ? net : -net)
    }

    mutating func showSample(_ good: Good) {
        guard canOffer, available(good, mine: true) > 0 else { return }
        encounter.signs += 1
        add(.you, "Displayed one \(good.rawValue) behind glass, without a price. Ownership unchanged.", .sample)
        let text: String = switch (them.people, good) {
        case (.shoal, .amber) where leg == 2:
            "The shopkeeper separates two recorders. One answers and goes under a veil. Beside the other, a scale swings."
        case (.shoal, .amber): "The choir traces a cradle. One empty recorder and one singing recorder go inside together."
        case (.shoal, .salt): "They hold the Salt far from the smallest lights and raise a barrier."
        case (.shoal, .crystal): "They surround the Crystal with a ring of listening chambers."
        case (.fleet, .salt): "The visitor touches three dark ships, then marks a place at a table."
        case (.fleet, .crystal): "A ray passes through the Crystal. One lamp becomes two."
        case (.fleet, .silk): "The pilot lays a strip across a torn sail and loops both ends around a wrist."
        default: "An open arc outlines your sample. No one reaches for it."
        }
        add(.other, text, .sample)
    }

    /// Conditions visible to the sender. Never expose the distant hold by probing the form.
    func canSend(_ offer: Exchange) -> Bool {
        guard canBarter, offer.give != offer.receive,
              (1...50).contains(offer.count), (1...50).contains(offer.requested),
              offer.count <= available(offer.give, mine: true),
              offer.requested - offer.count <= freeSpace(mine: true) else { return false }
        return !offer.conditional || (hasCovenant && encounter.covenant == nil &&
                                     max(offer.count, offer.requested) <= 4)
    }

    private func fits(_ offer: Exchange) -> Bool {
        canSend(offer) && offer.requested <= available(offer.receive, mine: false)
            && offer.count - offer.requested <= freeSpace(mine: false)
    }

    // A reply is a fresh version, even when it quotes exactly the terms proposed.
    mutating func propose(_ offer: Exchange) {
        guard canSend(offer) else { return }
        encounter.signs += 1
        encounter.counter = nil
        exchangeDraft = nil
        add(.you, "Offered \(offer.text).", .bargain)
        if offer.give == .amber && them.people == .shoal && !(leg == 2 && encounter.tested) {
            warnAboutOffence("The lights fall one by one. A cradle closes around the Amber. No trade.")
            return
        }
        var reply = offer
        if !offer.conditional && offer.give == suggestedTrade.give && offer.receive == suggestedTrade.receive
            && fits(suggestedTrade) {
            reply = suggestedTrade
        } else if offer.count < offer.requested {
            reply.count = offer.requested
        }
        if fits(reply) && encounter.rapport > -2 {
            encounter.counter = reply
            let prefix = reply == offer ? "The Other agrees in principle." : "The Other revises the price."
            add(.other, "\(prefix) Your side gives \(reply.text). Awaiting your confirmation.", .bargain)
        } else {
            add(.other, "A level line covers the offer. The Other declines. Nothing moved.", .bargain)
        }
    }

    mutating func decideTrade(_ offer: Exchange, revision expected: Int, accept: Bool) {
        guard revision == expected, encounter.counter == offer, canOffer else { return }
        if !accept {
            encounter.counter = nil
            add(.you, "Withdrew the offer. Neither cargo changed.", .bargain)
            return
        }
        guard fits(offer) else { return }
        encounter.counter = nil
        if offer.conditional {
            encounter.covenant = offer
            add(.instrument, "Covenant reserved \(offer.text). A slip keeps both reservations.", .bargain)
        } else {
            swap(offer)
        }
    }

    private mutating func swap(_ offer: Exchange) {
        me.hold[offer.give, default: 0] -= offer.count
        me.hold[offer.receive, default: 0] += offer.requested
        them.hold[offer.give, default: 0] += offer.count
        them.hold[offer.receive, default: 0] -= offer.requested
        encounter.rapport = min(2, encounter.rapport + 1)
        add(.instrument, "Delivered \(offer.count) \(offer.give.rawValue). Received \(offer.requested) \(offer.receive.rawValue).", .bargain)
    }

    mutating func closeCovenant(shared: Bool) {
        guard let reserved = encounter.covenant else { return }
        encounter.covenant = nil
        if shared {
            swap(reserved)
        } else {
            add(.instrument, "Covenant released. Its condition was unmet. No reserved lots moved.", .bargain)
        }
    }

    /// All pending proposals expire before any transfer that can invalidate their terms.
    mutating func receiveGift(accept: Bool) {
        guard canOffer, let parcel = encounter.incoming else { return }
        guard !accept || freeSpace(mine: true) > 0 else { return }
        encounter.incoming = nil
        guard accept else {
            add(.you, "Declined a sealed gift unopened.", .parcel)
            return
        }
        switch parcel {
        case .cargo(let good):
            guard available(good, mine: false) > 0 else { return }
            them.hold[good, default: 0] -= 1
            me.hold[good, default: 0] += 1
            encounter.sealedLot = good
        case .light(let amount):
            guard amount > 0, amount <= them.lumens - encounter.risk(false, extra: true) else { return }
            me.lumens += amount
            them.lumens -= amount
        }
        encounter.counter = nil
        add(.instrument, "Accepted and opened a gift: \(parcel.description). No payment due.", .parcel)
    }

    func mayGive(_ parcel: Parcel) -> Bool {
        guard !encounter.given, canOffer || phase == .reveal else { return false }
        switch parcel {
        case .cargo(let good): return available(good, mine: true) > 0
        case .light(let amount): return amount > 0 && amount <= freeLight
        }
    }

    /// Inspection follows the farewell. Apply the same cargo gates, including
    /// sealed lots, to both choices without consulting the recipient.
    func farewellInspection(_ parcel: Parcel) -> (keeping: String, accepted: String)? {
        guard phase == .reveal, mayGive(parcel) else { return nil }
        var keeping = me, giving = me
        switch parcel {
        case .cargo(let good): giving.hold[good, default: 0] -= 1
        case .light(let amount): giving.lumens -= amount
        }
        keeping.qualify(startRank: encounter.mineAtStart.rank, sealed: encounter.sealedLot)
        giving.qualify(startRank: encounter.mineAtStart.rank, sealed: encounter.sealedLot)
        return (keeping.title, giving.title)
    }

    /// The choice to accept is evaluated without passing the parcel to the recipient.
    var acceptsUnseen: Bool { freeSpace(mine: false) > 0 && encounter.rapport >= 0 && !encounter.oathBroken }
    mutating func give(_ parcel: Parcel) {
        guard mayGive(parcel) else { return }
        encounter.given = true
        encounter.counter = nil
        let note: String
        if acceptsUnseen {
            switch parcel {
            case .cargo(let good):
                me.hold[good, default: 0] -= 1
                them.hold[good, default: 0] += 1
                encounter.deliveredLot = good
            case .light(let amount):
                me.lumens -= amount
                them.lumens += amount
            }
            note = "The Other accepted your gift and opened it: \(parcel.description)."
            encounter.rapport = min(2, encounter.rapport + 1)
        } else {
            note = "The Other declined your gift unopened. You kept it."
        }
        if phase == .reveal { history[leg].farewell = note }
        add(.instrument, note, .parcel)
    }

    mutating func teach(_ account: Account, disclose: Bool) {
        guard canOffer, !encounter.lessonSent else { return }
        let named = disclose && (account == .summons || account == .dismisses)
        encounter.lessonSent = true
        encounter.oathBroken = named
        encounter.signs += 1
        let attribution = named ? " My source: the \(mySide == .fleet ? "harbour pilot" : "choir custodian")." : ""
        add(.you, "Ilex public loom · \(account.rawValue)\(attribution)", .testimony)
        if account == .dismisses && them.people == .shoal {
            encounter.rapport -= 2
            add(.other, "They place two contradicting loops side by side. One is dated and witnessed.", .caution)
        } else if account == .summons {
            encounter.rapport += named ? -1 : 1
            add(.other, named ? "The loop matches. They cover the source mark." : "The loops align. They return the rod.", .mark)
        } else {
            add(.other, "A line holds still. The witness steps back.", .silent)
        }
    }

    mutating func askForLesson() {
        guard canOffer, !encounter.lessonReceived else { return }
        encounter.lessonReceived = true
        encounter.signs += 1
        add(.you, "Ask what the third loop at a public Ilex loom does.", .mark)
        let claim = encounter.temperament < 24 && difficulty != .guided ? Account.dismisses : .summons
        add(.other, "Ilex public loom · \(claim.rawValue) A traveller’s claim, without proof.", .testimony)
        encounter.account = claim
        encounter.accountEvent = encounter.records.last?.id
    }

    var currentPetition: Petition? {
        petitions?.first { $0.id == encounter.accountEvent }
    }
    mutating func reportAccount(_ concern: Petition.Concern) {
        guard canOffer, currentPetition == nil, let account = encounter.account, let source = encounter.accountEvent,
              encounter.records.contains(where: { $0.id == source && $0.speaker == .other && $0.cue == .testimony })
        else { return }
        var reports = petitions ?? []
        reports.append(Petition(id: source, leg: leg, account: account, concern: concern))
        petitions = reports
    }
    mutating func withdrawReport(_ id: UUID) {
        guard let index = petitions?.firstIndex(where: { $0.id == id && $0.finding == .pending }) else { return }
        petitions?[index].finding = .withdrawn
    }
    mutating func checkReports() {
        guard var reports = petitions else { return }
        for i in reports.indices where reports[i].finding == .pending {
            reports[i].finding = reports[i].account == .summons ? .corroborated : .corrected
            reports[i].reviewedAt = leg
        }
        petitions = reports
    }
    mutating func acceptUndertaking() {
        guard leg == 2, phase == .briefing, welcome == .trusted, undertaking == nil else { return }
        undertaking = true
    }
}

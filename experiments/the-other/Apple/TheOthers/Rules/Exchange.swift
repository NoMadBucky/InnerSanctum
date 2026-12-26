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
        add(.you, "Ilex public loom · \(account.rawValue)\(attribution)", .mark)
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
        add(.other, "Ilex public loom · \(claim.rawValue) A traveller’s claim, without proof.", .mark)
    }
}

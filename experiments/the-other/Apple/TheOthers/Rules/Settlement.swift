import Foundation

enum Prize: Sendable, Equatable {
    case card(Power)
    case lots(Good, Int)
}

enum Motion: String, CaseIterable, Sendable, Identifiable {
    case shelter = "Protect the witness"
    case report = "Publish the full record"
    case investigate = "Reserve the next survey"
    var id: Self { self }
    var effect: String {
        switch self {
        case .shelter: "Keep the witness anonymous. The council gives one service point. You keep your next expedition."
        case .report: "Name the witness for the enquiry. Gain three service points, but lose the confidence of the family at the next meeting."
        case .investigate: "Spend this port’s expedition to verify the original ceremony. Add a dated correction and two service points."
        }
    }
}

extension Voyage {
    var winningPowers: [Power] {
        let powers = Power.allCases
        let first = encounter.rewardRoll
        return finished?.distinguished == true
            ? [powers[first], powers[(first + 3) % powers.count]]
            : [powers[first]]
    }
    var winningLots: Int { min(finished?.distinguished == true ? 6 : 4, me.capacity - me.total) }
    var rewardDue: Bool { finished?.outcome == .shared && finished?.reward == nil }
    var homeHoldings: Int { me.lumens + (mySide == .fleet ? 625 : 360) }
    var disclosedHistory: [Resolution] {
        phase == .result ? Array(history.dropLast()) : history
    }
    var maySurrender: Bool { phase == .orders && encounter.rivalOrder == nil }
    var standingOrder: String {
        let other = them.people.short
        let award = encounter.risk(false, extra: true)
        let risk = encounter.risk(true, extra: true)
        return "Sole win: +\(encounter.risk(false, extra: false)) or +\(award) with distinction. Sole \(other) win: −\(encounter.risk(true, extra: false)) or −\(risk). All other outcomes move zero Lumens."
    }

    mutating func withdraw() {
        let flight = phase == .contact && encounter.canFlee
        guard flight || maySurrender else { return }
        settle(mySide == .fleet ? .shoal : .fleet,
               cause: flight ? "You fled before the first decision call." : "You surrendered before either order locked.",
               forfeit: true, flight: flight)
    }

    private static func moveCard(from loser: inout Crew, to winner: inout Crew, roll: Int) -> String {
        let exposed = loser.exposed
        guard !exposed.isEmpty else { return "No artifact was exposed." }
        var card = exposed[roll % exposed.count]
        loser.cards.removeAll { $0.id == card.id }
        card.equipped = false
        winner.cards.append(card)
        return "\(card.power.rawValue) passed from \(loser.people.short) to \(winner.people.short) in reserve."
    }

    mutating func settle(_ result: Ending, cause: String, forfeit: Bool = false, flight: Bool = false) {
        guard finished == nil, history.count == leg, phase == .orders || (flight && encounter.canFlee) else { return }
        encounter.counter = nil
        encounter.incoming = nil
        encounter.readings.removeAll()
        closeCovenant(shared: result == .shared)
        let extra = !forfeit && result.won(mySide) && encounter.target == mySide.solution(leg)
        let rivalExtra = !forfeit && result.won(them.people) && encounter.rivalTarget == them.people.solution(leg)
        var card = "No artifact changed hands."
        var change = 0
        if let winner = result.sole {
            let lost = winner != mySide
            let amount = encounter.risk(lost, extra: lost ? rivalExtra : extra)
            change = lost ? -amount : amount
            me.lumens += change
            them.lumens -= change
            if !flight || encounter.flightRoll == 0 {
                let roll = encounter.prizeRoll
                if lost { card = Self.moveCard(from: &me, to: &them, roll: roll) }
                else { card = Self.moveCard(from: &them, to: &me, roll: roll) }
            } else {
                card = "You kept your exposed equipment on the way out."
            }
        }

        var otherReward: String?
        if result == .shared {
            me.routeCount += 1
            them.routeCount += 1
            // The other seat makes its own choice, before learning which reward you prefer.
            let need = Good.allCases.first { good in
                them.hold[good, default: 0] - (encounter.deliveredLot == good ? 1 : 0) < them.next.low[good, default: 0]
            }
            if let good = need, them.total < them.capacity {
                let lots = min(rivalExtra ? 6 : 4, them.capacity - them.total)
                them.hold[good, default: 0] += lots
                otherReward = "\(lots) \(good.rawValue)"
            } else {
                let power = Power.allCases[(encounter.rewardRoll + 1) % Power.allCases.count]
                them.cards.append(Artifact(power: power, origin: encounter.site, equipped: false))
                otherReward = power.rawValue
            }
        }
        add(.instrument, cause, .order)
        history.append(Resolution(
            leg: leg, site: encounter.site, outcome: result, cause: cause,
            distinguished: extra, rivalDistinguished: rivalExtra, myChange: change, card: card,
            myStart: encounter.mineAtStart, rivalStart: encounter.theirsAtStart, myEnd: me, rivalEnd: them,
            current: encounter.draw, personal: encounter.target, foreignTarget: encounter.rivalTarget,
            records: encounter.records, keptWord: encounter.kept, rivalKeptWord: encounter.rivalKept,
            calibrated: encounter.calibrated, rivalCalibrated: encounter.rivalCalibrated,
            usedModel: encounter.modelTurns > 0, otherReward: otherReward))
        phase = .result
        pendingOrder = nil
        exchangeDraft = nil
    }

    mutating func claim(_ reward: Prize) {
        guard phase == .result, rewardDue else { return }
        let text: String
        switch reward {
        case .card(let power):
            guard winningPowers.contains(power) else { return }
            me.cards.append(Artifact(power: power, origin: encounter.site, equipped: false))
            text = "\(power.rawValue) · reserve"
        case .lots(let good, let count):
            guard count > 0, count <= winningLots else { return }
            me.hold[good, default: 0] += count
            text = "\(count) \(good.rawValue)"
        }
        history[leg].reward = text
        history[leg].myEnd = me
        revision += 1
    }

    mutating func disclose() {
        guard phase == .result, !rewardDue else { return }
        phase = .reveal
        revision += 1
    }

    mutating func arrive() {
        guard phase == .reveal else { return }
        let earned = me.earned
        me.qualify(startRank: encounter.mineAtStart.rank, sealed: encounter.sealedLot)
        them.qualify(startRank: encounter.theirsAtStart.rank, sealed: encounter.deliveredLot)
        if me.earned > earned {
            encounter.inspection = "The harbour clears your cargo. You earned the rank of \(me.title)."
        } else {
            encounter.inspection = "The harbour records your arrival as \(me.title)."
        }
        if let sealed = encounter.sealedLot {
            encounter.inspection += " The sealed \(sealed.rawValue) counted against limits. It is now cleared for your next expedition."
        }
        encounter.sealedLot = nil
        encounter.deliveredLot = nil
        let service = (encounter.kept == true ? 1 : encounter.kept == false ? -2 : 0) - (encounter.oathBroken ? 2 : 0)
        me.service = min(20, max(0, me.service + service))
        if encounter.oathBroken || encounter.kept == false || encounter.rivalKept == false {
            welcome = .suspended
        } else if encounter.kept == true && encounter.rivalKept == true {
            switch welcome {
            case .trusted where undertaking == true && finished?.outcome == .shared: welcome = .friends
            case .trusted: break
            case .invited: welcome = .trusted
            default: welcome = .invited
            }
        } else if welcome == nil { welcome = .acquainted }
        phase = .dock
        revision += 1
    }

    mutating func rule(_ motion: Motion) {
        guard phase == .dock, finished?.verdict == nil, !encounter.expeditionUsed else { return }
        let consequence: String
        councilPromise = motion == .report
        switch motion {
        case .shelter:
            me.service += 1
            consequence = "The family can stay. A clerk objects that the unsigned record may be doubted."
        case .report:
            me.service += 3
            welcome = .suspended
            consequence = "The clerk publishes the name. The family warns the next receiver that you disclosed a confidence."
        case .investigate:
            encounter.expeditionUsed = true
            me.service += 2
            checkReports()
            consequence = "Ilex confirms the third loop summons a witness at the public loom. Nothing was verified about a private ceremony."
        }
        me.service = min(20, me.service)
        history[leg].verdict = motion.rawValue
        serviceRecord.append("Port \(leg + 1) · \(motion.rawValue). \(consequence)")
        revision += 1
    }

    mutating func refuge(good: Good, discard: Bool) {
        guard phase == .dock, finished?.verdict != nil, !encounter.expeditionUsed else { return }
        let lots = discard ? min(5, me.hold[good, default: 0]) : min(2, me.capacity - me.total)
        guard lots > 0 else { return }
        me.hold[good, default: 0] += discard ? -lots : lots
        encounter.expeditionUsed = true
        let before = me.earned
        me.qualify(startRank: encounter.mineAtStart.rank)
        encounter.inspection += " \(discard ? "Surrendered" : "Salvaged") \(lots) \(good.rawValue)."
        if me.earned > before { encounter.inspection += " Promoted to \(me.title)." }
        revision += 1
    }

    mutating func continueVoyage() {
        guard phase == .dock, finished?.verdict != nil else { return }
        if leg == 2 {
            phase = .complete
        } else {
            let distrust = councilPromise || encounter.oathBroken || encounter.kept == false
            if !them.cards.contains(where: \.equipped), let first = them.cards.first, first.power.cost + them.total <= 50 {
                them.cards[0].equipped = true
            }
            encounter = Meeting(leg: leg + 1, mineAtStart: me, theirsAtStart: them)
            encounter.rapport = distrust ? -1 : (welcome == .invited || welcome == .trusted ? 1 : 0)
            surveyAnswer = nil
            surveySelected = nil
            exposureAcknowledged = false
            phase = .briefing
            signal = .greet
            draft = ""
            blank = ""
            drawing = Data()
            pendingOrder = nil
            exchangeDraft = nil
        }
        revision += 1
    }
}

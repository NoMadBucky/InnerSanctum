import SwiftUI

struct MarketTabs: View {
    @Environment(Pilot.self) var p
    var body: some View {
        @Bindable var p = p
        Picker("Exchange", selection: $p.marketPage) {
            Text("Trade").tag(0)
            Text("Gifts").tag(1)
            Text("Customs").tag(2)
        }.pickerStyle(.segmented).frame(maxWidth: 702, minHeight: 44)
            .padding(.horizontal, 18).padding(.top, 4)
    }
}

struct MarketView: View {
    @Environment(Pilot.self) var p
    var v: Voyage { p.game }
    var body: some View {
        if let record = v.encounter.records.last,
           [.bargain, .parcel, .offence, .mark, .silent, .caution, .sample].contains(record.cue) {
            Block("Last response") {
                Text(record.text)
                if let sign = record.light {
                    Receiver(sign: sign, guided: v.difficulty == .guided && !v.final).id(record.id)
                }
            }
        }
        if v.phase == .reveal {
            PageTitle(tag: "Farewell", title: "One last gift")
            GiftView()
        } else if v.canOffer {
            switch p.marketPage {
            case 0: TradeView()
            case 1: GiftView()
            default: CustomView()
            }
        } else {
            Text("Negotiations have closed. Both sides must choose orders.")
            Action("Read the orders", "lock.open", primary: true) { p.room = nil }
        }
        if v.phase == .contact {
            DisclosureGroup("Inspect my hold") { CargoView(crew: v.me).padding(.top) }
        }
    }
}

struct TradeView: View {
    @Environment(Pilot.self) var p
    @State private var reviewing = false
    @State private var sample: Good = .salt
    @State private var showSample = false
    var v: Voyage { p.game }
    var initialOffer: Exchange {
        let suggested = v.suggestedTrade
        if v.canSend(suggested) { return suggested }
        let good = [suggested.give] + Good.allCases
        let available = good.first { v.available($0, mine: true) > 0 } ?? suggested.give
        return Exchange(give: available, count: 1,
                        receive: available == suggested.receive ? suggested.give : suggested.receive, requested: 1)
    }
    var offer: Binding<Exchange> {
        Binding(get: { v.exchangeDraft ?? initialOffer }, set: { value in
            p.update { $0.exchangeDraft = value }
            reviewing = false
        })
    }
    var body: some View {
        if let contract = v.encounter.covenant {
            Block("Covenant · binding") {
                Text("You give \(contract.text).")
                Aside("Both deliveries are reserved. A slip keeps the Covenant alive.")
            }
        }
        if !v.canBarter {
            Aside("Decide on the sealed gift before changing the hold.", Sea.gold)
            Action("View sealed gift", "gift") { p.marketPage = 1 }
        } else if let terms = v.encounter.counter {
            let version = v.revision
            Block("The Other’s terms") {
                TradeSummary(terms: terms)
                Aside("Confirm this exact version. \(terms.conditional ? "Both sides reserve the goods until settlement." : "Both deliveries are immediate and survive a later loss.")")
                Action(terms.conditional ? "Confirm Covenant" : "Confirm exchange", "checkmark.seal",
                       key: "confirmTrade", primary: true) {
                    p.update { $0.decideTrade(terms, revision: version, accept: true) }
                }
                AdaptivePair {
                    Action("Counter", "arrow.uturn.backward") {
                        p.update { g in
                            g.decideTrade(terms, revision: version, accept: false)
                            g.exchangeDraft = terms
                        }
                    }
                    Action("Decline", "xmark") { p.update { $0.decideTrade(terms, revision: version, accept: false) } }
                }
            }
        } else {
            let draft = offer.wrappedValue
            if reviewing {
                Block("Check your offer") {
                    TradeSummary(terms: draft)
                    Aside("This discloses the proposed lots. A price can cause offence. No goods move until you approve the reply.", Sea.gold)
                    if v.encounter.incidents > 0 {
                        Aside("A second offence after a protest will force orders.", Sea.coral)
                    }
                    Action("Show offer", "arrow.up.right", key: "propose", primary: true) {
                        p.update { $0.propose(draft) }
                        reviewing = false
                    }
                    Action("Edit", "pencil") { reviewing = false }
                }
            } else {
                Block("You give") {
                    GoodsPicker(title: "From your hold", good: offer.give)
                    Stepper("\(draft.count) lots", value: offer.count, in: 1...50)
                    Aside("\(v.available(draft.give, mine: true)) unreserved · \(draft.give.meaning(v.mySide))")
                }
                Block("You request") {
                    GoodsPicker(title: "From the Other", good: offer.receive)
                    Stepper("\(draft.requested) lots", value: offer.requested, in: 1...50)
                    Aside(draft.receive.meaning(v.mySide))
                }
                if v.hasCovenant && v.encounter.covenant == nil {
                    Toggle("Covenant · only on a shared win", isOn: offer.conditional)
                    Aside("Up to four lots per side. The Covenant can be used once.")
                }
                if !v.canSend(draft) {
                    Aside("Check the quantities, hold space and available lots. The goods must differ. A Covenant holds at most four lots each way.", Sea.gold)
                }
                Action("Review trade", "arrow.left.arrow.right", key: "reviewTrade", primary: true) { reviewing = true }
                    .disabled(!v.canSend(draft))
                DisclosureGroup("Show a sample without trading") {
                    VStack(alignment: .leading, spacing: 10) {
                        GoodsPicker(title: "Sample", good: $sample)
                        Aside("The Other will see one lot behind glass. The rest of your hold stays private. You keep the lot.")
                        Action("Show one \(sample.rawValue)", "eye", key: "sample") { showSample = true }
                            .disabled(v.available(sample, mine: true) <= 0)
                            .alert("Display one \(sample.rawValue)?", isPresented: $showSample) {
                                Button("Cancel", role: .cancel) {}
                                Button("Show sample") { p.update { $0.showSample(sample) } }
                            } message: { Text("This sends a signal. No one names a price or moves any goods.") }
                    }.padding(.top, 10)
                }.frame(minHeight: 44)
            }
        }
    }
}

struct GoodsPicker: View {
    let title: String
    @Binding var good: Good
    var body: some View {
        Picker(title, selection: $good) {
            ForEach(Good.allCases) { good in Text(good.rawValue).tag(good) }
        }.frame(minHeight: 44)
    }
}

struct TradeSummary: View {
    @Environment(Pilot.self) var p
    let terms: Exchange
    var body: some View {
        let mine = p.game.me
        let give = mine.hold[terms.give, default: 0]
        let receive = mine.hold[terms.receive, default: 0]
        Text("Give \(terms.text)").font(Sea.subheading)
        CaptionValue(terms.give.rawValue, "\(give) → \(give - terms.count)")
        CaptionValue(terms.receive.rawValue, "\(receive) → \(receive + terms.requested)")
        CaptionValue("Space after delivery", "\(mine.total - terms.count + terms.requested) / \(mine.capacity)")
        Aside("Next rank · \(mine.next.summary)")
        Aside(terms.receive.meaning(mine.people), Sea.gold)
    }
}

struct GiftView: View {
    @Environment(Pilot.self) var p
    @State private var good: Good = .amber
    @State private var money = false
    @State private var quantity = 15
    @State private var seal = false
    var v: Voyage { p.game }
    var parcel: Parcel { money ? .light(quantity) : .cargo(good) }
    var inspection: String? {
        guard let ranks = v.farewellInspection(parcel) else { return nil }
        if ranks.keeping == ranks.accepted { return "At inspection: \(ranks.keeping) either way." }
        return "At inspection: \(ranks.keeping) if you keep it, \(ranks.accepted) if they accept."
    }
    var body: some View {
        if v.encounter.incoming != nil {
            Block("A sealed gift for you") {
                Image(systemName: "gift").font(.largeTitle).foregroundStyle(Sea.gold)
                Text("One material lot or Lumens. There is no price. Accept before opening.")
                Aside("You need one free space. If it’s cargo, it travels sealed through inspection. It can put you above a limit.")
                Action("Accept unseen and open", "seal", key: "acceptGift", primary: true) {
                    p.update { $0.receiveGift(accept: true) }
                }.disabled(v.freeSpace(mine: true) <= 0)
                Action("Decline unopened", "xmark", key: "declineGift") { p.update { $0.receiveGift(accept: false) } }
            }
        }
        if v.encounter.given {
            Aside("You used your gift for this meeting. Declining leaves a parcel unopened.")
        } else {
            Block("Give freely") {
                Aside("One attempt per meeting, including farewell. No condition, price or return obligation. Any pending offer will be withdrawn.")
                Picker("Contents", selection: $money) {
                    Text("One lot").tag(false)
                    Text("Lumens").tag(true)
                }.pickerStyle(.segmented)
                if money {
                    CaptionValue("Available to give", "\(v.freeLight) Lumens")
                    if v.freeLight > 0 {
                        Stepper("\(quantity) Lumens", value: $quantity, in: 1...max(1, v.freeLight))
                        Button("Choose all available") { quantity = v.freeLight }.frame(minHeight: 44)
                        if v.mayGive(parcel) {
                            let remaining = v.me.lumens - quantity
                            let rank = min(v.me.earned, Crew.floors.filter { remaining >= $0 }.count - 1)
                            CaptionValue("If accepted", "\(remaining) Lumens · \(Crew.titles[rank])", Sea.gold)
                        }
                    }
                } else {
                    GoodsPicker(title: "Seal", good: $good)
                    Aside("\(v.available(good, mine: true)) free · \(good.meaning(v.mySide))")
                }
                if let inspection {
                    Aside(inspection, Sea.gold).accessibilityIdentifier("farewellInspection")
                }
                Action("Review gift", "gift", key: "reviewGift", primary: true) { seal = true }
                    .disabled(!v.mayGive(parcel))
                    .alert("Seal \(parcel.description)?", isPresented: $seal) {
                        Button("Cancel", role: .cancel) {}
                        Button("Offer sealed gift") { p.update { $0.give(parcel) } }
                    } message: {
                        Text("If accepted, this transfer is final. The Other cannot see the contents until then." +
                             (inspection.map { "\n\n\($0)" } ?? ""))
                    }
            }
        }
    }
}

struct CustomView: View {
    @Environment(Pilot.self) var p
    @State private var account: Account = .uncertain
    @State private var reveal = false
    @State private var confirm = false
    var body: some View {
        let v = p.game
        PageTitle(tag: "Ilex  /  The public loom", title: "Who answers the third loop?")
        Text("Two loops tighten around the rod. The hand hesitates before the third. Both of you have heard stories about this place.")
        if !v.encounter.lessonReceived {
            Action("Ask for their account", "questionmark.bubble", key: "askAccount") { p.update { $0.askForLesson() } }
        } else if let claim = v.encounter.account {
            AccountReport(claim: claim)
        }
        if !v.encounter.lessonSent {
            Aside("You may invent an account or keep a confidence. The listener may have evidence of their own.")
            ForEach(Account.allCases) { choice in
                Choice(choice.rawValue, icon: "text.bubble", chosen: choice == account) { account = choice }
            }
            if account == .dismisses || account == .summons {
                Toggle("Name my confidential source", isOn: $reveal)
                Aside("This names your fictional witness and leaves a public record of the breach.", Sea.gold)
            }
            Action("Review account", "paperplane", primary: true) { confirm = true }
                .alert("Share this account?", isPresented: $confirm) {
                    Button("Cancel", role: .cancel) {}
                    Button("Transmit") { p.update { $0.teach(account, disclose: reveal) } }
                } message: {
                    Text(account.rawValue + (reveal && [.dismisses, .summons].contains(account) ? " Your source will be named." : " Your source stays private."))
                }
        } else {
            Aside("Your account is in the Chronicle. You can compare it with your inherited reports in the Journal.")
        }
    }
}

struct AccountReport: View {
    @Environment(Pilot.self) var p
    let claim: Account
    @State private var concern = Petition.Concern.conflict
    @State private var confirm = false
    var body: some View {
        Block("Their account · unverified") {
            Text(claim.rawValue).font(Sea.subheading)
            Aside("Compare with home: " + (p.game.mySide == .fleet ? p.game.mySide.inherited[1] : p.game.mySide.inherited[0]))
            if let item = p.game.currentPetition {
                Aside("Council · \(item.finding.rawValue). \(item.summary)").accessibilityIdentifier("accountReceipt")
                if item.finding == .pending {
                    Button("Withdraw report") { p.update { $0.withdrawReport(item.id) } }.frame(minHeight: 44)
                }
            } else {
                Picker("Concern", selection: $concern) {
                    ForEach(Petition.Concern.allCases, id: \.self) { reason in Text(reason.rawValue).tag(reason) }
                }.frame(minHeight: 44)
                Action("Report to my civilization", "building.columns", key: "reportAccount") { confirm = true }
                    .alert("Send a sealed report home?", isPresented: $confirm) {
                        Button("Withhold", role: .cancel) {}
                        Button("Send to council") { p.update { $0.reportAccount(concern) } }
                    } message: {
                        Text("Visit \(p.game.leg + 1) · \(p.game.them.people.short) · Ilex public loom. “\(claim.rawValue)” \(concern.rawValue). The council receives only this account and concern. Your confidential source stays unnamed.")
                    }
                Aside("A report opens an enquiry. A later council can spend an expedition to check the claim. A mistake alone cannot prove a lie.")
            }
        }
    }
}

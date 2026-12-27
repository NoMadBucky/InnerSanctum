import SwiftUI

struct ResultView: View {
    @Environment(Pilot.self) var p
    @State private var good: Good = .salt
    @State private var count = 1
    var body: some View {
        let v = p.game
        if let result = v.finished {
            PageTitle(tag: "Result locked  /  \(result.site)", title: result.outcome.title(for: v.mySide))
            Text(result.cause).font(.system(.title3, design: .serif))
            if result.distinguished {
                Label("With distinction", systemImage: "rosette").font(.headline).foregroundStyle(Sea.gold)
            }
            Block("Your receipt") {
                let gifts = v.me.lumens - result.myStart.lumens - result.myChange
                CaptionValue("Opening", "\(result.myStart.lumens) Lumens")
                CaptionValue("Voluntary gifts · net", signed(gifts))
                CaptionValue("Match transfer", signed(result.myChange), result.myChange < 0 ? Sea.coral : Sea.tide)
                Divider()
                CaptionValue("Your balance", "\(v.me.lumens) Lumens", Sea.gold)
                Aside(result.card)
                if let kept = result.keptWord { Aside(kept ? "You kept your pledge." : "You broke a pledge.", kept ? Sea.tide : Sea.gold) }
                if result.outcome == .shared { Aside("A two-way route opened. Both sides keep their own Lumens.") }
                if let prize = result.reward { CaptionValue("Your prize", prize, Sea.tide) }
            }
            if v.rewardDue {
                SectionTag("Choose one reward")
                ForEach(v.winningPowers) { power in
                    Block {
                        Label(power.rawValue, systemImage: power.symbol).font(.headline)
                        Aside(power.detail)
                        Action("Take \(power.rawValue)", "plus.circle", key: "take\(power.rawValue)") { p.update { $0.claim(.card(power)) } }
                    }
                }
                if v.winningLots > 0 {
                    Block("Or choose supplies") {
                        GoodsPicker(title: "Materials", good: $good)
                        Stepper("\(count) of \(v.winningLots) lots", value: $count, in: 1...max(1, v.winningLots))
                        Aside("Next rank · \(v.me.next.summary)")
                        Action("Take \(count) \(good.rawValue)", "shippingbox", key: "takeCargo") { p.update { $0.claim(.lots(good, count)) } }
                    }
                }
            } else {
                Aside("What did you think the Other wanted? You can keep a private theory in My Discoveries before you look.")
                Action("Through Their Eyes", "eye", key: "reveal", primary: true) { p.update { $0.disclose() } }
            }
        }
    }
    func signed(_ value: Int) -> String { value > 0 ? "+\(value)" : "\(value)" }
}

struct RevealView: View {
    @Environment(Pilot.self) var p
    var body: some View {
        let v = p.game
        if let record = v.finished {
            PageTitle(tag: "Through Their Eyes", title: "Your counterpart was an AI player.")
            Aside(record.usedModel ? "Apple’s model helped frame scenes or choose a strategy. Local rules settled every action." :
                    "Local rules handled the scenes and orders. No identity quiz in AI-only play.")
            Text(record.lesson).font(.system(.title3, design: .serif)).lineSpacing(3)
            RevealedMeeting(record: record)
            if !v.encounter.given {
                Action("Offer a farewell gift", "gift", key: "farewell") { p.showMarket(1) }
                Aside("A farewell gift is optional. It moves separately from the result. Leaving ends the invitation.")
            }
            if let farewell = record.farewell { Aside(farewell, Sea.tide) }
            Action("Return to port", "sailboat", key: "port", primary: true) { p.update { $0.arrive() } }
        }
    }
}

struct RevealedMeeting: View {
    var record: Resolution
    @State private var index = 0
    @State private var other = true
    @State private var wake = Order.long
    @State private var echo = Order.pair
    var body: some View {
        let start = other ? record.rivalStart : record.myStart
        let finish = other ? record.rivalEnd : record.myEnd
        let side = start.people
        let personal = other ? record.foreignTarget : record.personal
        let calibrated = other ? record.rivalCalibrated : record.calibrated
        let distinguished = other ? record.rivalDistinguished : record.distinguished
        let kept = other ? record.rivalKeptWord : record.keptWord
        let meeting = Meeting(leg: record.leg, draw: record.current, mineAtStart: record.myStart, theirsAtStart: record.rivalStart)
        Picker("Perspective", selection: $other) {
            Text("The Other").tag(true)
            Text("My side").tag(false)
        }.pickerStyle(.segmented).frame(minHeight: 44)
        Block("Private card · \(side.rawValue)") {
            Text(side.mission(record.leg)).font(Sea.subheading)
            Aside(side.failure(record.leg))
            Text(side.culture)
            Aside(side.taboo)
            Divider()
            SectionTag("Ambition · \(side.ambition)")
            Text(side.purpose)
            CaptionValue("Opening / closing", "\(start.lumens) → \(finish.lumens)")
            CaptionValue("Title at settlement", finish.title)
            if let kept { Aside(kept ? "Kept the recorded pledge." : "Broke a recorded pledge.") }
            if let prize = other ? record.otherReward : record.reward { Aside("Reward: \(prize).") }
            if record.leg != 1 {
                Aside("Current \(record.current) · \(side.trace(meeting.trace(side))) · \(meeting.alignment).", Sea.gold)
            }
            if calibrated { Aside("This side had a diplomatic calibration.") }
            Aside("Personal target: \(personal ?? "Passed"). \(distinguished ? "Distinction earned." : "No distinction.")")
        }
        DisclosureGroup("Private clues, customs and cargo") {
            VStack(alignment: .leading, spacing: 13) {
                SectionTag("Survey solution")
                Text(side.personalClue(record.leg))
                Aside("Answer · \(side.solution(record.leg)). The answer and a victory were both required.", Sea.gold)
                ForEach(side.inherited, id: \.self) { text in Aside(text) }
                SectionTag("Opening hold")
                CargoView(crew: start)
                SectionTag("After settlement")
                CargoView(crew: finish)
                SectionTag("Artifact history")
                ForEach(start.cards) { card in
                    let retained = finish.cards.contains { $0.id == card.id }
                    Text("\(card.power.rawValue) · \(card.equipped ? "Equipped" : "Reserve") · \(retained ? "Kept" : "Transferred")").bold()
                    Aside(card.power.detail)
                }
            }.padding(.vertical)
        }.frame(minHeight: 44)
        DisclosureGroup("All outcome rules & alternatives") {
            VStack(alignment: .leading, spacing: 12) {
                Aside(meeting.instructions)
                if record.leg == 1 {
                    TidePanel(tide: Tide(), reveal: true)
                    Aside("Each counter stops at seven. At the end of three windows, each side reaching seven wins. Neither through means stalemate. Two strains override both targets and cause immediate loss.")
                } else {
                    Aside("Aligned Open orders win together. The first mismatch cracks the bell and reveals the alignment. Another shatters it. Two Braces draw. Only two Open orders depend on the current.")
                    ForEach([true,false], id: \.self) { first in
                        Picker(first ? "Fleet" : "Shoal", selection: first ? $wake : $echo) {
                            ForEach(Order.legal(.fleet, crossing: false)) { order in Text(order.rawValue).tag(order) }
                        }.frame(minHeight: 44)
                    }
                    Text("Alternative first result: \(Rules.bell(wake, echo, opposite: meeting.opposite, cracked: false)?.rawValue ?? "Slip")")
                        .foregroundStyle(Sea.gold)
                }
                Aside("Sole defeat: \(meeting.risk(!other, extra: false)) Lumens or \(meeting.risk(!other, extra: true)) against distinction, plus one exposed card if available. A shared victory opens a route and offers a card or supplies. Other results leave the stakes untouched. Confirmed trades and gifts stand.")
            }.padding(.vertical)
        }.frame(minHeight: 44)
        if !record.records.isEmpty {
            Block("Replay  ·  \(index + 1) / \(record.records.count)") {
                let act = record.records[min(index, record.records.count - 1)]
                let speaker = act.speaker == .other ? record.rivalStart.people.short :
                    act.speaker == .you ? record.myStart.people.short : act.speaker.rawValue
                Text(speaker).font(.headline)
                Text(act.text)
                if let sign = act.light { Receiver(sign: sign, guided: false).id(act.id) }
                if let data = act.drawing {
                    if other { Aside("Only the stroke summary crossed the glass.") }
                    else { SketchView(data: data) }
                }
                Aside(side == .fleet ? "Fleet view · bearings, repeated shapes and visible marks." :
                        "Shoal view · intervals, echoes and gaps. The text describes shared events.")
                HStack {
                    IconButton("Previous event", "chevron.left") { index = max(0, index - 1) }.disabled(index == 0)
                    Slider(value: Binding(get: { Double(index) }, set: { index = Int($0) }),
                           in: 0...Double(max(1, record.records.count - 1)), step: 1)
                        .accessibilityLabel("Replay event")
                    IconButton("Next event", "chevron.right") { index = min(index + 1, record.records.count - 1) }
                        .disabled(index >= record.records.count - 1)
                }
            }
        }
    }
}

struct DockView: View {
    @Environment(Pilot.self) var p
    @State private var good = Good.salt
    @State private var release = false
    var body: some View {
        let v = p.game
        PageTitle(tag: "After \(v.encounter.site)", title: "The harbour of Elyra")
        Text(v.encounter.inspection).font(.system(.title3, design: .serif))
        Block("Your people") {
            CaptionValue("Home standing", "\(v.me.standing) / 100")
            CaptionValue("Strength", "\(v.homeHoldings) of 6,000", Sea.gold)
            CaptionValue("Two-way routes", "\(v.me.routeCount)")
            Aside("\(v.mySide.ambition) · \(v.mySide.purpose)")
            if let welcome = v.welcome {
                CaptionValue("Harbour", welcome.rawValue, Sea.tide)
                Aside(welcome.detail)
            }
            Aside("Your next rank · \(Crew.floors[v.me.nextRank]) Lumens, \(v.me.next.summary).")
            Action("Inspect cargo", "shippingbox") { p.room = .holds }
        }
        if v.finished?.verdict == nil {
            Text("A witness at the public loom").font(Sea.subheading)
            Aside("Two accounts disagree. The witness asks you to protect their name. The next convoy needs a reliable answer.")
            Action("Hear the council", "building.columns", key: "council", primary: true) { p.room = .council }
        } else {
            if let vote = v.serviceRecord.last { Aside(vote, Sea.gold) }
            ForEach((v.petitions ?? []).filter { $0.reviewedAt == v.leg }) { item in
                Block("Enquiry · \(item.finding.rawValue)") {
                    Aside(item.summary).accessibilityIdentifier("enquiryFinding")
                }
            }
            if !v.encounter.expeditionUsed {
                DisclosureGroup("Optional expedition · refuge") {
                    VStack(alignment: .leading, spacing: 12) {
                        Aside("Choose one expedition here, or depart now. Salvage up to two lots or safely surrender up to five. Qualification is checked again.")
                        GoodsPicker(title: "Material", good: $good)
                        Picker("Expedition", selection: $release) {
                            Text("Salvage").tag(false)
                            Text("Surrender cargo").tag(true)
                        }.pickerStyle(.segmented)
                        let n = release ? min(v.me.hold[good, default: 0], 5) : min(2, v.me.capacity - v.me.total)
                        Action("\(release ? "Surrender" : "Recover") \(n) \(good.rawValue)", "shippingbox") {
                            p.update { $0.refuge(good: good, discard: release) }
                        }.disabled(n == 0)
                    }.padding(.top)
                }.frame(minHeight: 44)
            }
            if v.leg == 1 { Aside("The Second Thaw is the final meeting. Both Guides will be unavailable.", Sea.gold) }
            Action(["Set course for the Crossing", "Return for the final thaw", "Finish voyage"][v.leg], "arrow.right",
                   key: "nextLeg", primary: true) {
                p.update { $0.continueVoyage() }
                p.shelf = .discoveries
                p.search = ""
                p.translated = nil
            }
        }
        Action("Review meetings", "clock.arrow.circlepath") { p.room = .history }
    }
}

struct CouncilView: View {
    @Environment(Pilot.self) var p
    @State private var selected: Motion?
    var body: some View {
        let leg = p.game.leg
        PageTitle(tag: "Council  /  \(leg + 1)", title: ["A name in the margin", "The second copy", "Whose story survives?"][leg])
        Text([
            "A family says the third loop calls a witness. A clerk says it dismisses one. A pilot offers a record on condition of anonymity. An unsigned entry will carry less weight at the next hearing.",
            "The convoy copies a disputed account into a second ledger. A clerk counts it as a second witness. A custodian can trace both copies to one voice, but asks to remain unnamed.",
            "An archivist wants to cut a new copy of the public loom’s record into glass. A signature will protect future crews. The family may have to leave the port if its name becomes public."
        ][leg])
        if let pending = p.game.petitions?.filter({ $0.finding == .pending }), !pending.isEmpty {
            Block("Sealed enquiries") {
                ForEach(pending) { item in
                    Aside(item.summary)
                    Button("Withdraw report") { p.update { $0.withdrawReport(item.id) } }.frame(minHeight: 44)
                }
                Aside("Reserve the survey to check these reports. Otherwise they stay open.", Sea.gold)
            }
        }
        forOptions
        if let selected {
            Action("Confirm ruling", "checkmark.seal", key: "rule", primary: true) {
                p.update { $0.rule(selected) }
                p.room = nil
            }
        }
    }
    @ViewBuilder var forOptions: some View {
        ForEach(Motion.allCases) { option in
            Choice(option.rawValue, option.effect, icon: "building.columns", chosen: selected == option, key: "motion\(option.rawValue)") {
                selected = option
            }
        }
    }
}

struct HistoryView: View {
    @Environment(Pilot.self) var p
    var body: some View {
        ForEach(p.game.disclosedHistory) { record in
            DisclosureGroup(record.site) {
                VStack(alignment: .leading, spacing: 14) {
                    Text(record.outcome.title(for: p.game.mySide)).font(Sea.subheading)
                    Text(record.cause)
                    Text(record.lesson)
                    RevealedMeeting(record: record)
                }.padding(.vertical)
            }.frame(minHeight: 44)
        }
    }
}

struct CompleteView: View {
    @Environment(Pilot.self) var p
    var body: some View {
        let v = p.game
        PageTitle(tag: "Elyra  /  Voyage complete", title: "The sea writes back")
        Text(v.me.routeCount > 0 ? "A light traces the gap you left on the glass. This time a second light answers before you can. The harbour passes the message on." :
                "On the ice, a child traces a mark from your log. Across the dark, three lights hesitate. The gap is still there.")
            .font(.system(.title3, design: .serif)).lineSpacing(4)
        Block(v.mySide.rawValue) {
            CaptionValue("Balance", "\(v.me.lumens) Lumens", Sea.gold)
            CaptionValue("Routes opened", "\(v.me.routeCount)")
            if let welcome = v.welcome {
                CaptionValue("Harbour", welcome.rawValue, Sea.tide)
                Aside(welcome.detail)
            }
            CaptionValue("Rank", v.me.title)
            CaptionValue("Home standing", "\(v.me.standing) / 100")
            ForEach(v.history) { record in
                Divider()
                CaptionValue(record.site, record.outcome.title(for: v.mySide))
                Aside(record.lesson)
            }
        }
        Aside("This is the end of the three-meeting playtest. Your records remain here until you start another voyage.")
        Action("Review the voyage", "clock.arrow.circlepath") { p.room = .history }
        Action("Save a Note", "square.and.pencil") { p.bookmark() }
        Action("Return to title", "house", key: "finish", primary: true) { p.onTitle = true }
    }
}

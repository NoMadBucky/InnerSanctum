import SwiftUI

struct Entry: Identifiable, Equatable {
    var shelf: Shelf
    var title: String
    var body: String
    var id: String
    var drawing: Data?
    var light: FirstSign?
    init(_ shelf: Shelf, _ title: String, _ text: String, id: String? = nil, drawing: Data? = nil, light: FirstSign? = nil) {
        self.shelf = shelf; self.title = title; body = text
        self.id = id ?? "\(shelf.rawValue):\(title)"
        self.drawing = drawing
        self.light = light
    }

    static let signs = [
        ("A line reaches out", "Interest. In you, an object or a route?"),
        ("A line draws back", "Aversion. Is the object dangerous, or the gesture rude?"),
        ("A widening ripple", "Relief or joy. Did they gain something or escape it?"),
        ("Lights falling in sequence", "Grief. A present loss or one remembered?"),
        ("A tight flicker", "Fear. What needs protection?"),
        ("A crossing stroke", "Anger or protest. Which boundary did you cross?"),
        ("A repeated fragment with a gap", "Curiosity. Do they want an answer, a change or more?"),
        ("An open arc", "An offer. Is it a gift, a loan or an exchange?"),
        ("An inward arc", "A request. For the object or your help?"),
        ("Alternating strokes", "Reciprocity. What does each side owe?"),
        ("A level line held still", "Restraint. A pause, a refusal or a promise?"),
        ("An uneven, recurring pulse", "Distress. Who is in danger?")
    ]
    static let manual: [Entry] = [
        Entry(.manual, "Your first five minutes", "Read your charter. Inspect what you could lose. Take a survey. Send one small sign and compare the reply. Choose Exchange to bargain. Call for orders when you are ready, then review and seal one action."),
        Entry(.manual, "Common Knowledge", "You each have a private purpose. A shared success exists. Either of you can prevail alone, make a mistake or break a promise. No timer runs. Sending a sign can offend; a repeated offence after a warning forces orders."),
        Entry(.manual, "Four ways to reply", "Choose a sign, complete a private name, speak or type a draft, or draw with a finger, Pencil or shapes. The scene proposes the next form. You can switch. A required blank must be filled to use that form. Only the reviewed sign crosses the glass."),
        Entry(.manual, "The six currents", "A bell holds one current until settlement. Three draws: one wake and one echo. One draw each: one and two, two and one, two and two. Equal counts need matching rhythms. Different counts need opposite rhythms. A report can be mistaken."),
        Entry(.manual, "Surveys & distinction", "A diplomatic survey calibrates your receiver. A personal survey lets you solve and seal a private target. The Lens permits both for two cargo spaces. Get the target right and win to earn distinction. A shared win qualifies, too."),
        Entry(.manual, "Sounding the bell", "Open long is a sustained note. Open pair is two beats. Two aligned Open orders can win together. A mismatch cracks the bell and reveals the alignment. The next mismatch destroys the records. Drive beats Open, Brace catches Drive and Open beats Brace. Two Drives destroy the bell. Two Braces draw."),
        Entry(.manual, "Tide windows", "The Fleet controls a lamp. The Shoal controls a vane. You get three crossings. Both observe movement. Negotiate again between windows. Full light against a Shut vane causes strain. A second strain ends the encounter in mutual loss."),
        Entry(.manual, "The stakes", "Opening rank sets the limits. Ordinary / distinguished transfers at ranks I to IV are 80/100, 100/125, 120/150 and 160/200. Use the lower active rank. Lose at most half your starting balance rounded down, with the final 25 at risk. Never lose more than you own."),
        Entry(.manual, "What survives", "A sole winner takes the transfer and one exposed artifact if available. Shared winners open a route and each choose one artifact or up to four lots; distinction gives two cards to choose from or up to six lots. A shared win, stalemate or mutual loss moves zero Lumens."),
        Entry(.manual, "Offers & gifts", "Showing a sample moves nothing. Check both quantities before accepting a trade. A Covenant reserves both deliveries for a shared victory. A gift has no price. Accept unseen or decline unopened. You need one free space either way to accept. Gifts never change the locked stake."),
        Entry(.manual, "Knowledge & trust", "Open Exchange → Customs to compare stories. You can disclose, invent, withhold or question them. A witnessed delivery proves that goods moved. It cannot prove what someone intended. Save competing theories separately."),
        Entry(.manual, "Report a suspected lie", "Ask for an account in Exchange → Customs. Send the account and your concern to your council, or keep them private. An investigation uses the port expedition and checks the public loom. Reports and corrections appear in My Civilization."),
        Entry(.manual, "An invitation from the harbour", "Honour a joint pledge in two different meetings to earn an invitation. If you accept it at the last thaw, keep a final pledge and win together to establish a friendship. The Other can refuse a proposal after a warning. Offering a repair can help. Either side can break its promise. Betraying a confidence can suspend the invitation."),
        Entry(.manual, "Leaving the table", "Flee after an exchange and before a call: ordinary defeat with a one-in-three risk of dropping an exposed card. Surrender after a call and before sealing: ordinary defeat with the usual card transfer. Pausing is free."),
        Entry(.manual, "The wider voyage", "Your home has an ambition. The Other’s current ambition is revealed after the result. This short test starts with two Emissaries in a world of 6,000 Lumens. The other 22 seals hold 5,025. This route tests promotion and diplomacy; the full campaign is still in design."),
        Entry(.manual, "Guidance & privacy", "Both Guides are neutral and always act in good faith. They can be mistaken. Ask, ignore or disable your Guide. Expert and the announced final meeting are unaided on both sides. The manual and your discoveries stay open. The other player is AI in this test."),
        Entry(.manual, "Saving & feedback", "Your decisions and drafts save on this device. Use the note icon to write or record private feedback. A note never goes to the Other. The two devices have independent notebooks. Return to the title at any time to pause.")
    ] + FirstSign.allCases.map { Entry(.manual, "First Signs · \($0.name)", $0.reading, light: $0) }
}

extension Voyage {
    var catalogue: [Entry] {
        var entries = Entry.manual
        guard phase != .welcome else { return entries }
        entries += [
            Entry(.home, mySide.rawValue, mySide.culture),
            Entry(.home, "Our obligations", mySide.taboo),
            Entry(.home, "Our ambition · \(mySide.ambition)", mySide.purpose),
            Entry(.home, "Civilization strength", "\(homeHoldings) of 6,000 Lumens held by our members, including your \(me.lumens)."),
            Entry(.home, "Our next rank · \(Crew.titles[me.nextRank])", "\(Crew.floors[me.nextRank]) Lumens. \(me.next.summary).", id: "nextRank"),
            Entry(.home, "Standing · \(me.standing) / 100", "Rank \(me.rank * 12) of 48. Provisions \(me.standing - 12 * me.rank - me.service) of 32. Civic service \(me.service) of 20.", id: "standing")
        ]
        if let later = me.futureRequirements { entries.append(Entry(.home, "Planning ahead", later, id: "nextAfter")) }
        for (i, text) in mySide.inherited.enumerated() {
            entries.append(Entry(.home, ["Inherited observation", "Inherited account", "Unverified report"][i], text))
        }
        for good in Good.allCases {
            entries.append(Entry(.home, good.rawValue, "\(me.hold[good, default: 0]) aboard · \(good.meaning(mySide))."))
        }
        for (i, ruling) in serviceRecord.enumerated() {
            entries.append(Entry(.home, "Council ruling · \(i + 1)", ruling))
        }
        for caseFile in (petitions ?? []).reversed() {
            entries.append(Entry(.home, "Ilex enquiry · \(caseFile.finding.rawValue)", caseFile.summary,
                                 id: "case-\(caseFile.id.uuidString)"))
        }
        if let welcome {
            entries.append(Entry(.discoveries, "The harbour · \(welcome.rawValue)", welcome.detail, id: "harbour"))
        }
        for record in disclosedHistory.reversed() {
            entries.append(Entry(.discoveries, "Revealed · \(record.site)", record.lesson, id: record.id.uuidString))
            entries.append(Entry(.discoveries, "\(record.rivalStart.people.short) · visit \(record.leg + 1)",
                                 "Their ambition then: \(record.rivalStart.people.ambition). \(record.rivalStart.people.purpose)"))
        }
        for item in annotations.reversed() {
            entries.append(Entry(.discoveries, "My theory · visit \(item.leg + 1)", item.text, id: item.id.uuidString))
        }
        func append(_ records: [Record], leg: Int) {
            for (index, item) in records.enumerated().reversed() {
                entries.append(Entry(.discoveries, "\(item.speaker.rawValue) · \(leg + 1).\(index + 1)", item.text,
                                     id: item.id.uuidString, drawing: item.drawing, light: item.light))
            }
        }
        append(encounter.records, leg: leg)
        for record in history.reversed() where record.leg < leg { append(record.records, leg: record.leg) }
        return entries
    }
}

struct Pins: View {
    @Environment(Pilot.self) var p
    var body: some View {
        if !p.game.pins.isEmpty {
            let catalog = p.game.catalogue
            ForEach(p.game.pins, id: \.self) { key in
                if let entry = catalog.first(where: { $0.id == key }) {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 5) {
                            SectionTag(entry.title, Sea.tide)
                            if let sign = entry.light { LightMark(sign: sign) }
                            Aside(entry.body)
                            if let drawing = entry.drawing { SketchView(data: drawing) }
                        }
                        Spacer()
                        IconButton("Unpin \(entry.title)", "pin.slash") { p.update { $0.pins.removeAll { $0 == key } } }
                    }.padding(12).background(Sea.panel, in: RoundedRectangle(cornerRadius: 15))
                }
            }
        }
    }
}

struct JournalView: View {
    @Environment(Pilot.self) var p
    @Environment(\.dynamicTypeSize) var type
    let sidebar: Bool
    @State private var expanded = false
    @FocusState private var searching: Bool
    var v: Voyage { p.game }
    var body: some View {
        @Bindable var p = p
        let search = p.search.trimmingCharacters(in: .whitespacesAndNewlines)
        let controls = type.isAccessibilitySize ? 1 : 2
        let entries = v.catalogue.filter { item in
            if search.isEmpty { return item.shelf == p.shelf }
            return (item.title + " " + item.body).localizedCaseInsensitiveContains(search)
        }
        ScrollViewReader { scroller in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 14) {
                    Color.clear.frame(height: 0).id("journalTop")
                    if sidebar {
                        HStack {
                            Text("Field Journal").font(Sea.subheading)
                            Spacer()
                            IconButton("Close journal", "xmark", key: "closeSidebar") { p.sideJournal = false }
                        }
                    }
                    if p.playing {
                        DisclosureGroup("This meeting · \(v.encounter.site)", isExpanded: $expanded) {
                            VStack(alignment: .leading, spacing: 10) {
                                Text(v.mySide.mission(v.leg)).font(.headline)
                                Aside(v.mySide.failure(v.leg))
                                if v.phase == .contact || v.phase == .orders {
                                    Aside(v.privateReading, Sea.gold)
                                    Aside(v.standingOrder)
                                    if let deal = v.encounter.covenant { Aside("Covenant: \(deal.text).") }
                                    if let event = v.encounter.records.last { Aside("Latest: \(event.text)") }
                                }
                            }.padding(.top, 10)
                        }
                        .frame(minHeight: 44)
                    }
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 7), count: controls), spacing: 7) {
                        ForEach(Shelf.allCases) { page in
                            let active = p.shelf == page && search.isEmpty
                            Button {
                                p.shelf = page; p.search = ""; searching = false
                            } label: {
                                VStack(alignment: .leading, spacing: 6) {
                                    Image(systemName: page.icon).foregroundStyle(active ? Sea.night : Sea.tide)
                                    Text(page.rawValue).font(.subheadline.bold()).multilineTextAlignment(.leading)
                                }
                                .frame(maxWidth: .infinity, minHeight: 47, alignment: .leading)
                                .padding(11).foregroundStyle(active ? Sea.night : Sea.foam)
                                .background(active ? Sea.tide : Sea.panel, in: RoundedRectangle(cornerRadius: 14))
                            }
                            .buttonStyle(.plain).accessibilityIdentifier("shelf\(page.rawValue)")
                            .accessibilityAddTraits(active ? .isSelected : [])
                        }
                    }
                    HStack {
                        Image(systemName: "magnifyingglass").foregroundStyle(Sea.mist)
                        TextField("Search your records", text: $p.search).focused($searching)
                            .accessibilityIdentifier("journalSearch").autocorrectionDisabled()
                        if !search.isEmpty {
                            Button { p.search = "" } label: { Image(systemName: "xmark.circle.fill") }
                                .accessibilityLabel("Clear search")
                        }
                    }.inkField()
                    if !v.pins.isEmpty && search.isEmpty { Pins() }
                    if p.shelf == .guide && search.isEmpty {
                        GuideViewPanel(sidebar: sidebar)
                    } else {
                        if p.shelf == .discoveries && search.isEmpty && v.phase != .welcome {
                            TheoryView()
                        }
                        if p.shelf == .manual && search.isEmpty { Practice() }
                        if entries.isEmpty {
                            Aside(search.isEmpty ? v.phase == .welcome ? "Choose a charter to open this collection. How to Play is available now." : "No observations yet. Your first encounter will appear here." : "No matching entries in the manual, charter or discoveries.")
                        }
                        ForEach(entries) { entry in
                            EntryView(entry: entry, showsShelf: !search.isEmpty)
                        }
                    }
                }.padding(.horizontal, 16).padding(.bottom, 38).frame(maxWidth: 720)
            }
            .accessibilityIdentifier("journalScroll")
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: p.shelf) { _, _ in scroller.scrollTo("journalTop", anchor: .top) }
            .background {
                Button("Search") { searching = true }.keyboardShortcut("f", modifiers: .command).hidden()
            }
        }
    }
}

struct EntryView: View {
    @Environment(Pilot.self) var p
    var entry: Entry
    var showsShelf: Bool
    var body: some View {
        let pinned = p.game.pins.contains(entry.id)
        VStack(alignment: .leading, spacing: 6) {
            if showsShelf { SectionTag(entry.shelf.rawValue) }
            HStack {
                Text(entry.title).font(.headline).foregroundStyle(Sea.foam)
                Spacer()
                if p.game.phase != .welcome {
                    IconButton(pinned ? "Unpin" : "Pin for comparison", pinned ? "pin.fill" : "pin") {
                        p.update { v in
                            if pinned { v.pins.removeAll { $0 == entry.id } }
                            else {
                                if v.pins.count >= 2 { v.pins.removeFirst() }
                                v.pins.append(entry.id)
                            }
                        }
                    }
                }
            }
            Text(entry.body).font(.subheadline).foregroundStyle(Sea.mist).lineSpacing(3)
                .fixedSize(horizontal: false, vertical: true).textSelection(.enabled)
            if let sign = entry.light { Receiver(sign: sign, guided: false) }
            if let drawing = entry.drawing { SketchView(data: drawing) }
            if let item = p.game.petitions?.first(where: { "case-\($0.id.uuidString)" == entry.id }), item.finding == .pending {
                Button("Withdraw report") { p.update { $0.withdrawReport(item.id) } }.frame(minHeight: 44)
            }
            if let annotation = p.game.annotations.first(where: { $0.id.uuidString == entry.id }) {
                HStack {
                    Button("Edit theory") {
                        p.update { v in
                            v.opinion = annotation.text
                            v.annotations.removeAll { $0.id == annotation.id }
                            v.pins.removeAll { $0 == entry.id }
                        }
                    }
                    Spacer()
                    Button("Delete", role: .destructive) {
                        p.update { v in
                            v.annotations.removeAll { $0.id == annotation.id }
                            v.pins.removeAll { $0 == entry.id }
                        }
                    }
                }.frame(minHeight: 44)
            }
            Divider().padding(.top, 6)
        }
    }
}

struct TheoryView: View {
    @Environment(Pilot.self) var p
    var body: some View {
        Block("My theory · private") {
            DraftField(prompt: "Perhaps they mean…", text: p.bind(\.opinion), key: "theory", lines: 2...6)
            let text = p.game.opinion.trimmingCharacters(in: .whitespacesAndNewlines)
            Button("Save theory") {
                p.update { v in
                    v.annotations.append(Annotation(leg: v.leg, observation: v.encounter.records.last?.id, text: text))
                    v.opinion = ""
                }
            }.frame(minHeight: 44).disabled(text.isEmpty)
        }
    }
}

struct GuideViewPanel: View {
    @Environment(Pilot.self) var p
    var sidebar: Bool
    var body: some View {
        let v = p.game
        Block("A private second opinion") {
            Text("Both Guides are neutral and always act in good faith. Either can be mistaken. You choose what to do.")
            if v.final {
                Text("No AI Guide on this level").font(.headline).foregroundStyle(Sea.gold).accessibilityIdentifier("guideUnavailable")
                Aside("This applies to both players. Your discoveries and the manual are still available.")
            } else if v.phase == .welcome {
                Aside("Choose Ask only, Offer readings or Off when you accept a charter. The announced final meeting has no Guide.")
            } else {
                GuideModeControl(mode: Binding(get: { v.guideMode }, set: { p.guideMode($0) }))
                if v.guideMode == .off { Aside("You switched the Guide off. The Other chooses privately.") }
                else if let item = p.currentFact {
                    SectionTag("What you observed", Sea.tide)
                    Text(item.text).font(.system(.body, design: .serif))
                    Menu("Choose another observation") {
                        ForEach(v.guideObservations.reversed()) { record in
                            Button(String(record.text.prefix(75))) { p.selectedFact = record.id }
                        }
                    }.frame(minHeight: 44).disabled(p.busy != nil)
                    if let reading = p.advice {
                        SectionTag("Two possibilities", Sea.tide)
                        Text(reading.possibility)
                        Text(reading.alternative)
                        SectionTag("A test")
                        Text(reading.experiment)
                        Aside(reading.generated ? "Selected on this device · tentative" : "Authored comparison · tentative")
                        Action("Prepare gesture", "pencil", key: "prepareGuide") {
                            p.update { v in v.signal = reading.sign; v.encounter.mode = .choose }
                            if !sidebar { p.room = nil }
                            p.message = "Gesture prepared. Review it before sending."
                        }.disabled(p.busy != nil)
                    } else {
                        Action("Ask my Guide", "sparkles", key: "ask", primary: true) { p.ask() }
                            .disabled(p.busy != nil)
                    }
                } else {
                    Aside("A reading is available during an open conversation, before the decision call.")
                }
            }
        }
    }
}

struct Practice: View {
    @State private var mine = Order.long
    @State private var other = Order.long
    @State private var opposite = false
    var body: some View {
        DisclosureGroup("Practice on a loose fragment") {
            VStack(alignment: .leading, spacing: 10) {
                Aside("An unrelated example. No cargo, rank or Lumens are at risk.")
                ForEach([true, false], id: \.self) { a in
                    Picker(a ? "Fleet" : "Shoal", selection: a ? $mine : $other) {
                        ForEach(Order.legal(.fleet, crossing: false)) { order in Text(order.rawValue).tag(order) }
                    }.frame(minHeight: 44)
                }
                Toggle("Opposite current", isOn: $opposite)
                Text(Rules.bell(mine, other, opposite: opposite, cracked: false)?.rawValue ?? "Slip · one more chance")
                    .font(.headline).foregroundStyle(Sea.gold)
            }.padding(.top)
        }.frame(minHeight: 44)
    }
}

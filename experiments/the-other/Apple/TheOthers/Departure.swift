import SwiftUI

struct LaunchView: View {
    @Environment(Pilot.self) private var p
    @Environment(\.dynamicTypeSize) private var type
    @State private var selecting = false
    @State private var seat = People.fleet
    @State private var difficulty = Difficulty.standard
    @State private var mode = GuideMode.ask
    @State private var replacing = false
    var canResume: Bool { p.game.phase != .welcome }
    var body: some View {
        GeometryReader { box in
            let split = box.size.width >= 840 && !type.isAccessibilitySize && box.size.width > box.size.height
            let layout = split ? AnyLayout(HStackLayout(spacing: 0)) : AnyLayout(VStackLayout(spacing: 0))
            ScrollView {
                layout {
                    if !selecting || split {
                        ZStack(alignment: .bottom) {
                            UnderIce(leg: canResume ? p.game.leg : 0)
                            LinearGradient(colors: [.clear, Sea.night.opacity(0.65), Sea.night], startPoint: .top, endPoint: .bottom)
                                .frame(height: 135)
                            VStack(spacing: 10) {
                                SectionTag("The Sea Writes Back")
                                Text("The Others").font(.system(size: split ? 70 : box.size.width > 680 ? 78 : 57,
                                                               weight: .medium, design: .serif))
                                    .minimumScaleFactor(0.7).lineLimit(1)
                                    .accessibilityAddTraits(.isHeader)
                                    .accessibilityIdentifier("title")
                            }.padding(.bottom, split ? 40 : 12)
                        }
                        .frame(width: split ? box.size.width * 0.56 : box.size.width,
                               height: split ? box.size.height : max(282, min(528, box.size.height * (canResume ? 0.45 : 0.51))))
                    }
                    VStack(alignment: .leading, spacing: 16) {
                        if selecting { setup }
                        else { landing }
                    }
                    .padding(.horizontal, split ? 32 : 22)
                    .padding(.top, selecting || split ? 16 : 4).padding(.bottom, 22)
                    .frame(maxWidth: split ? box.size.width * 0.44 : 555)
                    .frame(maxWidth: .infinity)
                }
                .frame(maxWidth: .infinity, minHeight: split ? box.size.height : nil)
            }
            .id(selecting)
        }
        .alert("Replace this local voyage?", isPresented: $replacing) {
            Button("Cancel", role: .cancel) {}
            Button("Start over", role: .destructive) { p.create(seat, difficulty: difficulty, mode: mode) }
        } message: {
            Text("The current voyage, discoveries and drafts will be erased. Your private playtest notebook stays on this device.")
        }
    }

    @ViewBuilder var landing: some View {
        if canResume {
            Block("Saved on this device") {
                Text(p.game.phase == .complete ? "Voyage complete" : p.game.encounter.site).font(Sea.subheading)
                CaptionValue(p.game.mySide.rawValue, "\(p.game.me.lumens) Lumens", Sea.gold)
                RouteLine(leg: p.game.leg)
                Action(p.game.phase == .complete ? "Read the ending" : "Resume voyage", "arrow.right", key: "resume", primary: true) {
                    p.onTitle = false
                }
            }
            Action("New voyage", "plus", key: "newVoyage") { selecting = true }
        } else {
            Text("One bell remembers the night before the thaw. Something beneath the ice is listening, too.")
                .font(.system(.title3, design: .serif)).multilineTextAlignment(.center).lineSpacing(3)
                .frame(maxWidth: .infinity).padding(.bottom, 5)
            Action("Begin voyage", "arrow.right", key: "newVoyage", primary: true) { selecting = true }
            Action("How to play", "book", key: "manual") { p.journal(.manual) }
        }
        VStack(spacing: 6) {
            Label("\(p.engineName) opponent", systemImage: "cpu").font(.subheadline.weight(.medium))
            Aside("Three meetings  ·  Offline  ·  Saves on this device")
        }.frame(maxWidth: .infinity).multilineTextAlignment(.center).padding(.top, 4)
    }

    @ViewBuilder var setup: some View {
        Button { selecting = false } label: {
            Label("The Others", systemImage: "chevron.left").frame(minHeight: 44)
        }
        PageTitle(tag: "A private charter", title: "Choose your people")
        ForEach(People.allCases) { side in
            Choice(side.rawValue, side.sense, icon: side.emblem, chosen: side == seat, key: "choose\(side.short)") {
                seat = side
            }
        }
        Text(seat.culture).font(.system(.body, design: .serif)).lineSpacing(3)
        SectionTag("Difficulty")
        DifficultyControl(selected: $difficulty)
        if difficulty != .expert {
            GuideModeControl(mode: $mode)
        }
        Aside("Both private Guides are neutral and act in good faith. They can be mistaken. Neither side has a Guide in the final meeting.")
        Block("Local playtest") {
            Aside("Your counterpart is an AI player. Only the signs you send and actions you confirm reach it. You can pause at any time.", Sea.foam)
            EngineInfo()
        }
        Action("Accept charter", "checkmark.seal", key: "acceptCharter", primary: true) {
            if canResume { replacing = true }
            else { p.create(seat, difficulty: difficulty, mode: mode) }
        }
    }
}

struct EngineInfo: View {
    @Environment(Pilot.self) var p
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Image(systemName: "cpu").foregroundStyle(Sea.tide)
            VStack(alignment: .leading, spacing: 5) {
                Text(p.engineName).font(.subheadline.bold())
                if p.useOffline {
                    Aside(p.file.models ? "\(p.availability ?? "Model unavailable"). The opponent uses local rules and authored signs."
                          : "On-device generation is switched off. Authored replies and ordinary play are available.")
                } else {
                    Aside("Apple’s model runs on this device. Rules and authored replies fill in if generation fails.")
                }
            }
        }
    }
}

struct DifficultyControl: View {
    @Binding var selected: Difficulty
    var body: some View {
        Picker("Difficulty", selection: $selected) {
            ForEach(Difficulty.allCases) { level in Text(level.rawValue).tag(level) }
        }.pickerStyle(.segmented).frame(minHeight: 44)
        Aside(selected.detail)
    }
}

struct GuideModeControl: View {
    @Binding var mode: GuideMode
    var body: some View {
        HStack {
            Label("AI Guide", systemImage: "sparkles").font(.headline)
            Spacer()
            Picker("AI Guide", selection: $mode) {
                ForEach(GuideMode.allCases) { setting in Text(setting.rawValue).tag(setting) }
            }.labelsHidden().frame(minHeight: 44).accessibilityIdentifier("guideMode")
        }
    }
}

struct SettingsView: View {
    @Environment(Pilot.self) var p
    @Environment(\.dismiss) var dismiss
    var body: some View {
        PageTitle(tag: "Private build  ·  \(p.build)", title: "The Others")
        Block("On this device") {
            Toggle("Use Apple Intelligence when available", isOn: p.option(\.models))
                .disabled(p.busy != nil)
            EngineInfo()
            if p.game.phase == .welcome {
                Aside("Try four sample requests and a silent dictation test. This leaves the microphone off and starts no voyage.")
                Action("Check this device", "checkmark.circle", key: "deviceCheck") { p.room = .deviceCheck }
            } else {
                Aside("Check local English dictation with a synthetic voice. The microphone stays off.")
                Action("Test dictation", "waveform", key: "speechCheck") { p.room = .deviceCheck }
                    .disabled(p.busy != nil)
            }
            Divider()
            Toggle("Glass signals", isOn: p.option(\.sounds))
            Aside("Plays a short chime when you send a sign or seal an order. All signals have a written equivalent.")
        }
        Block("Private by default") {
            Aside("There is one independent voyage per device. This build has no accounts, cloud sync or online opponents. It saves decisions, drafts and drawings locally. You decide whether to share feedback.")
            if p.game.phase != .welcome {
                CaptionValue("Meeting", p.game.encounter.site)
                CaptionValue("Scenes and orders using Apple’s model", "\(p.game.encounter.modelTurns) / \(p.game.encounter.aiCalls)")
            }
            if let result = p.lastSample { Aside("Last response: \(result.summary).") }
            Action("Test notebook · \(p.notes.count)", "square.and.pencil", key: "openNotebook") { p.bookmark() }
        }
        if p.playing {
            Action("Save and return to title", "house", key: "returnTitle") {
                p.onTitle = true
                dismiss()
            }.disabled(p.busy != nil)
        }
    }
}

struct BriefingView: View {
    @Environment(Pilot.self) var p
    var v: Voyage { p.game }
    var body: some View {
        PageTitle(tag: "\(v.mySide.rawValue)  /  \(v.me.title)", title: v.encounter.site)
        if v.final {
            Label("No AI Guide on this level", systemImage: "lock")
                .font(.headline).foregroundStyle(Sea.gold).accessibilityIdentifier("noGuide")
            Aside("Both players are unaided. Your records and the manual stay open.")
        }
        if v.leg > 0 && v.leg != 2 && v.surveySelected == nil {
            DisclosureGroup("Difficulty · \(v.difficulty.rawValue)") {
                DifficultyControl(selected: p.bind(\.difficulty))
            }.frame(minHeight: 44)
        }
        VStack(alignment: .leading, spacing: 7) {
            SectionTag("Bring home", Sea.tide)
            Text(v.mySide.mission(v.leg)).font(Sea.subheading).lineSpacing(3)
            Aside(v.mySide.failure(v.leg))
        }
        if v.encounter.rapport < 0 { Aside("A warning from the last port has arrived ahead of you. The receiver draws back.", Sea.gold) }
        if v.leg == 2 && v.welcome == .trusted {
            Block("An invitation from the harbour") {
                Text("“We kept the bell and the passage together. Shall we keep an archive for one another?”")
                Aside("Keep a joint pledge at the thaw and win together to establish a friendship. No cargo or Lumens change hands for accepting.")
                if v.undertaking == true { Aside("You accepted their invitation.", Sea.tide) }
                else {
                    Action("Accept the undertaking", "link") { p.update { $0.acceptUndertaking() } }
                    Aside("Or continue without it. The invitation closes on contact.")
                }
            }
        }
        Block("Before contact") {
            CaptionValue("Your hold", "\(v.me.total) / \(v.me.capacity) lots")
            CaptionValue("Your balance", "\(v.me.lumens) Lumens", Sea.gold)
            Aside(v.standingOrder, Sea.foam)
            Aside("A sole winner also takes one exposed artifact if available. Early flight risks a one-in-three drop. A shared win gives both sides a route and a separate choice of artifact or cargo.")
            Divider()
            Exposure(crew: v.me, name: "You")
            Exposure(crew: v.them, name: "The Other")
            AdaptivePair {
                Action("Artifacts", "square.stack", key: "artifacts") { p.room = .instruments }
                Action("Cargo", "shippingbox", key: "cargo") { p.room = .holds }
            }
        }
        VStack(alignment: .leading, spacing: 14) {
            if !v.exposureAcknowledged {
                Action("Review complete · Survey", "scope", key: "survey", primary: true) {
                    p.update { $0.exposureAcknowledged = true }
                }
            } else {
                SurveyView()
            }
        }.id("survey")
    }
}

struct SurveyView: View {
    @Environment(Pilot.self) var p
    var v: Voyage { p.game }
    var lens: Bool { v.me.equipped(.lens) }
    var body: some View {
        SectionTag("Survey  /  Private")
        if let personal = v.surveySelected {
            if personal {
                Text("For distinction").font(Sea.subheading)
                Text(v.mySide.personalClue(v.leg)).lineSpacing(3)
                Aside("Seal an answer before contact. A correct target earns distinction if you win alone or together.")
                ForEach(Array(v.mySide.targets(v.leg).enumerated()), id: \.offset) { index, target in
                    Choice(v.encounter.crossing ? "\(v.mySide == .fleet ? "Vessel" : "Group") \(target)" : target, icon: "scope",
                           chosen: v.surveyAnswer == target, key: "target\(index)") {
                        p.update { $0.surveyAnswer = target }
                    }
                }
            }
            if !personal || lens {
                Aside(v.encounter.crossing ? "Diplomatic calibration is ready. You’ll see how one lamp and vane pairing works." :
                    "Diplomatic calibration is ready. Both instrument readings will appear on contact.", Sea.tide)
            }
            Action("Make contact", "antenna.radiowaves.left.and.right", key: "contact", primary: true) {
                p.update { $0.depart(personal: personal, answer: $0.surveyAnswer) }
                if p.shelf == .home { p.shelf = .discoveries }
            }.disabled(personal && v.surveyAnswer == nil)
        } else {
            Aside("A personal survey unlocks a private puzzle for distinction. Diplomacy gives a second reading. Taking a survey locks your equipment.")
            if lens {
                Text("Your Sounding Lens allows both.").font(.headline)
                Action("Take both readings", "scope", key: "both", primary: true) { p.update { $0.takeSurvey(personal: true) } }
            } else {
                Action("Personal survey", "scope", key: "personal") { p.update { $0.takeSurvey(personal: true) } }
                Action("Diplomatic survey", "waveform", key: "diplomatic", primary: true) { p.update { $0.takeSurvey(personal: false) } }
            }
        }
    }
}

struct Exposure: View {
    var crew: Crew
    var name: String
    var body: some View {
        let items = crew.exposed
        let powers = items.map(\.power.rawValue).joined(separator: " · ")
        Text("\(name)  /  \(items.isEmpty ? "No artifact at risk" : powers)")
            .font(.subheadline.bold()).fixedSize(horizontal: false, vertical: true)
        if !items.isEmpty { Aside("On defeat, each exposed card has a 1 in \(items.count) chance to pass to the winner.") }
    }
}

struct LoadoutView: View {
    @Environment(Pilot.self) var p
    var body: some View {
        let v = p.game
        let mutable = v.phase == .briefing && v.surveySelected == nil
        Aside(mutable ? "Equip up to three different powers. If you leave everything in reserve, nominate one card to expose. Check both collections before departure." : "These powers are locked for this meeting. A captured or awarded card travels in reserve.")
        ForEach([v.me, v.them], id: \.people) { crew in
            SectionTag(crew.people == v.mySide ? "Your collection · \(crew.total)/\(crew.capacity) lots" : "The Other’s collection")
            if crew.cards.isEmpty { Aside("No artifacts.") }
            ForEach(crew.cards) { card in
                let exposed = crew.exposed.contains(card)
                let power = card.power
                Block {
                    Label(power.rawValue, systemImage: power.symbol).font(.headline)
                    Aside("\(card.origin) · \(card.equipped ? "Equipped" : "Reserve")\(exposed ? " · Exposed" : "")", exposed ? Sea.gold : Sea.mist)
                    Text(power.detail)
                    if mutable && crew.people == v.mySide {
                        Action(card.equipped ? "Return to reserve" : "Equip", card.equipped ? "minus.circle" : "plus.circle", key: "equip\(card.id)") {
                            p.update { $0.equip(card.id) }
                        }.disabled(!card.equipped && (crew.equipped(power) || crew.cards.filter(\.equipped).count >= 3 ||
                                                    crew.capacity - power.cost < crew.total))
                        if !crew.cards.contains(where: \.equipped) && !exposed {
                            Button("Expose this reserve") { p.update { $0.nominate(card.id) } }.frame(minHeight: 44)
                        }
                    }
                }
            }
        }
    }
}

struct CargoView: View {
    let crew: Crew
    var body: some View {
        Block(crew.people.rawValue) {
            CaptionValue("Active rank", crew.title)
            CaptionValue("Balance", "\(crew.lumens) Lumens", Sea.gold)
            CaptionValue("Lots aboard", "\(crew.total) / \(crew.capacity)")
            ProgressView(value: Double(crew.total), total: Double(crew.capacity))
            if crew.earned < 4 {
                Text("Next: \(Crew.titles[crew.nextRank]) at \(Crew.floors[crew.nextRank]) Lumens").font(.headline)
                Aside(crew.next.summary)
                if let later = crew.futureRequirements { Aside("After that: \(later)") }
                Aside("Qualification uses cleared lots at the dock. Gifted lots count against limits immediately.")
            }
        }
        ForEach(Good.allCases) { good in
            VStack(alignment: .leading, spacing: 5) {
                let count = crew.hold[good, default: 0]
                let low = crew.next.low[good]
                let high = crew.next.high[good]
                let ok = count >= (low ?? 0) && count <= (high ?? 50)
                let gate = low.map { " · need \($0)" } ?? high.map { " · max \($0)" } ?? ""
                CaptionValue(good.rawValue, "\(count)\(gate)", ok ? Sea.foam : Sea.gold)
                Aside(good.meaning(crew.people))
                Divider()
            }
        }
    }
}

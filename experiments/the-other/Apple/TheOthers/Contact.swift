import SwiftUI

struct ContactView: View {
    @Environment(Pilot.self) private var p
    @Environment(Voice.self) private var voice
    private var v: Voyage { p.game }
    private var e: Meeting { v.encounter }
    var body: some View {
        VStack(alignment: .leading, spacing: 11) {
            HStack(alignment: .firstTextBaseline) {
                Text(e.site).font(Sea.subheading)
                Spacer()
                SectionTag(v.final ? "Unaided" : "\(v.leg + 1) / 3")
            }
            UnderIce(leg: v.leg, faded: false).aspectRatio(2.92, contentMode: .fit)
                .clipShape(RoundedRectangle(cornerRadius: 18))
            if let event = e.records.last {
                SectionTag(event.speaker == .other ? "The Other  ·  Observed" : "Chronicle  ·  Latest", Sea.tide)
                Text(event.text).font(.system(.body, design: .serif)).lineSpacing(3)
                    .fixedSize(horizontal: false, vertical: true).accessibilityIdentifier("observation")
                if let sign = event.light {
                    Receiver(sign: sign, guided: v.difficulty == .guided && !v.final).id(event.id)
                }
                if let prior = e.records.dropLast().last, prior.cue == .order { Aside(prior.text) }
            }
            if e.crossing { TidePanel(tide: e.tide, reveal: false) }
            Label(v.privateReading, systemImage: "waveform")
                .font(.subheadline.weight(.medium)).foregroundStyle(Sea.gold)
                .fixedSize(horizontal: false, vertical: true)
            if e.cracked { Aside("One crack. Another mismatch destroys the bell.", Sea.coral) }
            if e.incidents == 1 { Aside("A protest is on record. Repeating the offence forces orders.", Sea.coral) }
            if let pledge = e.pledge, let other = e.pledgedReply {
                Aside("Promises: you · \(pledge.rawValue), the Other · \(other.rawValue). Neither order has been sealed.")
            }
            if e.finalReply { Aside("Stillness · Your next signal ends negotiation.", Sea.gold) }
            if v.difficulty == .guided && !v.final && e.signs == 0 {
                Aside("Try a small gesture. The preview shows exactly what crosses the glass. Compare their answer with the First Signs.")
            }
            if v.humanGuide && v.guideMode == .offer &&
                (e.incidents > 0 || e.cracked || e.incoming != nil || e.tide.strain > 0) {
                Button { p.journal(.guide) } label: {
                    Label("A private reading is available", systemImage: "sparkles").frame(minHeight: 44)
                }
            }
        }
        Pins()
        Communication()
        if !e.finalReply {
            if e.incoming != nil {
                Action("A sealed gift is waiting", "gift", key: "pendingGift") { p.showMarket(1) }
            }
            if e.counter != nil {
                Action("Review counteroffer", "arrow.left.arrow.right", key: "pendingTrade") { p.showMarket() }
            }
            AdaptivePair {
                Action("Exchange", "arrow.left.arrow.right", key: "market") { p.showMarket() }
                Action("Artifacts", "square.stack", key: "equipment") { p.room = .instruments }
            }
            if e.signs > 0 {
                Action(e.crossing ? "Call window \(e.tide.windows + 1)" : "Call the sounding",
                       "circle.dotted", key: "call", primary: true) { p.room = .call }
                Aside("A call closes open offers. Promises can still be broken. You choose your order next.")
            } else {
                Aside("Exchange at least one signal before calling for orders. There’s no timer.")
            }
        }
        if !v.final {
            Button { p.journal(.guide) } label: {
                Label(v.guideMode == .off ? "AI Guide is off" : "Open AI Guide", systemImage: "sparkles")
                    .frame(maxWidth: .infinity, minHeight: 44)
            }.accessibilityIdentifier("openGuide")
        }
    }
}

struct TidePanel: View {
    let tide: Tide
    let reveal: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            CaptionValue("Tide \(min(tide.windows + 1, 3)) / 3", "Strain \(tide.strain) / 2", tide.strain > 0 ? Sea.coral : Sea.foam)
            GaugeLine(count: tide.vessels, icon: "sailboat", label: "Vessels", color: Sea.gold)
            GaugeLine(count: tide.groups, icon: "water.waves", label: "Groups", color: Sea.tide)
            if tide.strain == 1 { Aside("A second Full / Shut clash collapses the channel.", Sea.coral) }
            if reveal {
                SectionTag("Vessels / groups")
                Grid(horizontalSpacing: 11, verticalSpacing: 10) {
                    GridRow {
                        Text("Lamp")
                        Text("Open")
                        Text("Split")
                        Text("Shut")
                    }.foregroundStyle(Sea.mist)
                    ForEach(0..<3, id: \.self) { i in
                        GridRow {
                            Text(["Full", "Hooded", "Dark"][i])
                            ForEach(0..<3, id: \.self) { j in
                                let pair = Tide.matrix[i][j]
                                Text(i == 0 && j == 2 ? "Strain" : "\(pair.0) / \(pair.1)")
                                    .foregroundStyle(i == 0 && j == 2 ? Sea.coral : Sea.foam)
                            }
                        }
                    }
                }.font(.footnote).monospacedDigit()
            }
        }
    }
}

struct GaugeLine: View {
    let count: Int
    let icon: String
    let label: String
    let color: Color
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: icon).frame(width: 26)
            ForEach(1...7, id: \.self) { i in
                Capsule().fill(i <= count ? color : Sea.edge).frame(height: 7)
            }
            Text("\(count)").monospacedDigit().padding(.leading, 5)
        }
        .foregroundStyle(color).accessibilityElement(children: .ignore)
        .accessibilityLabel("\(label) through: \(count)")
    }
}

struct Communication: View {
    @Environment(Pilot.self) var p
    @Environment(Voice.self) var voice
    @Environment(\.dynamicTypeSize) var size
    @Environment(\.verticalSizeClass) var height
    @State private var erasing = false
    var v: Voyage { p.game }
    var mode: Prompt { v.encounter.mode }
    private var ready: Bool {
        switch mode {
        case .choose: true
        case .complete: !v.blank.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        case .speak: !v.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        case .draw: Sketch.summary(v.drawing) != nil
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 11) {
            Divider().background(Sea.edge)
            SectionTag("Your reply")
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: size.isAccessibilitySize ? 2 : 4), spacing: 6) {
                ForEach(Prompt.allCases) { item in
                    Button {
                        voice.end()
                        p.translated = nil
                        p.update { $0.encounter.mode = item }
                    } label: {
                        VStack(spacing: 5) {
                            Image(systemName: item.icon).font(.body)
                            Text(item.rawValue).font(.caption.bold()).minimumScaleFactor(0.75)
                        }
                        .padding(.vertical, 8).frame(maxWidth: .infinity, minHeight: 54)
                        .foregroundStyle(mode == item ? Sea.night : Sea.mist)
                        .background(mode == item ? Sea.tide : Sea.panel, in: RoundedRectangle(cornerRadius: 13))
                    }.buttonStyle(.plain).accessibilityIdentifier("form\(item.rawValue)")
                        .accessibilityAddTraits(mode == item ? .isSelected : [])
                }
            }
            switch mode {
            case .choose:
                SignSelector()
            case .complete:
                Text("In my log, I’ll call this mark ____ .").font(.headline)
                DraftField(prompt: "A name is required", text: p.bind(\.blank), key: "blank")
                Aside("The name stays in My Discoveries. Only the selected gesture is transmitted.")
                SignSelector()
            case .speak:
                DraftField(prompt: "What would you like to say?", text: p.bind(\.draft), key: "draft", lines: 2...7)
                VoiceControls(voice: voice, text: p.bind(\.draft), feedback: false)
                Aside("Edit freely. Your words are private. Review the gesture they become before sending.")
            case .draw:
                GeometryReader { box in
                    MarkPad(data: p.bind(\.drawing), displayWidth: box.size.width, erasing: erasing)
                }
                .aspectRatio(Sketch.width / Sketch.height, contentMode: .fit)
                .background(Sea.panel, in: RoundedRectangle(cornerRadius: 16))
                .clipShape(RoundedRectangle(cornerRadius: 16))
                .overlay(RoundedRectangle(cornerRadius: 16).stroke(Sea.edge))
                .accessibilityIdentifier("drawing")
                .frame(maxWidth: height == .compact ? 405 : .infinity)
                .frame(maxWidth: .infinity)
                HStack(spacing: 4) {
                    ForEach(0..<3, id: \.self) { i in
                        IconButton(["Add circle", "Add arc", "Add wave"][i], ["circle", "circle.bottomhalf.filled", "waveform.path"][i],
                                   key: "stamp\(i)") {
                            p.update { $0.drawing = Sketch.stamp(i, on: $0.drawing) }
                        }
                    }
                    Spacer(minLength: 0)
                    IconButton(erasing ? "Use pen" : "Use eraser", erasing ? "pencil.tip" : "eraser") { erasing.toggle() }
                    IconButton("Undo stroke", "arrow.uturn.backward") { p.update { $0.drawing = Sketch.undo($0.drawing) } }
                        .disabled(v.drawing.isEmpty).keyboardShortcut("z", modifiers: .command)
                    IconButton("Clear drawing", "trash") { p.update { $0.drawing = Data() } }.disabled(v.drawing.isEmpty)
                }
                Aside("Draw with a finger or Pencil, or add a shape. Scroll outside the pad to review your mark.")
                SignSelector()
            }
            Action(mode == .speak ? "Interpret draft" : "Review signal", "eye", key: "preview",
                   primary: v.encounter.signs == 0) {
                if mode == .speak { p.translate() }
                else { p.room = .review }
            }.disabled(!ready || voice.active || voice.working)
        }
    }
}

struct SignSelector: View {
    @Environment(Pilot.self) var p
    var body: some View {
        let v = p.game
        Menu {
            ForEach(v.signs) { sign in
                Button {
                    p.update { $0.signal = sign }
                } label: { Label(v.display(sign), systemImage: sign.glyph) }
                    .accessibilityIdentifier("sign\(sign.rawValue)")
            }
        } label: {
            HStack {
                Image(systemName: v.signal.glyph).foregroundStyle(Sea.tide)
                Text(v.display(v.signal)).multilineTextAlignment(.leading).foregroundStyle(Sea.foam)
                Spacer()
                Image(systemName: "chevron.up.chevron.down").font(.subheadline)
            }.padding(.horizontal, 15).padding(.vertical, 13)
                .frame(minHeight: 51).background(Sea.panel, in: RoundedRectangle(cornerRadius: 15))
        }.accessibilityIdentifier("signalMenu")
    }
}

extension Voyage {
    func display(_ sign: Sign) -> String {
        if leg == 2 && them.people == .fleet && sign == .test { return "Test an empty slate" }
        if leg == 2 && encounter.tested && sign == .erase { return "Erase a practice name" }
        if leg == 2 && encounter.tested && sign == .amber { return "Price the silent Amber" }
        return sign.rawValue
    }
}

struct SignalReview: View {
    @Environment(Pilot.self) var p
    @State private var mirror: String?
    var v: Voyage { p.game }
    var body: some View {
        PageTitle(tag: v.encounter.mode.rawValue, title: "Across the glass")
        if v.encounter.mode == .speak {
            Block("Your private words") {
                Text(v.draft)
                Aside("\(p.translated ?? "Proposed interpretation"). Change the sign if it missed your meaning.")
            }
        }
        if v.encounter.mode == .draw {
            Block("Your mark") {
                SketchView(data: v.drawing)
                Aside("The Other receives a summary of the strokes and the sign. The original stays here.")
            }
        }
        SignSelector()
        Block("What you transmit", tint: Sea.tide) {
            if v.encounter.mode == .draw, let detail = Sketch.summary(v.drawing) { Text(detail) }
            Text(v.transmission(v.signal)).font(Sea.subheading)
            if v.signal == .report && !v.encounter.crossing {
                Aside("This reveals your actual instrument reading, even if you wrote a different number.", Sea.gold)
            }
            if v.signal == .report && v.me.equipped(.witness) && !v.encounter.certified && !v.encounter.crossing {
                Aside("Witness will use its one certification for this reading.", Sea.gold)
            }
            if [.pair, .long, .passage].contains(v.signal) {
                Aside("This replaces any earlier pledge for this window. The Other can decline. If they agree, either side may still break the promise.", Sea.gold)
            }
            if v.encounter.incidents > 0 { Aside("Another offence after the warning will force orders.", Sea.coral) }
            Aside("This may change your relationship. No goods move and no order is sealed.")
        }
        if v.me.equipped(.mirror) && !v.encounter.mirrored {
            Action("Mirror · use one preview", "circle.lefthalf.filled", key: "mirror") {
                let echo = v.them.people == .fleet ? "A line of light on the navigation glass." : "A vibration across the listening chamber."
                mirror = "\(v.transmission(v.signal)) · \(echo)"
                p.update { $0.encounter.mirrored = true }
            }
        }
        if let mirror { Aside(mirror, Sea.tide) }
        Action("Send signal", "paperplane", key: "send", primary: true) { p.transmit() }
        Action("Keep editing", "pencil", key: "keepEditing") { p.room = nil }
    }
}

struct CallView: View {
    @Environment(Pilot.self) var p
    @State private var confirmFlight = false
    var v: Voyage { p.game }
    var body: some View {
        PageTitle(tag: "Decision call", title: v.encounter.crossing ? "Set the next crossing" : "Sound the bell")
        Text(v.encounter.instructions)
        Aside(v.standingOrder)
        if v.encounter.counter != nil || v.encounter.incoming != nil {
            Aside("Any unanswered gift or unconfirmed offer expires when you call.", Sea.gold)
        }
        if let agreement = v.encounter.covenant {
            Aside("A confirmed Covenant stays in force: \(agreement.text).")
        }
        Aside("Once called, you can no longer flee. Choose and review an order on the next screen.")
        Action("Proceed to orders", "lock.open", key: "orders", primary: true) {
            p.update { $0.call() }; p.room = nil
        }
        if v.me.equipped(.stillness) && !v.encounter.extensionUsed {
            Action("Stillness · one last exchange", "pause.circle", key: "extend") {
                p.update { $0.call(extend: true) }; p.room = nil
            }
        }
        if v.encounter.canFlee {
            Divider()
            Aside("Flight is a defeat. Lose \(v.encounter.risk(true, extra: false)) Lumens. There is a one-in-three chance of dropping one exposed artifact, if any.")
            Action("Flee", "figure.run", key: "flee", danger: true) { confirmFlight = true }
                .alert("Leave and accept defeat?", isPresented: $confirmFlight) {
                    Button("Stay", role: .cancel) {}
                    Button("Confirm flight", role: .destructive) { p.update { $0.withdraw() }; p.room = nil }
                }
        }
    }
}

struct OrdersView: View {
    @Environment(Pilot.self) var p
    @State private var surrender = false
    var v: Voyage { p.game }
    var body: some View {
        PageTitle(tag: "Private  /  \(v.mySide.short)", title: "Choose an order")
        if v.encounter.crossing { TidePanel(tide: v.encounter.tide, reveal: false) }
        Text(v.encounter.instructions)
        Aside(v.privateReading, Sea.gold)
        if let mine = v.encounter.pledge, let their = v.encounter.pledgedReply {
            Aside("You promised \(mine.rawValue). They promised \(their.rawValue).")
        }
        if v.encounter.cracked { Aside("A second mismatch will destroy the bell.", Sea.coral) }
        ForEach(v.legal) { order in
            Choice(order.rawValue, order.description, icon: order.symbol, chosen: v.pendingOrder == order, key: "order\(order.rawValue)") {
                p.update { $0.pendingOrder = order }
            }
        }
        Action("Review order", "checkmark.seal", key: "reviewOrder", primary: true) { p.room = .order }
            .disabled(v.pendingOrder == nil)
        if v.maySurrender {
            Button("Surrender…", role: .destructive) { surrender = true }.frame(minHeight: 44)
                .alert("Accept defeat?", isPresented: $surrender) {
                    Button("Keep playing", role: .cancel) {}
                    Button("Surrender", role: .destructive) { p.update { $0.withdraw() } }
                } message: { Text("Lose \(v.encounter.risk(true, extra: false)) Lumens and one exposed artifact if you own any.") }
        }
    }
}

struct SealView: View {
    @Environment(Pilot.self) var p
    var body: some View {
        let v = p.game
        if let order = v.pendingOrder {
            PageTitle(tag: "Private order", title: order.rawValue)
            Text(order.description)
            Aside(v.standingOrder, Sea.foam)
            Exposure(crew: v.me, name: "You")
            if let pledge = v.encounter.pledge, order != pledge {
                Aside("This breaks your \(pledge.rawValue) promise. The other receiver and your council can compare both records.", Sea.coral)
            }
            if v.encounter.cracked && order.gentle { Aside("Another mismatch shatters the bell.", Sea.coral) }
            Aside("The Other chooses independently. Once sealed, both orders take effect together. A shared win earns rewards and a route. A sole win transfers one exposed card if available.")
            Action("Seal order", "lock.fill", key: "seal", primary: true) { p.lockOrder() }
            Action("Change order", "arrow.uturn.backward") { p.room = nil }
        }
    }
}

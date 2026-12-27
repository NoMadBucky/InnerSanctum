import SwiftUI
import AVFoundation

@main struct TheOthersApp: App {
    @State private var pilot = Pilot()
    var body: some Scene {
        WindowGroup {
            let content = RootView().environment(pilot).tideTheme()
            #if DEBUG && targetEnvironment(simulator)
            if pilot.testing && ProcessInfo.processInfo.arguments.contains("-LargeText") {
                content.dynamicTypeSize(.accessibility3)
            } else {
                content
            }
            #else
            content
            #endif
        }
    }
}

struct RootView: View {
    @Environment(Pilot.self) var pilot
    @Environment(\.scenePhase) var phase
    @Environment(\.dynamicTypeSize) var type
    @State private var voice = Voice()

    var body: some View {
        @Bindable var p = pilot
        GeometryReader { box in
            ZStack {
                Sea.night.ignoresSafeArea()
                if p.blocked {
                    VStack(alignment: .leading, spacing: 18) {
                        PageTitle(tag: "Local save", title: "Your voyage is protected")
                        Text("The voyage couldn’t be read. Unlock this device and try again. We haven’t replaced your file.")
                        Action("Try again", "arrow.clockwise", primary: true) { p.restore() }
                    }.padding()
                } else {
                    VStack(spacing: 0) {
                        Masthead()
                        if p.playing {
                            HStack(spacing: 0) {
                                VoyageView().frame(maxWidth: .infinity)
                                if p.showRail {
                                    Divider().background(Sea.edge)
                                    JournalView(sidebar: true)
                                        .frame(width: max(340, min(460, box.size.width * 0.38)))
                                        .background(Sea.night)
                                }
                            }
                        } else {
                            LaunchView().frame(maxHeight: .infinity)
                        }
                    }
                }
            }
            .onChange(of: box.size.width >= 800 && !type.isAccessibilitySize, initial: true) { _, wide in
                p.wide = wide
            }
        }
        .environment(voice)
        .safeAreaInset(edge: .bottom, spacing: 0) { WorkingBar() }
        .sheet(item: $p.room, onDismiss: { p.presentPendingReview() }) { room in
            RoomView(room: room)
                .environment(voice)
                .environment(\.dynamicTypeSize, type)
                .presentationBackground(Sea.night)
                .tideTheme()
                .noteSheet(insideRoom: true)
                .privacyCover()
        }
        .noteSheet(insideRoom: false)
        .privacyCover()
        .onAppear {
            if pilot.requestedCheck { pilot.room = .deviceCheck }
        }
        .onChange(of: phase) { _, state in
            if state == .active {
                pilot.availability = LocalMind.availability
                if pilot.blocked { pilot.restore() }
            } else if state == .background {
                voice.end()
                Chime.shared.stop()
                pilot.cancelJob()
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) { _ in
            if voice.active { voice.stop() }
        }
        .onChange(of: p.room) { _, next in
            if next != nil { voice.end() }
        }
        .onChange(of: p.onTitle) { _, paused in if paused { voice.end() } }
        .onChange(of: p.note?.id) { _, next in
            if next != nil { voice.end() }
        }
        .onChange(of: p.game.encounter.id) { _, _ in voice.end(); voice.audio = nil }
        .onChange(of: p.game.encounter.signs) { _, _ in voice.end(); voice.audio = nil }
        .onChange(of: p.game.phase) { _, new in
            if new != .contact { voice.end(); voice.audio = nil }
        }
    }
}

struct Masthead: View {
    @Environment(Pilot.self) var p
    @Environment(\.dynamicTypeSize) var type
    var body: some View {
        HStack(spacing: 3) {
            if p.playing {
                IconButton("Pause at title", "chevron.backward", key: "pause") { p.onTitle = true }
                    .disabled(p.busy != nil)
                Text("\(p.game.me.lumens)").monospacedDigit().font(.headline).foregroundStyle(Sea.gold)
                    .accessibilityLabel("\(p.game.me.lumens) Lumens")
                Image(systemName: "sun.max.fill").font(.caption).foregroundStyle(Sea.gold).accessibilityHidden(true)
            } else if !type.isAccessibilitySize {
                Image(systemName: "dot.radiowaves.left.and.right").padding(.leading, 10).foregroundStyle(Sea.gold)
                Text("PLAYTEST").tracking(1.4).font(.caption2.bold()).foregroundStyle(Sea.gold)
            }
            Spacer(minLength: 1)
            Button { p.journal() } label: {
                HStack(spacing: 6) {
                    Image(systemName: p.showRail ? "sidebar.right" : "book")
                    if !type.isAccessibilitySize { Text("Journal").font(.subheadline.bold()) }
                }.padding(.horizontal, 8).frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
            }.accessibilityIdentifier("journal").accessibilityLabel("Field Journal")
                .keyboardShortcut("j", modifiers: .command)
            NoteButton()
            IconButton("Voyage settings", "gearshape", key: "settings") { p.room = .settings }
        }
        .padding(.horizontal, 10).frame(minHeight: 51).background(Sea.night)
    }
}

struct WorkingBar: View {
    @Environment(Pilot.self) var p
    var body: some View {
        if let label = p.busy {
            HStack(spacing: 10) {
                ProgressView()
                Text(label.pending).font(.subheadline)
                Spacer()
                if p.canUseFallback { Button("Use rules") { p.useFallback() }.frame(minHeight: 44) }
            }.padding(.horizontal).background(.ultraThinMaterial)
        }
        if let message = p.message {
            HStack {
                Aside(message, Sea.gold)
                IconButton("Dismiss notification", "xmark") { p.message = nil }
            }.padding(.horizontal).background(Sea.panel)
        }
    }
}

struct RoomView: View {
    @Environment(Pilot.self) var p
    let room: Room
    var body: some View {
        NavigationStack {
            Group {
                if room == .journal { JournalView(sidebar: false) }
                else if room == .market {
                    VStack(spacing: 0) {
                        if p.game.canOffer { MarketTabs() }
                        ScrollView {
                            VStack(alignment: .leading, spacing: 16) { MarketView() }
                                .padding(18).frame(maxWidth: 740)
                        }
                        .id(p.marketPage)
                        .onChange(of: p.game.encounter.records.last?.id) { _, _ in
                            marketPosition.scrollTo(edge: .top)
                        }
                        .scrollPosition($marketPosition)
                    }
                }
                else {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 16) {
                            switch room {
                            case .instruments: LoadoutView()
                            case .holds: CargoView(crew: p.game.me)
                            case .settings: SettingsView()
                            case .deviceCheck: DeviceCheckView()
                            case .review: SignalReview()
                            case .call: CallView()
                            case .order: SealView()
                            case .history: HistoryView()
                            case .council: CouncilView()
                            case .journal, .market: EmptyView()
                            }
                        }
                        .padding(18).frame(maxWidth: 740)
                    }
                    .scrollDismissesKeyboard(.interactively)
                }
            }
            .frame(maxWidth: .infinity).background(Sea.night)
            .navigationTitle(room.rawValue).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { NoteButton() }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { p.room = nil }.accessibilityIdentifier("closeRoom")
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) { WorkingBar() }
        }
    }

    @State private var marketPosition = ScrollPosition(edge: .top)
}

struct Privacy: ViewModifier {
    @Environment(\.scenePhase) private var phase
    func body(content: Content) -> some View {
        content.overlay {
            if phase != .active {
                ZStack {
                    Sea.night.ignoresSafeArea()
                    Text("The Others").font(Sea.heading).foregroundStyle(Sea.foam)
                }.allowsHitTesting(false).accessibilityHidden(true)
            }
        }
    }
}

extension View {
    func privacyCover() -> some View { modifier(Privacy()) }
}

struct VoyageView: View {
    @Environment(Pilot.self) var p
    var game: Voyage { p.game }
    var body: some View {
        ScrollViewReader { scroller in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Color.clear.frame(height: 0).id("top")
                    if game.phase != .contact && game.phase != .orders {
                        UnderIce(leg: game.leg)
                            .aspectRatio(2.16, contentMode: .fit)
                            .frame(maxHeight: 290)
                    }
                    VStack(alignment: .leading, spacing: 16) {
                        if game.phase == .briefing || game.phase == .dock { RouteLine(leg: game.leg) }
                        switch game.phase {
                        case .welcome: EmptyView()
                        case .briefing: BriefingView()
                        case .contact: ContactView()
                        case .orders: OrdersView()
                        case .result: ResultView()
                        case .reveal: RevealView()
                        case .dock: DockView()
                        case .complete: CompleteView()
                        }
                    }
                    .padding(.horizontal, 18).padding(.top, game.phase == .contact ? 6 : 10)
                    .padding(.bottom, 30)
                }.frame(maxWidth: 730)
                    .frame(maxWidth: .infinity)
                    .disabled(p.busy != nil)
            }
            .scrollDismissesKeyboard(.interactively)
            .accessibilityIdentifier("voyageScroll")
            .onChange(of: game.phase) { _, _ in scroller.scrollTo("top", anchor: .top) }
            .onChange(of: game.encounter.signs) { _, _ in scroller.scrollTo("top", anchor: .top) }
            .onChange(of: game.surveySelected) { _, selected in
                if selected != nil { scroller.scrollTo("survey", anchor: .top) }
            }
            .onChange(of: game.exposureAcknowledged) { _, ready in
                if ready { scroller.scrollTo("survey", anchor: .top) }
            }
        }
    }
}

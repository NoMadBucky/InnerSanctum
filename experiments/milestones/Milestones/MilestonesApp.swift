import SwiftUI

@main
struct MilestonesApp: App {
    @State private var session = UUID()
    @State private var reachedHome = false
    @AppStorage(GameStorage.introDismissedKey) private var introDismissed = false
    @AppStorage("\(GameStorage.prefix).playIntroEveryLaunch") private var playIntroEveryLaunch = false

    var body: some Scene {
        WindowGroup {
            if !reachedHome && (!introDismissed || playIntroEveryLaunch) {
                StartupNewsreel { withAnimation(.easeOut(duration: 0.32)) { reachedHome = true } }
            } else {
                GameLoader(playIntroEveryLaunch: $playIntroEveryLaunch) { session = UUID() }
                    .id(session)
                    .onAppear { reachedHome = true }
            }
        }
    }
}

private struct GameLoader: View {
    @Binding var playIntroEveryLaunch: Bool
    let restart: () -> Void
    @State private var round: Round?
    @State private var failed = false
    @State private var started = false
    @State private var mode = GameMode.standard
    @State private var showScores = false
    @AppStorage("\(GameStorage.prefix).collection") private var collectionID = CollectionDeck.classic.id
    @State private var saved = CollectionDeck.saved()
    private var collection: CollectionDeck {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-patentFixture") {
            return CollectionDeck.resolve("starlake", saved: [])
        }
        if ProcessInfo.processInfo.arguments.contains("-firstGuessFixture") {
            return CollectionDeck.resolve("synth", saved: [])
        }
        #endif
        return CollectionDeck.resolve(collectionID, saved: saved)
    }

    var body: some View {
        if !started {
            WelcomeView(mode: $mode, collection: Binding(get: { collection }, set: { collectionID = $0.id }),
                        saved: $saved, playIntroEveryLaunch: $playIntroEveryLaunch, start: { started = true },
                        scores: { showScores = true }, showingScores: showScores)
                .sheet(isPresented: $showScores) { ScoreBoard(mode: mode, collection: collection) }
        } else if let round {
            GameView(round: round, collection: collection, restart: restart)
        } else if failed {
            ContentUnavailableView("Deck unavailable", systemImage: "rectangle.stack.badge.minus",
                                    description: Text("The selected collection could not be read."))
            Button("Back to Collections", action: restart)
        } else {
            ProgressView().task {
                do {
                    let deck = try collection.events(mode: mode)
                    #if DEBUG
                    if ProcessInfo.processInfo.arguments.contains("-patentFixture"),
                       let patent = deck.firstIndex(where: { $0.year == 1927 }) {
                        var ordered = deck
                        ordered.swapAt(0, patent)
                        round = try Round(deck: ordered, shuffle: false)
                        return
                    }
                    if ProcessInfo.processInfo.arguments.contains("-interiorMissFixture") {
                        var deck = deck.filter { $0.attribution == nil }.sorted { $0.year < $1.year }
                        deck.swapAt(1, 2) // 1215, 1600, then 1453
                        var fixture = try Round(deck: deck, shuffle: false)
                        fixture.chooseOpening(at: 0)
                        fixture.drawFirst()
                        fixture.place(at: 1)
                        fixture.advance()
                        round = fixture
                        return
                    }
                    if ProcessInfo.processInfo.arguments.contains("-firstGuessFixture") {
                        round = try Round(deck: deck.sorted { $0.year > $1.year }, mode: mode, shuffle: false)
                        return
                    }
                    if ProcessInfo.processInfo.arguments.contains("-lastGuessFixture") {
                        let sorted = deck.filter { $0.attribution == nil }.sorted { $0.year < $1.year }
                        // Make the final draw earlier than all ten dated table cards.
                        var fixture = try Round(deck: Array(sorted[1...10]) + [sorted[0]], shuffle: false)
                        fixture.chooseOpening(at: 0)
                        fixture.drawFirst()
                        for _ in 1..<Round.guesses { fixture.place(at: fixture.table.count); fixture.advance() }
                        round = fixture
                        return
                    }
                    #endif
                    round = try Round(deck: deck, mode: mode)
                } catch { failed = true }
            }
        }
    }
}

// The rail renders either a local round or the public side of an online
// turn. Only the local round can be mutated by the view.
private protocol DisplayRound {
    var table: [Event] { get }
    var openingTitles: [String] { get }
    var turn: Int { get }
    var drawn: Event? { get }
    var reveal: Round.Reveal? { get }
    var mode: GameMode { get }
    var score: Int { get }
    var misses: Int { get }
    var finished: Bool { get }
    var isFinalReveal: Bool { get }
}

extension Round: DisplayRound {}

extension Match.Board: DisplayRound {
    var finished: Bool { false } // The room presents its own standings.
    var score: Int { players[active].score }
    var misses: Int { players[active].attempts - score }
    var drawn: Event? {
        if let answer { return answer }
        // Undated display copy only; never graded, saved or added to a table.
        return clue.map { Event(id: $0.id.uuidString, year: 0, date: "", title: $0.title,
                                note: "", source: nil, attribution: nil) }
    }
}

struct OnlineTurn {
    let board: Match.Board
    let seat: Int
    let handoff: Date?
    let send: (Match.Action) -> Void
    let standings: () -> Void
    let results: () -> Void
    var watching: Bool { board.active != seat }
    var activeName: String { board.players[board.active].name }
    var canGuess: Bool { board.allows(.guess(gap: board.gap), from: seat) }
    var nextTurn: String { board.next == seat ? "Your turn" : "\(board.players[board.next].name)’s turn" }
    var standingLabel: String {
        if board.mode == .longPlay {
            if board.finalRotation { return "Final round" }
            if !board.endVotes.isEmpty { return "End votes \(board.endVotes.count)/\(board.players.count)" }
        }
        if board.players.count == 2 {
            let other = board.players[1 - seat]
            return "You \(board.players[seat].table.count)  ·  \(other.name) \(other.table.count)"
        }
        return "Standings · You \(board.players[seat].table.count)"
    }
}

struct GameView: View {
    @State private var solo: Round?
    let online: OnlineTurn?
    private var round: any DisplayRound {
        if let online { return online.board }
        return solo!
    }
    private var watching: Bool { online?.watching == true }
    let collection: CollectionDeck
    @State private var artwork: CardArtwork
    let restart: () -> Void
    let demo: DemoStep?
    @State private var rail = TimelineRail(pitch: UIDevice.current.userInterfaceIdiom == .pad ? 266 : 210)
    @State private var handFrame = CGRect.zero
    @GestureState private var cardMotion: DragGesture.Value?
    private var drag: DragGesture.Value? { choosingGap ? cardMotion : nil }
    @State private var staged = false
    @State private var phase = PlacementPhase.choosing
    @State private var burn: CGFloat = 0
    @State private var confirmExit = false
    @State private var reading: Event?
    @State private var qualifyingScore: ScoreEntry?
    @State private var enteringInitials = false
    @State private var showScores = false
    @AppStorage private var scores: Data

    init(round: Round, collection: CollectionDeck, demo: DemoStep? = nil, restart: @escaping () -> Void) {
        _solo = State(initialValue: round)
        online = nil
        _artwork = State(initialValue: CardArtwork(theme: collection.cover))
        self.collection = collection
        self.demo = demo
        _scores = AppStorage(wrappedValue: Data(), collection.scoresKey(round.mode))
        self.restart = restart
    }

    init(online: OnlineTurn, restart: @escaping () -> Void) {
        self.online = online
        collection = online.board.settings.collection ?? .classic
        demo = nil
        self.restart = restart
        _artwork = State(initialValue: CardArtwork(theme: collection.cover, onlineTurn: online.board.turnID))
        _scores = AppStorage(wrappedValue: Data(), GameMode.standard.scoresKey)
    }

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private var sand: Color { Edition.gold }
    private var teal: Color { Edition.mint }
    private var motion: Animation? { reduceMotion ? nil : .easeInOut(duration: 0.35) }
    private let tablet = UIDevice.current.userInterfaceIdiom == .pad
    private var railHeight: CGFloat { tablet ? 182 : 156 }
    private var snap: Animation? { reduceMotion ? nil : .easeOut(duration: 0.2) }
    private var scrolling: Bool { rail.phase != .idle }
    private var opening: Bool { round.turn == 0 }
    private var handEvent: Event? { opening ? round.table.first : round.drawn }
    private var hoverGap: Int? {
        drag.flatMap { rail.dropGap(at: $0.location, last: railCards.count) }
    }
    private var gap: Int { hoverGap ?? rail.gap }
    private var dragEdge: Int? {
        guard let drag, railCards.count > 1, hoverGap != nil else { return nil }
        return rail.edge(at: drag.location)
    }
    private var handOpacity: Double {
        if drag != nil { return hoverGap == nil ? 0.16 : 0.72 }
        return phase == .flying || phase == .burning ? 0.38 : 1
    }
    private var choosingGap: Bool {
        !opening && phase == .choosing && round.reveal == nil && (!watching || online?.canGuess == true)
    }
    private var readyToPlace: Bool { choosingGap && drag == nil && !scrolling && rail.centered }
    // While guessing, the remote marker can move without taking our rail
    // with it. Once our guess is locked, follow the active player again.
    private var followingGap: Int? {
        guard let online, watching, !online.canGuess, online.board.clue != nil else { return nil }
        return online.board.gap
    }
    private var placeTitle: String { watching ? "Guess Along" : "Place Here" }
    private var animateCardArt: Bool { reading == nil && !showScores && !confirmExit && drag == nil }

    var body: some View {
        GeometryReader { bounds in
            let wide = bounds.size.width >= 830 && bounds.size.width > bounds.size.height && bounds.size.height >= 550
            board(compact: bounds.size.height < 750, wide: wide)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background {
                    if wide {
                        Image(artwork.current).resizable().scaledToFill().opacity(0.17)
                            .mask(LinearGradient(colors: [.white, .clear], startPoint: .top, endPoint: .bottom))
                            .ignoresSafeArea().accessibilityHidden(true)
                    }
                }
        }
        .background(LinearGradient(colors: [collection.tableColor, Edition.ink, Edition.ink],
                                   startPoint: .top, endPoint: .bottom).ignoresSafeArea())
        .preferredColorScheme(.dark)
        .tint(sand)
        .onChange(of: demo, initial: true) { _, step in
            switch step {
            case .slide:
                withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.96)) { rail.center(1) }
            case .next:
                if phase == .revealed { advance() }
            case .wrongGap:
                withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.96)) { rail.center(railCards.count) }
            default: break
            }
        }
        .onChange(of: demoReady) { _, ready in
            if ready { place() }
        }
        .onChange(of: online?.board.clue?.id, initial: true) {
            guard let board = online?.board, board.clue != nil else { return }
            rail.paired = board.table.count == 1
            rail.center(online?.canGuess == true ? 0 : board.gap)
        }
        .onChange(of: gap) { _, index in
            guard let online, !watching, online.board.clue != nil else { return }
            online.send(.preview(gap: index))
        }
        .onChange(of: followingGap) { _, index in
            guard let index else { return }
            staged = false
            withAnimation(snap) { rail.center(index) }
        }
        .onChange(of: online?.board.reveal, initial: true) { _, result in
            if let result {
                rail.paired = railCards.count == 1
                showPlacement(result.chosen)
            }
        }
    }

    private var demoReady: Bool {
        guard readyToPlace else { return false }
        return (demo == .place && gap == 1) || (demo == .miss && gap == 3)
    }

    private func board(compact: Bool, wide: Bool) -> some View {
        VStack(spacing: compact ? 4 : wide ? 15 : 8) {
            if let online {
                HStack {
                    Button { confirmExit = true } label: {
                        Image(systemName: "chevron.left").frame(width: 44, height: 44)
                    }.accessibilityLabel("Leave game")
                    Text(watching ? "\(online.activeName)’s turn" : "Your turn")
                        .font(.headline).foregroundStyle(watching ? sand : teal)
                        .accessibilityIdentifier("activePlayer")
                    Spacer()
                    if wide && !opening {
                        progress(wide: true).frame(width: 260)
                        Spacer()
                    }
                    if !round.isFinalReveal {
                        Button(action: online.standings) {
                            Label(online.standingLabel, systemImage: "trophy")
                                .font(.subheadline.bold().monospacedDigit()).frame(minHeight: 44)
                        }
                        .accessibilityLabel("Live standings").accessibilityValue(online.standingLabel)
                        .accessibilityHint(round.mode == .longPlay ? "See all timelines and vote to finish" : "See all timelines")
                    }
                }.lineLimit(1).minimumScaleFactor(0.65).padding(.trailing)
            } else if demo == nil {
                HStack {
                    Button { confirmExit = true } label: {
                        Image(systemName: "chevron.left").frame(width: 44, height: 44)
                    }.accessibilityLabel("Leave game")
                    Spacer()
                    Text(collection.name).font(.system(wide ? .title2 : .headline, design: .serif).bold())
                        .lineLimit(1).minimumScaleFactor(0.75)
                    if wide {
                        Text(round.mode.rawValue).font(.callout.weight(.semibold))
                            .foregroundStyle(sand).padding(.horizontal, 12).padding(.vertical, 6)
                            .background(.black.opacity(0.26), in: Capsule())
                        Spacer()
                        if !round.finished && !opening {
                            progress(wide: true).frame(width: 260)
                            Spacer()
                            Label("\(round.score) correct", systemImage: "checkmark.seal.fill")
                                .font(.headline).foregroundStyle(teal)
                        }
                    }
                    Spacer()
                    Button { showScores = true } label: {
                        Image(systemName: "trophy").frame(width: 44, height: 44)
                    }.accessibilityLabel("Scoreboard")
                }.padding(.horizontal, wide ? 28 : 10).tint(sand)
                    .padding(.vertical, wide ? 5 : 0)
                    .background(wide ? Edition.ink.opacity(0.54) : .clear)
            } else {
                Label("Gameplay demo", systemImage: "film")
                    .font(.subheadline.bold()).foregroundStyle(Edition.gold)
                    .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading).padding(.leading, 18)
            }
            if round.table.isEmpty {
                OpeningHand(titles: round.openingTitles, artwork: artwork, wide: wide,
                            animateArtwork: animateCardArt, choose: chooseOpening, watching: watching ? online?.activeName : nil)
            } else if let event = handEvent {
                if wide {
                    hand(event, compact: compact, wide: true).padding(.horizontal, 40)
                } else {
                    if !opening { progress(wide: false) }
                    Spacer(minLength: 0)
                    ViewThatFits(in: .vertical) {
                        if opening { drawCard(event, compact: compact, expanded: true) }
                        drawCard(event, compact: compact)
                        ScrollView { drawCard(event, compact: compact) }
                    }
                    Spacer(minLength: 0)
                }
                if opening {
                    startingPoint(event)
                    Button("Draw First Card", action: drawFirst)
                        .buttonStyle(Edition.Action()).frame(maxWidth: 530)
                        .modifier(NextActionCue(active: reading == nil && !showScores && !confirmExit))
                        .accessibilityHint("Draws your first scored guess")
                        .padding(.horizontal, 20).padding(.bottom, wide ? 8 : 0)
                } else {
                    timeline(event)
                    placementControls(wide: wide)
                }
            } else {
                Spacer()
                if wide {
                    Color.clear.frame(height: compact ? 128 : 210)
                        .overlay { Image(artwork.current).resizable().scaledToFill() }.clipped()
                        .overlay { Image(systemName: "rosette").font(.system(size: 68)).foregroundStyle(sand)
                            .padding(18).background(Edition.ink.opacity(0.92), in: Circle()) }
                } else {
                    Image(systemName: "rosette").font(.system(size: 64)).foregroundStyle(sand)
                }
                if round.mode == .longPlay {
                    Text(round.misses == Round.missLimit ? "Long Play · Three misses" : "Long Play · Deck completed")
                }
                Text("\(round.score) of \(round.score + round.misses) placed correctly")
                    .font(.system(wide ? .largeTitle : .title2, design: .serif).bold())
                Text("Your final table · Tap a card to explore").font(.caption)
                finalTable
                HStack(spacing: 32) {
                    if qualifyingScore != nil {
                        Button("Add Initials") { enteringInitials = true }
                    }
                    Button("High Scores") { showScores = true }
                }.frame(minHeight: 44)
                Button("Back to New Game", action: restart).buttonStyle(Edition.Action()).frame(maxWidth: 530).padding(.horizontal, 20)
                Spacer()
            }
        }
        .padding(.bottom, 12)
        .confirmationDialog(online == nil ? "Leave this round?" : "End the game for everyone?",
                            isPresented: $confirmExit, titleVisibility: .visible) {
            Button("Leave game", role: .destructive, action: restart)
        }
        .sheet(item: $reading) { EventReader(event: $0) }
        .sheet(isPresented: $showScores) { ScoreBoard(mode: round.mode, collection: collection) }
        .sheet(isPresented: $enteringInitials) {
            InitialsEntry(mode: round.mode, score: round.score) { initials in
                if let entry = qualifyingScore {
                    scores = ScoreHistory.sign(entry.id, with: initials, in: scores)
                    qualifyingScore = nil
                }
            }
        }
        .coordinateSpace(name: "game")
        .overlay {
            if let drag, let event = handEvent {
                LiftedCard(drag: drag, source: handFrame, rail: rail.frame, tablet: tablet,
                           target: hoverGap.map(rail.slotCenter), cover: artwork.current) {
                    face(event, compact: compact, wide: wide, expanded: false)
                }
                .allowsHitTesting(false).accessibilityHidden(true)
            } else if phase == .flying {
                TicketBack(cover: artwork.current)
                    .scaleEffect(tablet ? 1.16 : 1)
                    .position(x: rail.frame.midX + rail.markerOffset, y: rail.slotY)
                    .transition(.asymmetric(insertion: .offset(x: -rail.markerOffset, y: handFrame.midY - rail.slotY),
                                            removal: .identity))
                    .allowsHitTesting(false).accessibilityHidden(true)
            }
        }
        .onChange(of: drag != nil) { _, dragging in
            // GestureState resets on cancellation too. Only a valid drop
            // changes rail.gap, so a cancelled edge scroll returns to it.
            if !dragging || scrolling { withAnimation(snap) { rail.center(rail.gap) } }
        }
        .task(id: dragEdge) { await scrollAtEdge() }
        .task(id: phase) { await animatePlacement() }
        .onChange(of: readyToRestore) { _, ready in if ready { revealCard() } }
        .sensoryFeedback(.selection, trigger: round.table.isEmpty)
        .sensoryFeedback(.selection, trigger: gap) { _, _ in demo == nil && phase == .choosing }
        .sensoryFeedback(trigger: phase) { _, new in
            if demo != nil { return nil }
            if new == .burning { return .error }
            if new == .revealed && round.reveal?.correct == true { return .success }
            return nil
        }
    }

    private func chooseOpening(_ index: Int) {
        guard !watching, round.openingTitles.indices.contains(index) else { return }
        if let online { online.send(.choose(index: index)); return }
        withAnimation(motion) {
            solo?.chooseOpening(at: index)
            artwork.chooseOpening(at: index)
        }
    }

    private func drawFirst() {
        guard opening, !round.table.isEmpty else { return }
        rail.paired = true
        artwork.advance()
        solo?.drawFirst()
    }

    private func startingPoint(_ event: Event) -> some View {
        VStack(spacing: 10) {
            Label("Your timeline starts here", systemImage: "checkmark.circle.fill")
                .font(.headline).foregroundStyle(teal)
            Gauge(pitch: rail.pitch).frame(height: 14)
                .overlay { Image(systemName: "arrowtriangle.down.fill").foregroundStyle(sand).accessibilityHidden(true) }
            HStack(spacing: tablet ? 36 : 16) {
                Label("Earlier", systemImage: "arrow.left").frame(maxWidth: .infinity, alignment: .trailing)
                Button { reading = event } label: {
                    PocketTicket(cover: artwork.current, year: event.yearLabel)
                        .frame(width: tablet ? 106 : 80, height: tablet ? 138 : 118)
                }.buttonStyle(.plain)
                    .accessibilityLabel("\(event.date), \(event.title)")
                    .accessibilityHint("Learn more about this event")
                    .accessibilityIdentifier("startingPoint")
                    .transition(reduceMotion ? .identity : .scale(scale: 0.45).combined(with: .opacity))
                HStack { Text("Later"); Image(systemName: "arrow.right") }
                    .frame(maxWidth: .infinity, alignment: .leading)
            }.font(.subheadline.bold()).foregroundStyle(sand)
                .padding(.bottom, 10)
        }
    }

    @ViewBuilder private func placementControls(wide: Bool) -> some View {
        if let online, watching, !online.canGuess, round.reveal == nil {
            let sent = online.board.observerGuesses?[online.seat] != nil
            Label(sent ? "Guess sent · Watching live" : "Watching live", systemImage: sent ? "checkmark.circle.fill" : "eye")
                .foregroundStyle(teal).font(.headline).frame(minHeight: 52).padding(.horizontal)
        } else {
            placementButtons(wide: wide)
        }
    }

    private func guessReport(_ online: OnlineTurn, index: Int, cards: [Event]) -> some View {
        let seats = online.board.observers(at: index)
        let names = seats.map { $0 == online.seat ? "You" : online.board.players[$0].name }
        let owner = seats.count == 1 ? (seats.first == online.seat ? "Your guess" : "\(names[0])’s guess") : names.formatted()
        let guess = "\(owner): \(interval(index, in: cards))"
        let correct = phase == .revealed ? round.reveal.map { $0.actual == index } : nil
        let result = correct.map { $0 ? " · Correct!" : " · Miss" } ?? ""
        let icon = correct.map { $0 ? "checkmark.circle.fill" : "xmark.circle.fill" }
            ?? (seats.count > 1 ? "person.2.fill" : "person.fill")
        return HStack(spacing: 6) {
            Image(systemName: icon).accessibilityHidden(true)
            Text(guess + result).accessibilityIdentifier("observerGuess")
        }
        .font(.subheadline.bold().monospacedDigit()).foregroundStyle(correct == false ? Edition.coral : teal)
        .multilineTextAlignment(.center).minimumScaleFactor(0.75).padding(.horizontal)
        .onChange(of: guess, initial: true) {
            if !watching, round.reveal == nil { AccessibilityNotification.Announcement(guess).post() }
        }
    }

    @ViewBuilder private func placementButtons(wide: Bool) -> some View {
        HStack(spacing: wide ? 20 : 8) {
            jump("First", "backward.end", 0, edge: true, wide: wide)
            if !wide { Spacer() }
            jump("Earlier", "chevron.left", gap - 1, wide: wide)
            if wide { nextAction }
            jump("Later", "chevron.right", gap + 1, wide: wide)
            if !wide { Spacer() }
            jump("Last", "forward.end", railCards.count, edge: true, wide: wide)
        }.frame(maxWidth: wide ? .infinity : 530)
            .padding(.horizontal, wide ? 40 : 16).padding(.bottom, wide ? 8 : 0)
        if !wide { nextAction.padding(.horizontal, 20) }
    }

    @ViewBuilder private func progress(wide: Bool) -> some View {
        if round.mode == .standard {
            VStack(spacing: 6) {
                let guess = "Guess \(round.turn) of \(Round.guesses)"
                Text(wide ? guess : "\(guess)  ·  \(round.score) correct")
                    .font(.subheadline.monospacedDigit())
                HStack(spacing: 5) {
                    ForEach(1...Round.guesses, id: \.self) { i in
                        Capsule().fill(i < round.turn ? teal : i == round.turn ? sand : Color.white.opacity(0.18))
                            .frame(height: 3)
                    }
                }.frame(maxWidth: 600).padding(.horizontal, 24).accessibilityHidden(true)
            }
        } else if let online {
            let board = online.board
            let status = board.finalRotation ? "Final round" : "Round \(board.rotation)"
            Text("Long Play  ·  \(status)  ·  \(round.score) correct")
                .font(.subheadline.bold().monospacedDigit()).foregroundStyle(board.finalRotation ? sand : Edition.cream)
                .lineLimit(1).minimumScaleFactor(0.75)
        } else {
            let remaining = Round.missLimit - round.misses
            HStack {
                if !wide {
                    Text("\(round.score) correct")
                    Spacer()
                }
                Text(remaining == 1 ? "1 miss left" : "\(remaining) misses left")
                    .foregroundStyle(remaining == 1 ? Edition.coral : Edition.cream)
            }.font(.subheadline.bold().monospacedDigit()).frame(maxWidth: 680).padding(.horizontal)
        }
    }

    @ViewBuilder private var nextAction: some View {
        if round.reveal == nil {
            Button(placeTitle, action: place)
                .disabled(!readyToPlace)
                .accessibilityValue(gapDescription(at: gap))
                .accessibilityHint(watching ? "Share one unscored guess with everyone" : "Confirm your placement")
                .buttonStyle(Edition.Action()).frame(maxWidth: 530)
                .overlay { if demo == .press { DemoTouch() } }
        } else if let online, let deadline = online.handoff {
            // Display only: the server passes the turn even with a sheet open.
            TimelineView(.periodic(from: deadline.addingTimeInterval(-Double(Match.handoffSeconds)), by: 1)) { context in
                let seconds = Int(ceil(deadline.timeIntervalSince(context.date)))
                HStack {
                    Image(systemName: "timer").accessibilityHidden(true)
                    Text(seconds > 0 ? "\(online.nextTurn) in \(seconds)s" : "Passing the turn…")
                        .lineLimit(1).minimumScaleFactor(0.7).accessibilityIdentifier("turnCountdown")
                }.font(.headline.monospacedDigit()).foregroundStyle(sand)
                    .frame(maxWidth: 530, minHeight: 52)
                    .background(Edition.panel, in: .rect(cornerRadius: 16))
            }
        } else {
            Button(action: advance) {
                Label(round.isFinalReveal ? "See Results" : "Draw Next Card",
                      systemImage: round.isFinalReveal ? "rosette" : "rectangle.stack.badge.plus")
            }
            .buttonStyle(Edition.Action()).frame(maxWidth: 530)
            .modifier(NextActionCue(active: demo == nil && phase == .revealed && !scrolling
                                    && reading == nil && !showScores && !confirmExit))
            .disabled(phase != .revealed || scrolling)
        }
    }

    private func advance() {
        if let online {
            if round.isFinalReveal { online.results() }
            return
        }
        if let reveal = round.reveal, reveal.correct {
            rail.paired = false
            rail.center(gap > reveal.actual ? gap + 1 : gap)
        }
        phase = .choosing
        staged = false
        burn = 0
        solo?.advance()
        if !round.finished { artwork.advance() }
        enteringInitials = round.finished && qualifyingScore != nil
    }

    private func place() {
        guard readyToPlace else { return }
        confirm(gap)
    }

    private func confirm(_ index: Int) {
        guard choosingGap, drag == nil else { return }
        if let online {
            online.send(watching ? .guess(gap: index) : .place(gap: index))
            return
        }
        solo?.place(at: index)
        showPlacement(index)
        if demo == nil && round.isFinalReveal {
            let entry = ScoreEntry(id: UUID(), score: round.score, date: Date())
            if let updated = ScoreHistory.record(entry, in: scores) {
                scores = updated
                qualifyingScore = entry
            }
        }
    }

    private func showPlacement(_ index: Int) {
        // A double-tap can target a visible pocket away from the marker.
        let inPocket = !watching && staged && index == rail.gap
        if index != rail.gap { withAnimation(snap) { rail.center(index) } }
        if reduceMotion {
            if let reveal = round.reveal { rail.center(reveal.actual) }
            phase = .revealed
        } else if inPocket {
            // The ticket is already in the pocket; reveal it in place.
            if round.reveal?.correct == true { revealCard() }
            else { phase = .burning }
        } else {
            withAnimation(.smooth(duration: 0.36)) { phase = .flying }
        }
    }

    private func animatePlacement() async {
        guard let reveal = round.reveal else { return }
        do {
            switch phase {
            case .flying:
                try await Task.sleep(for: .milliseconds(370))
                if reveal.correct { revealCard() }
                else { phase = .burning }
            case .burning:
                try await Task.sleep(for: .milliseconds(180))
                withAnimation(.linear(duration: 0.58)) { burn = 1 }
                try await Task.sleep(for: .milliseconds(610))
                phase = .guiding
                withAnimation(motion) { rail.center(reveal.actual) }
            default: break
            }
        } catch { return } // The round left the screen.
    }

    // A fast flick and a ten-slot correction may settle at different times.
    private var readyToRestore: Bool {
        phase == .guiding && !scrolling && rail.centered && gap == round.reveal?.actual
    }

    private func revealCard() {
        withAnimation(reduceMotion ? nil : .spring(duration: 0.4, bounce: 0.22)) { phase = .revealed }
    }

    private func gapDescription(at index: Int) -> String {
        let cards = round.table
        guard (0...cards.count).contains(index) else { return "" }
        let left = index > 0 ? "After \(cards[index - 1].yearLabel), \(cards[index - 1].title)" : "Beginning of timeline"
        let right = index < cards.count ? "before \(cards[index].yearLabel), \(cards[index].title)" : "end of timeline"
        return "\(left), \(right)"
    }

    @ViewBuilder private var verdict: some View {
        if opening {
            Text("YOUR FREE CARD").font(.caption.bold()).tracking(2).foregroundStyle(sand)
        } else if let reveal = round.reveal, phase != .flying {
            let who = watching ? "\(online?.activeName ?? ""): " : ""
            let result = reveal.correct ? "Correct!  +1" : "Miss · \(reveal.gapsOff) \(reveal.gapsOff == 1 ? "slot" : "slots") off"
            Label(who + result,
                  systemImage: reveal.correct ? "checkmark.seal.fill" : "xmark.circle.fill")
                .font(.title3.bold()).foregroundStyle(reveal.correct ? teal : Edition.coral)
        } else if let demo {
            Text(demo.caption)
                .font(.caption.bold()).tracking(1.6).foregroundStyle(sand)
        } else if watching && !choosingGap {
            Label("Choosing a gap", systemImage: "eye").font(.subheadline.bold()).foregroundStyle(sand)
        } else {
            Group {
                if drag != nil {
                    Label(rail.paired ? "Drop before or after the year" : "Hold near either edge to scroll",
                          systemImage: "arrow.left.and.right")
                } else if staged {
                    Label("Double-tap “?” or tap \(placeTitle)", systemImage: "hand.tap")
                } else {
                    Label("Drag the card or tap a “?”", systemImage: "hand.draw")
                }
            }.font(.subheadline.bold()).lineLimit(1).minimumScaleFactor(0.75).foregroundStyle(sand)
        }
    }

    private func drawCard(_ event: Event, compact: Bool, expanded: Bool = false) -> some View {
        VStack(spacing: compact ? 4 : 9) {
            verdict
            hand(event, compact: compact, wide: false, expanded: expanded)
            if opening || phase == .revealed {
                Button("Learn More") { reading = event }.font(.subheadline.bold())
                    .frame(minHeight: opening ? 44 : nil)
            }
        }.frame(maxWidth: 600).padding(.horizontal, 20).padding(.vertical, compact ? 0 : 5)
    }

    @ViewBuilder private func face(_ event: Event, compact: Bool, wide: Bool, expanded: Bool) -> some View {
        if wide {
            PanoramaCard(cover: artwork.current, event: event, starting: opening, dated: opening || phase == .revealed,
                         animateArtwork: animateCardArt, read: { reading = event }) {
                verdict
            }
        } else {
            Exhibit(event: event, cover: artwork.current, dated: opening || phase == .revealed,
                    expanded: expanded, compact: compact, animateArtwork: animateCardArt)
        }
    }

    @ViewBuilder private func hand(_ event: Event, compact: Bool, wide: Bool, expanded: Bool = false) -> some View {
        let card = face(event, compact: compact, wide: wide, expanded: expanded)
            .contentShape(Rectangle())
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .named("game")) } action: { handFrame = $0 }
            .opacity(handOpacity)
            .animation(snap, value: hoverGap != nil)
            .gesture(cardDrag, isEnabled: choosingGap && demo == nil)
        if opening && !wide {
            Button { reading = event } label: { card }
                .buttonStyle(.plain).accessibilityIdentifier("tableCard.\(event.id)")
        } else {
            card.accessibilityElement(children: !opening && phase == .choosing ? .combine : .contain)
                .accessibilityIdentifier(opening ? "tableCard.\(event.id)" : "drawnCard")
        }
    }

    private var cardDrag: some Gesture {
        DragGesture(minimumDistance: 6, coordinateSpace: .named("game"))
            .updating($cardMotion) { value, state, _ in state = value }
            .onEnded { value in
                guard choosingGap, let index = rail.dropGap(at: value.location, last: railCards.count) else { return }
                rail.gap = index
                staged = true
            }
    }

    private func scrollAtEdge() async {
        guard let direction = dragEdge, var index = hoverGap else { return }
        let last = round.table.count
        // Expose a clipped target first. Dwell before advancing so a quick
        // drop on the outermost visible gap never skips it.
        let start = rail.edgeOffset(for: index, direction: direction, last: last)
        if CGFloat(direction) * (start - rail.offset) > 1 {
            withAnimation(snap) { rail.position.scrollTo(x: start) }
        }
        while (0...last).contains(index + direction) {
            do { try await Task.sleep(for: .milliseconds(530)) }
            catch { return }
            guard dragEdge == direction else { return }
            index += direction
            let x = rail.edgeOffset(for: index, direction: direction, last: last)
            withAnimation(snap) { rail.position.scrollTo(x: x) }
        }
    }

    private func jump(_ title: String, _ icon: String, _ index: Int, edge: Bool = false, wide: Bool = false) -> some View {
        Button { withAnimation(snap) { rail.center(index) } } label: {
            HStack {
                Image(systemName: icon)
                if wide { Text(title).font(.headline) }
            }
                .foregroundStyle(edge ? Edition.cream : teal)
                .frame(minWidth: 44, maxWidth: wide ? .infinity : 44, minHeight: wide ? 52 : 44)
                .background(teal.opacity(edge ? 0 : 0.10), in: RoundedRectangle(cornerRadius: 12))
                .contentShape(Rectangle())
        }.buttonStyle(.plain)
            .accessibilityLabel(title)
            .disabled(drag != nil || !(0...railCards.count).contains(index) || gap == index || (phase != .choosing && phase != .revealed))
    }

    private func timeline(_ event: Event) -> some View {
        let slot: CGFloat = tablet ? 106 : 92
        let pitch = rail.pitch
        let cards = railCards
        return VStack(spacing: 6) {
            if let online, online.canGuess {
                HStack(spacing: 6) {
                    Image(systemName: "eye.fill").accessibilityHidden(true)
                    Text("\(online.activeName): \(interval(online.board.gap, in: cards))")
                        .accessibilityIdentifier("livePlacement")
                }.font(.subheadline.bold().monospacedDigit()).foregroundStyle(sand)
                    .lineLimit(1).minimumScaleFactor(0.7).padding(.horizontal)
            }
            if let online, let guesses = online.board.observerGuesses, !guesses.isEmpty {
                VStack(spacing: 2) {
                    ForEach(Set(guesses.values).sorted(), id: \.self) { index in
                        guessReport(online, index: index, cards: cards)
                    }
                }
            }
            if let r = round.reveal, !r.correct, phase == .revealed, gap == r.actual {
                Text("\(event.yearLabel) belongs here")
                    .font(.subheadline.bold().monospacedDigit())
                    .foregroundStyle(sand)
                    .accessibilityIdentifier("ghost")
            } else if phase == .guiding {
                Text("Finding the right slot…").foregroundStyle(sand)
            } else if phase == .revealed {
                Text(round.reveal?.correct == true ? (watching ? "Added to their timeline" : "Added to your timeline") : "Tap any card to explore").bold()
            } else if phase != .choosing {
                Text(watching ? "Their placement" : "Your placement").bold()
            } else {
                Text("Gap \(gap + 1) of \(cards.count + 1)").font(.subheadline.bold().monospacedDigit())
            }
            ScrollView(.horizontal) {
                LazyHStack(spacing: 0) {
                    ForEach(0...cards.count, id: \.self) { index in
                        HStack(spacing: 0) {
                            pocket(index, event: event).frame(width: slot)
                            if index < cards.count {
                                card(cards[index]).frame(width: pitch - slot)
                            }
                        }
                        // Identical widths prevent LazyHStack from estimating the
                        // off-screen last pocket as another card on long rails.
                        .frame(width: pitch, alignment: .leading)
                        .padding(.top, 22)
                        .overlay(alignment: .topLeading) {
                            if !rail.paired { Gauge(pitch: pitch).frame(height: 14) }
                        }
                    }
                }
                .frame(height: railHeight)
                .padding(.trailing, slot - pitch)
                // Keep the dated card between both targets until the timeline grows.
                .containerRelativeFrame(.horizontal, alignment: .center) { width, _ in
                    width + CGFloat(cards.count) * rail.step
                }
            }
            .accessibilityIdentifier("timeline")
            .scrollPosition($rail.position)
            .scrollIndicators(.hidden)
            .scrollDisabled(watching && !choosingGap && phase == .choosing)
            .scrollTargetBehavior(TimelineSnap(pitch: rail.step, draggingCard: drag != nil))
            .onScrollGeometryChange(for: CGFloat.self) { $0.contentOffset.x } action: { _, offset in
                rail.track(offset, last: cards.count, draggingCard: drag != nil)
                // Rotation can shift an end pocket without changing the scroll phase.
                if !scrolling, drag == nil, !rail.centered { rail.center(rail.gap) }
            }
            .onScrollPhaseChange { previous, current, context in
                rail.phase = current
                guard current == .idle, drag == nil else { return }
                rail.settle(at: context.geometry.contentOffset.x, last: cards.count, from: previous)
                // A stopped flick or interrupted animation can bypass the
                // projected scroll target. Always finish on a real pocket.
                if !rail.centered { withAnimation(snap) { rail.center(rail.gap) } }
            }
            .frame(height: railHeight)
            .overlay(alignment: .top) {
                if rail.paired {
                    Gauge(pitch: pitch).frame(height: 14).allowsHitTesting(false)
                }
            }
            .overlay { if demo == .slide { DemoTouch(swipe: true) } }
            .allowsHitTesting(drag == nil && (choosingGap || phase == .revealed))
            .overlay(alignment: .top) {
                Image(systemName: "arrowtriangle.down.fill").foregroundStyle(online?.canGuess == true ? teal : sand)
                    .offset(x: hoverGap.map { rail.slotCenter($0).x - rail.frame.midX } ?? rail.markerOffset)
                    .shadow(color: sand.opacity(0.65), radius: 5).accessibilityHidden(true)
                    .allowsHitTesting(false)
            }
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .named("game")) } action: { rail.frame = $0 }
            Text(positionCaption(in: cards))
                .font(.subheadline.bold()).monospacedDigit().foregroundStyle(online?.canGuess == true ? teal : sand)
        }
    }

    // Keep the old rail geometry through the reveal. The new ticket occupies its
    // pocket until the next draw, when it gains an empty slot on each side.
    private var railCards: [Event] {
        guard let r = round.reveal, r.correct else { return round.table }
        var previous = round.table
        previous.remove(at: r.actual)
        return previous
    }

    @ViewBuilder private func pocket(_ index: Int, event: Event) -> some View {
        let active = gap == index
        ZStack {
            if phase == .revealed, let r = round.reveal, index == r.actual {
                Button { reading = event } label: {
                    RestoredTicket(event: event, cover: artwork.current, correct: r.correct)
                }.buttonStyle(.plain).accessibilityLabel("\(event.date), \(event.title)")
                    .accessibilityIdentifier("tableCard.\(event.id)")
                    .transition(reduceMotion ? .identity : .scale(scale: 0.28).combined(with: .opacity))
            } else if phase == .burning, index == round.reveal?.chosen {
                BurningTicket(cover: artwork.current, progress: burn)
            } else if phase == .choosing {
                let filled = active && staged && drag == nil
                ZStack {
                    if filled {
                        PocketTicket(cover: artwork.current)
                            .transition(reduceMotion ? .identity : .scale(scale: 0.9).combined(with: .opacity))
                    } else {
                        EmptyPocket(active: active, targeted: hoverGap == index)
                    }
                }
                .contentShape(Rectangle())
                // Let the second tap land before a single tap moves the pocket.
                .gesture(TapGesture(count: 2).exclusively(before: TapGesture()).onEnded { tap in
                    switch tap {
                    case .first: confirm(index)
                    case .second: select(index)
                    }
                })
                .accessibilityRepresentation {
                    if !choosingGap {
                        Text("Gap \(index + 1)").accessibilityValue(active ? "Selected" : "")
                    } else if filled {
                        Button(watching ? "Confirm guess" : "Confirm placement") { confirm(index) }
                            .accessibilityValue(gapDescription(at: index))
                    } else {
                        Button("Select gap \(index + 1)") { select(index) }
                            .accessibilityValue(gapDescription(at: index))
                            .accessibilityAction(named: watching ? "Confirm guess" : "Confirm placement") { confirm(index) }
                    }
                }
            } else {
                EmptyPocket(active: active)
                    .onTapGesture { withAnimation(snap) { rail.center(index) } }
                    .accessibilityHidden(true)
            }
        }.frame(width: 80, height: 118)
            .overlay(alignment: .topLeading) {
                if let online, online.canGuess, online.board.gap == index {
                    Image(systemName: "eye.fill").font(.caption.bold()).foregroundStyle(Edition.ink)
                        .frame(width: 28, height: 24).background(sand, in: Capsule())
                        .allowsHitTesting(false).accessibilityHidden(true)
                }
            }
            .overlay(alignment: .topTrailing) {
                if phase == .choosing, let online {
                    let count = online.board.observers(at: index).count
                    if count > 0 {
                        HStack(spacing: 2) {
                            Image(systemName: "person.fill")
                            if count > 1 { Text("\(count)") }
                        }.font(.caption.bold()).foregroundStyle(Edition.ink)
                            .padding(.horizontal, 6).frame(minWidth: 24, minHeight: 24).background(teal, in: Capsule())
                            .allowsHitTesting(false).accessibilityHidden(true)
                    }
                }
            }
            .scaleEffect(tablet ? 1.16 : 1)
    }

    private func select(_ index: Int) {
        guard choosingGap, drag == nil else { return }
        withAnimation(snap) {
            staged = true
            rail.center(index)
        }
    }

    private func positionCaption(in cards: [Event]) -> String {
        let edge = gap == 0 ? "Beginning · " : gap == cards.count ? "End · " : ""
        return edge + interval(gap, in: cards)
    }

    private func interval(_ gap: Int, in cards: [Event]) -> String {
        guard !cards.isEmpty else { return "" }
        if gap <= 0 { return "Before \(cards[0].yearLabel)" }
        if gap >= cards.count { return "After \(cards[cards.count - 1].yearLabel)" }
        return "Between \(cards[gap - 1].yearLabel) and \(cards[gap].yearLabel)"
    }

    private func card(_ event: Event) -> some View {
        let year = event.yearLabel
        let detail = event.date == year ? "" : String(event.date.dropLast(year.count)).trimmingCharacters(in: .whitespaces)
        return Button { reading = event } label: {
            VStack(spacing: 3) {
                Text(year).font(.system(tablet ? .title : .title2, design: .serif).bold().monospacedDigit()).foregroundStyle(Edition.ink)
                    .lineLimit(1).minimumScaleFactor(0.55)
                if !detail.isEmpty { Text(detail).font(.caption).foregroundStyle(.secondary) }
                Text(event.title).font((tablet ? Font.subheadline : .caption).weight(.medium)).lineLimit(4)
            }.multilineTextAlignment(.center)
                .padding(7).frame(maxWidth: .infinity).frame(height: tablet ? 138 : 118)
                .foregroundStyle(Edition.ink)
                .background(Edition.cream, in: .rect(cornerRadius: 12))
                .overlay { RoundedRectangle(cornerRadius: 9).inset(by: 4).stroke(Edition.ink.opacity(0.24)) }
                .clipped()
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(event.date), \(event.title)")
        .accessibilityHint("Learn more about this event")
        .accessibilityIdentifier("tableCard.\(event.id)")
    }

    private var finalTable: some View {
        ScrollView(.horizontal) {
            HStack(alignment: .top) {
                ForEach(round.table) { card($0).frame(width: tablet ? 218 : 190) }
            }.padding(.horizontal)
        }.fixedSize(horizontal: false, vertical: true)
    }
}

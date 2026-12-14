import SwiftUI

@main
struct ChronologyApp: App {
    @State private var session = UUID()
    @State private var showNewsreel = true

    var body: some Scene {
        WindowGroup {
            if showNewsreel {
                StartupNewsreel { showNewsreel = false }
            } else {
                GameLoader { session = UUID() }.id(session)
            }
        }
    }
}

private struct GameLoader: View {
    let restart: () -> Void
    @State private var round: Round?
    @State private var failed = false
    @State private var started = false
    @State private var mode = GameMode.standard
    @State private var showScores = false
    @AppStorage("chronology.collection") private var collectionID = CollectionDeck.classic.id
    @State private var saved = CollectionDeck.saved()
    private var collection: CollectionDeck {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-patentFixture") {
            return CollectionDeck.resolve("starlake", saved: [])
        }
        #endif
        return CollectionDeck.resolve(collectionID, saved: saved)
    }

    var body: some View {
        if !started {
            WelcomeView(mode: $mode, collection: Binding(get: { collection }, set: {
                saved = CollectionDeck.saved()
                collectionID = $0.id
            }), start: { started = true }, scores: { showScores = true },
                        showingScores: showScores)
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
                        fixture.place(at: 1)
                        fixture.advance()
                        round = fixture
                        return
                    }
                    if ProcessInfo.processInfo.arguments.contains("-firstGuessFixture") {
                        round = try Round(deck: deck.sorted { $0.year > $1.year }, shuffle: false)
                        return
                    }
                    if ProcessInfo.processInfo.arguments.contains("-lastGuessFixture") {
                        let sorted = deck.filter { $0.attribution == nil }.sorted { $0.year < $1.year }
                        // Make the final draw earlier than all ten dated table cards.
                        var fixture = try Round(deck: Array(sorted[1...10]) + [sorted[0]], shuffle: false)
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

private struct GameView: View {
    @State var round: Round
    let collection: CollectionDeck
    @State private var artwork: CardArtwork
    let restart: () -> Void
    @State private var gap = 0
    @State private var timelinePosition = ScrollPosition(x: 0)
    @State private var scrolling = false
    @State private var phase = PlacementPhase.choosing
    @State private var burn: CGFloat = 0
    @State private var centered = true
    @State private var confirmExit = false
    @State private var handY: CGFloat = 0
    @State private var slotY: CGFloat = 0
    @State private var reading: Event?
    @State private var hasDrawn = false
    @State private var qualifyingScore: ScoreEntry?
    @State private var enteringInitials = false
    @State private var initials = ""
    @State private var showScores = false
    @AppStorage private var scores: Data

    init(round: Round, collection: CollectionDeck, restart: @escaping () -> Void) {
        _round = State(initialValue: round)
        _artwork = State(initialValue: CardArtwork(theme: collection.cover))
        self.collection = collection
        _scores = AppStorage(wrappedValue: Data(), collection.scoresKey(round.mode))
        self.restart = restart
    }
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private var sand: Color { Edition.gold }
    private var teal: Color { Edition.mint }
    private var motion: Animation? { reduceMotion ? nil : .easeInOut(duration: 0.35) }

    var body: some View {
        VStack(spacing: 8) {
            HStack {
                Button { confirmExit = true } label: {
                    Image(systemName: "chevron.left").frame(width: 44, height: 44)
                }.accessibilityLabel("Leave game")
                Spacer()
                Text(collection.name).font(.system(.headline, design: .serif)).lineLimit(1)
                Spacer()
                Button { showScores = true } label: {
                    Image(systemName: "trophy").frame(width: 44, height: 44)
                }.accessibilityLabel("Scoreboard")
            }.padding(.horizontal, 10).tint(sand)
            if !hasDrawn && round.turn == 1 {
                Spacer()
                Text("YOUR STARTING CARD").font(.caption.bold()).tracking(2).foregroundStyle(sand)
                ScrollView {
                    let anchor = round.table[0]
                    Button { reading = anchor } label: {
                        Exhibit(event: anchor, cover: artwork.current, dated: true, expanded: true)
                    }.buttonStyle(.plain).accessibilityIdentifier("tableCard.\(anchor.id)")
                    Button("Learn More") { reading = anchor }.tint(sand).padding()
                    Text("Use this date to place your first draw.").foregroundStyle(.secondary)
                }.scrollBounceBehavior(.basedOnSize).padding(.horizontal, 20)
                Spacer()
                Button("Draw First Card") {
                    artwork.advance()
                    hasDrawn = true
                }.buttonStyle(Edition.Action()).padding(.horizontal, 20)
            } else if let event = round.drawn {
                if round.mode == .standard {
                    Text("Guess \(round.turn) of \(Round.guesses)  ·  \(round.score) correct")
                        .font(.subheadline.monospacedDigit())
                } else {
                    let remaining = Round.missLimit - round.misses
                    HStack {
                        Text("\(round.score) correct")
                        Spacer()
                        Text(remaining == 1 ? "1 miss left" : "\(remaining) misses left")
                            .foregroundStyle(remaining == 1 ? Edition.coral : Edition.cream)
                    }.font(.subheadline.bold().monospacedDigit()).padding(.horizontal)
                }
                if round.mode == .standard {
                    HStack(spacing: 5) {
                        ForEach(1...Round.guesses, id: \.self) { i in
                            Capsule().fill(i < round.turn ? teal : i == round.turn ? sand : Color.white.opacity(0.18))
                                .frame(height: 3)
                        }
                    }.padding(.horizontal, 24).accessibilityHidden(true)
                }
                Spacer(minLength: 0)
                ViewThatFits(in: .vertical) {
                    drawCard(event)
                    ScrollView { drawCard(event) }
                }
                Spacer(minLength: 0)
                timeline(event)
                HStack {
                    jump("First", "backward.end", 0, edge: true)
                    Spacer()
                    jump("Earlier", "chevron.left", gap - 1)
                    jump("Later", "chevron.right", gap + 1)
                    Spacer()
                    jump("Last", "forward.end", railCards.count, edge: true)
                }.padding(.horizontal).disabled(phase != .choosing && phase != .revealed)
                if round.reveal == nil {
                    Button("Place Here", action: place)
                        .disabled(scrolling || !centered)
                        .accessibilityValue(gapDescription)
                        .buttonStyle(Edition.Action()).padding(.horizontal, 20)
                } else {
                    Button(round.isFinalReveal ? "See Results" : "Draw Next") {
                        if let reveal = round.reveal, reveal.correct, gap > reveal.actual {
                            centerGap(gap + 1)
                        }
                        phase = .choosing
                        burn = 0
                        round.advance()
                        if !round.finished { artwork.advance() }
                        enteringInitials = round.finished && qualifyingScore != nil
                    }.buttonStyle(Edition.Action()).padding(.horizontal, 20)
                        .disabled(phase != .revealed || scrolling)
                }
            } else {
                Spacer()
                Image(systemName: "rosette").font(.system(size: 64)).foregroundStyle(sand)
                if round.mode == .longPlay {
                    Text(round.misses == Round.missLimit ? "Long Play · Three misses" : "Long Play · Deck completed")
                }
                Text("\(round.score) of \(round.score + round.misses) placed correctly").font(.title2.bold())
                Text("Your final table · Tap a card to explore").font(.caption)
                finalTable
                Button("High Scores") { showScores = true }
                Button("Back to New Game", action: restart).buttonStyle(Edition.Action()).padding(.horizontal, 20)
                Spacer()
            }
        }
        .padding(.bottom, 12)
        .background(LinearGradient(colors: [collection.tableColor, Edition.ink, Edition.ink],
                                   startPoint: .top, endPoint: .bottom).ignoresSafeArea())
        .preferredColorScheme(.dark)
        .tint(sand)
        .confirmationDialog("Leave this round?", isPresented: $confirmExit, titleVisibility: .visible) {
            Button("Leave game", role: .destructive, action: restart)
        }
        .sheet(item: $reading) { EventReader(event: $0) }
        .sheet(isPresented: $showScores) { ScoreBoard(mode: round.mode, collection: collection) }
        .sheet(isPresented: $enteringInitials) {
            VStack(spacing: 20) {
                Label("You made the board!", systemImage: "trophy.fill").font(.title2.bold())
                Text("Enter three initials for your \(round.mode.rawValue) score.")
                TextField("AAA", text: $initials)
                    .accessibilityLabel("Three initials")
                    .font(.system(.largeTitle, design: .monospaced).bold())
                    .multilineTextAlignment(.center)
                    .keyboardType(.asciiCapable)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .onChange(of: initials) { _, value in initials = ScoreHistory.letters(value) }
                Button("Save Initials") {
                    if let entry = qualifyingScore {
                        scores = ScoreHistory.sign(entry.id, with: initials, in: scores)
                    }
                    enteringInitials = false
                }.buttonStyle(.borderedProminent).disabled(ScoreHistory.letters(initials).count != 3)
                Button("Skip") { enteringInitials = false }
            }.padding().presentationDetents([.medium, .large])
        }
        .coordinateSpace(name: "game")
        .overlay {
            if phase == .flying {
                TicketBack(cover: artwork.current)
                    .frame(width: 82, height: 118)
                    .position(x: 0, y: slotY)
                    .frame(width: 0)
                    .transition(.asymmetric(insertion: .offset(y: handY - slotY), removal: .identity))
                    .allowsHitTesting(false).accessibilityHidden(true)
            }
        }
        .task(id: phase) { await animatePlacement() }
        .onChange(of: readyToRestore) { _, ready in if ready { revealCard() } }
        .sensoryFeedback(.selection, trigger: gap) { _, _ in phase == .choosing }
        .sensoryFeedback(trigger: phase) { _, new in
            if new == .burning { return .error }
            if new == .revealed && round.reveal?.correct == true { return .success }
            return nil
        }
    }

    private func place() {
        guard !scrolling, centered, phase == .choosing, round.reveal == nil else { return }
        // Grade exactly once, independently of presentation timing.
        round.place(at: gap)
        if round.isFinalReveal {
            let entry = ScoreEntry(id: UUID(), score: round.score, date: Date())
            if let updated = ScoreHistory.record(entry, in: scores) {
                scores = updated
                qualifyingScore = entry
            }
        }
        if reduceMotion {
            if let reveal = round.reveal { centerGap(reveal.actual) }
            phase = .revealed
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
                withAnimation(motion) { centerGap(reveal.actual) }
            default: break
            }
        } catch { return } // The round left the screen.
    }

    // A fast flick and a ten-slot correction may settle at different times.
    private var readyToRestore: Bool {
        phase == .guiding && !scrolling && centered && gap == round.reveal?.actual
    }

    private func revealCard() {
        withAnimation(reduceMotion ? nil : .spring(duration: 0.4, bounce: 0.22)) { phase = .revealed }
    }

    private var gapDescription: String {
        guard (0...round.table.count).contains(gap) else { return "" }
        let left = gap > 0 ? "After \(round.table[gap - 1].title)" : "Beginning of timeline"
        let right = gap < round.table.count ? "before \(round.table[gap].title)" : "end of timeline"
        return "\(left), \(right)"
    }

    private func drawCard(_ event: Event) -> some View {
        VStack(spacing: 9) {
            if let reveal = round.reveal, phase != .flying {
                Label(reveal.correct ? "Correct!  +1" : "Miss · \(reveal.gapsOff) \(reveal.gapsOff == 1 ? "slot" : "slots") off",
                      systemImage: reveal.correct ? "checkmark.seal.fill" : "xmark.circle.fill")
                    .font(.title3.bold()).foregroundStyle(reveal.correct ? teal : Edition.coral)
            } else {
                Text("WHERE DOES IT BELONG?").font(.caption.bold()).tracking(1.6).foregroundStyle(sand)
            }
            Exhibit(event: event, cover: artwork.current, dated: phase == .revealed)
                .onGeometryChange(for: CGFloat.self) { $0.frame(in: .named("game")).midY } action: { handY = $0 }
                .opacity(phase == .flying || phase == .burning ? 0.38 : 1)
            if phase == .revealed {
                Button("Learn More") { reading = event }.font(.subheadline.bold())
            }
        }.padding(.horizontal, 20).padding(.vertical, 5)
    }

    private func centerGap(_ index: Int) {
        // Gap zero starts at the viewport center; each following gap is one pitch away.
        timelinePosition.scrollTo(x: CGFloat(index) * TimelineSnap.pitch)
    }

    private func jump(_ title: String, _ icon: String, _ index: Int, edge: Bool = false) -> some View {
        Button { withAnimation(motion) { centerGap(index) } } label: {
            Image(systemName: icon)
                .foregroundStyle(edge ? Color.secondary : teal)
                .frame(minWidth: 44, minHeight: 44)
                .background(teal.opacity(edge ? 0 : 0.10), in: RoundedRectangle(cornerRadius: 10))
                .contentShape(Rectangle())
        }.buttonStyle(.plain)
            .accessibilityLabel(title)
            .disabled(!(0...railCards.count).contains(index) || gap == index)
    }

    private func timeline(_ event: Event) -> some View {
        let pitch = TimelineSnap.pitch
        let slot: CGFloat = 92
        let cards = railCards
        return VStack(spacing: 6) {
            if let r = round.reveal, !r.correct, phase == .revealed, gap == r.actual {
                Text("\(event.yearLabel) belongs here")
                    .font(.subheadline.bold().monospacedDigit())
                    .foregroundStyle(sand)
                    .accessibilityIdentifier("ghost")
            } else if phase == .guiding {
                Text("Finding the right slot…").foregroundStyle(sand)
            } else if phase == .revealed {
                Text(round.reveal?.correct == true ? "Added to your timeline" : "Tap any card to explore").bold()
            } else if phase != .choosing {
                Text("Your placement").bold()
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
                        .padding(.top, 22)
                        .overlay(alignment: .topLeading) { Gauge(pitch: pitch).frame(height: 14) }
                    }
                }
                .frame(height: 156)
                // Half a viewport of breathing room lets both end gaps reach the cursor.
                .containerRelativeFrame(.horizontal, alignment: .center) { width, _ in
                    width + CGFloat(cards.count) * pitch
                }
            }
            .accessibilityIdentifier("timeline")
            .scrollPosition($timelinePosition)
            .scrollIndicators(.hidden)
            .scrollTargetBehavior(TimelineSnap())
            .onScrollGeometryChange(for: RailPosition.self) { geometry in
                RailPosition(offset: geometry.contentOffset.x, pitch: pitch)
            } action: { _, position in
                gap = min(max(position.nearest, 0), cards.count)
                centered = position.centered
            }
            .onScrollPhaseChange { _, phase in scrolling = phase != .idle }
            .frame(height: 156)
            .allowsHitTesting(phase == .choosing || phase == .revealed)
            .overlay(alignment: .top) {
                Image(systemName: "arrowtriangle.down.fill").foregroundStyle(sand)
                    .shadow(color: sand.opacity(0.65), radius: 5).accessibilityHidden(true)
                    .allowsHitTesting(false)
            }
            .onGeometryChange(for: CGFloat.self) { $0.frame(in: .named("game")).midY + 11 } action: { slotY = $0 }
            Text(positionCaption)
                .font(.subheadline.bold()).monospacedDigit().foregroundStyle(sand)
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
            } else {
                RoundedRectangle(cornerRadius: 12)
                    .fill(sand.opacity(active ? 0.095 : 0.025))
                    .strokeBorder(sand.opacity(active ? 1 : 0.32), style: StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
                    .overlay {
                        Image(systemName: "plus").font(.title3.weight(.medium))
                            .foregroundStyle(sand.opacity(active ? 1 : 0.4))
                    }.scaleEffect(active ? 1 : 0.80)
                    .animation(reduceMotion ? nil : .easeOut(duration: 0.16), value: active)
                    .onTapGesture { withAnimation(motion) { centerGap(index) } }
                    .accessibilityHidden(true)
            }
        }.frame(width: 80, height: 118)
    }

    private var positionCaption: String {
        let cards = railCards
        if gap <= 0 { return "Beginning · Before \(cards[0].yearLabel)" }
        if gap >= cards.count { return "End · After \(cards[cards.count - 1].yearLabel)" }
        return "Between \(cards[gap - 1].yearLabel) and \(cards[gap].yearLabel)"
    }

    private func card(_ event: Event) -> some View {
        let year = event.yearLabel
        let detail = event.date == year ? "" : String(event.date.dropLast(year.count)).trimmingCharacters(in: .whitespaces)
        return Button { reading = event } label: {
            VStack(spacing: 3) {
                Text(year).font(.system(.title2, design: .serif).bold().monospacedDigit()).foregroundStyle(Edition.ink)
                    .lineLimit(1).minimumScaleFactor(0.55)
                if !detail.isEmpty { Text(detail).font(.caption).foregroundStyle(.secondary) }
                Text(event.title).font(.caption.weight(.medium)).lineLimit(4)
            }.multilineTextAlignment(.center)
                .padding(7).frame(maxWidth: .infinity).frame(height: 118)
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
                ForEach(round.table) { card($0).frame(width: TimelineSnap.pitch) }
            }.padding(.horizontal)
        }.fixedSize(horizontal: false, vertical: true)
    }
}

// Quantize only the projected resting offset. Native drag and momentum remain continuous.
private struct TimelineSnap: ScrollTargetBehavior {
    static let pitch: CGFloat = 210
    func updateTarget(_ target: inout ScrollTarget, context: TargetContext) {
        let projected = (target.rect.minX / Self.pitch).rounded() * Self.pitch
        target.rect.origin.x = min(max(0, projected), max(0, context.contentSize.width - context.containerSize.width))
    }
}

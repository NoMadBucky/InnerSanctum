import AVFoundation
import SwiftUI

struct StartupNewsreel: View {
    var explicitReplay = false
    let finish: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
    @Environment(\.scenePhase) private var scenePhase
    @State private var player: AVPlayer?
    @State private var demonstration: Round?
    private var bypass: Bool { !explicitReplay && (reduceMotion || voiceOver) }

    var body: some View {
        ZStack(alignment: .topTrailing) {
            if let player, let demonstration {
                // The film clock drives every cut, including after interruptions and rotation.
                TimelineView(.animation(minimumInterval: 1/30, paused: scenePhase != .active)) { _ in
                    let t = player.currentTime().seconds
                    ZStack {
                        GeometryReader { bounds in
                            let aspect = bounds.size.height / max(1, bounds.size.width)
                            // Open full bleed. Pull back to keep both landing legs in frame.
                            let zoom = max(0, min(1, (6.6 - t) / 1.4))
                            FilmPlate(player: player)
                                .scaleEffect(1 + max(0, aspect - 1) * zoom * zoom * (3 - 2 * zoom))
                        }.ignoresSafeArea()
                        sequence(at: t, round: demonstration)
                    }
                }
                .allowsHitTesting(false)
                .onReceive(NotificationCenter.default.publisher(for: .AVPlayerItemDidPlayToEndTime,
                                                                  object: player.currentItem)) { _ in finish() }
                .onReceive(NotificationCenter.default.publisher(for: .AVPlayerItemFailedToPlayToEndTime,
                                                                  object: player.currentItem)) { _ in finish() }
            }
            Button(action: finish) {
                Label("Skip Intro", systemImage: "forward.end.fill")
                    .font(.subheadline.bold()).padding(.horizontal, 14).frame(height: 44)
                    .background(.black.opacity(0.5), in: Capsule())
                    .overlay { Capsule().strokeBorder(Edition.gold.opacity(0.6)) }
            }.buttonStyle(.plain).padding(.horizontal, 14).padding(.top, 4)
        }
        .foregroundStyle(Edition.cream)
        .background(Color.black.ignoresSafeArea())
        .environment(\.colorScheme, .dark)
        .task {
            guard !bypass, let url = Bundle.main.url(forResource: "MilestonesNewsreel", withExtension: "mp4"),
                  let round = try? Self.sampleRound() else {
                finish()
                return
            }
            demonstration = round
            let reel = AVPlayer(url: url)
            player = reel
            if scenePhase == .active { reel.play() }
        }
        .onChange(of: bypass) { _, skip in if skip { finish() } }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active && !bypass { player?.play() } else { player?.pause() }
        }
        .onDisappear { player?.pause() }
    }

    // Deal an actual second turn, with the first flight and the Berlin Wall
    // already on the rail. This round is local to the reel.
    private static func sampleRound() throws -> Round {
        let deck = try CollectionDeck.classic.events(mode: .standard)
        let ids = ["Wright_Flyer", "Fall_of_the_Berlin_Wall", "Apollo_11"]
        let opening = ids.compactMap { id in deck.first { $0.id == id } }
        guard opening.count == ids.count else { throw DeckError.insufficientCards }
        var round = try Round(deck: opening + deck.filter { !ids.contains($0.id) }, shuffle: false)
        round.place(at: 1)
        round.advance()
        return round
    }

    private func sequence(at t: Double, round: Round) -> some View {
        GeometryReader { bounds in
            let size = bounds.size
            let title = min(112, size.width * 0.165)
            ZStack {
                // Extend the final navy frame through the portrait letterbox.
                if t >= 10 { Edition.ink.ignoresSafeArea() }
                if t < 3.3 {
                    VStack(spacing: 8) {
                        Text("BLONIEN PRODUCTIONS").font(.headline).tracking(3)
                        Text("presents").font(.system(.title3, design: .serif).italic())
                    }.shadow(radius: 5).offset(y: size.height * 0.28)
                        .opacity(fade(t, from: 0.65, to: 3.25))
                } else if t < 6.5 {
                    Masthead(size: title).padding(.horizontal, 22)
                        .scaleEffect(reduceMotion ? 1 : 0.92 + 0.04 * (t - 3.3))
                        .opacity(fade(t, from: 3.3, to: 6.35))
                } else if t < 9.3 {
                    VStack(spacing: 7) {
                        Text("APOLLO 11").font(.headline.bold()).tracking(4).foregroundStyle(Edition.gold)
                        Text("The Moon landing").font(.system(.title, design: .serif).bold())
                    }.offset(y: min(size.width * 0.34, size.height * 0.32))
                        .opacity(fade(t, from: 6.5, to: 9.12))
                }
                if t >= 8.92 && t < 21.88 {
                    GameView(round: round, collection: .classic, demo: DemoStep(time: t), restart: {})
                        .accessibilityHidden(true)
                        .overlay(alignment: .topLeading) {
                            Label("Gameplay demo", systemImage: "film")
                                .font(.subheadline.bold()).foregroundStyle(Edition.gold)
                                .frame(height: 52).padding(.leading, 18)
                        }
                        .opacity(fade(t, from: 8.92, to: 21.88))
                }
                if t >= 21.48 {
                    VStack(spacing: 0) {
                        TitleArt(height: min(340, size.height * 0.44))
                        Masthead(size: title).padding(.horizontal, 22)
                        Text("Find your place in history.")
                            .font(.system(.title2, design: .serif).italic()).padding(.top, 24)
                    }.opacity(fade(t, from: 21.48, to: 25))
                }
            }.frame(width: size.width, height: size.height)
        }
    }

    private func fade(_ t: Double, from: Double, to: Double) -> Double {
        min(1, max(0, min(t - from, to - t) / 0.4))
    }
}

enum DemoStep {
    case watch, slide, between, press, place

    init(time: Double) {
        switch time {
        case ..<10.5: self = .watch
        case ..<11.65: self = .slide
        case ..<16.3: self = .between
        case ..<17.72: self = .press
        default: self = .place
        }
    }

    var caption: String {
        switch self {
        case .watch, .slide: "SLIDING THE TIMELINE"
        case .between: "BETWEEN 1903 AND 1989"
        case .press, .place: "PLACING THE CARD"
        }
    }
}

struct DemoTouch: View {
    var swipe = false
    @State private var moved = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Circle().fill(.white.opacity(0.65))
            .overlay { Circle().stroke(Edition.ink.opacity(0.75), lineWidth: 2) }
            .padding(5).overlay { Circle().stroke(.white, lineWidth: 2) }
            .frame(width: 42, height: 42).shadow(radius: 4)
            .scaleEffect(!swipe && moved ? 0.74 : 1)
            .offset(x: swipe ? (moved ? -105 : 105) : 72, y: swipe ? 28 : 4)
            .onAppear {
                withAnimation(reduceMotion ? nil : .easeInOut(duration: swipe ? 0.96 : 0.22)
                    .delay(swipe ? 0 : 1.13)) { moved = true }
            }
    }
}

private struct FilmPlate: UIViewRepresentable {
    let player: AVPlayer
    final class Surface: UIView {
        override class var layerClass: AnyClass { AVPlayerLayer.self }
        override func layoutSubviews() {
            super.layoutSubviews()
            // Fill a landscape window; limit portrait cropping of the lunar module.
            (layer as? AVPlayerLayer)?.videoGravity = bounds.width > bounds.height ? .resizeAspectFill : .resizeAspect
        }
    }

    func makeUIView(context: Context) -> Surface {
        let view = Surface()
        (view.layer as? AVPlayerLayer)?.player = player
        return view
    }

    func updateUIView(_ view: Surface, context: Context) {}
}

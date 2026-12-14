import AVFoundation
import SwiftUI

struct StartupNewsreel: View {
    var explicitReplay = false
    let finish: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
    @Environment(\.scenePhase) private var scenePhase
    @State private var player: AVPlayer?
    private var bypass: Bool { !explicitReplay && (reduceMotion || voiceOver) }

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Edition.ink.ignoresSafeArea()
            if let player {
                TimelineView(.animation(minimumInterval: 1/30, paused: scenePhase != .active)) { _ in
                    let t = player.currentTime().seconds
                    GeometryReader { frame in
                        let size = frame.size
                        ZStack {
                            // Follow the horizon from the desert to the skyline and
                            // into the star atlas. All three shots are pack artwork.
                            panorama("world-1", at: t, start: 0)
                            panorama("america-3", at: t, start: 1.43)
                            panorama("classic", at: t, start: 3.16)
                            LinearGradient(colors: [.clear, .clear, Edition.ink.opacity(0.95)],
                                           startPoint: .top, endPoint: .bottom)
                            VStack(spacing: 10) {
                                Text("BLONIEN PRODUCTIONS").font(.headline.bold()).tracking(3)
                                Text("presents").font(.system(.title2, design: .serif).italic())
                            }.opacity(min(1, max(0, min(t, 3.5-t)/0.52)))
                                .shadow(color: .black, radius: 5)
                                .offset(y: size.height * 0.32)
                            Masthead(size: min(size.width * 0.17, size.height * 0.14))
                                .padding(.horizontal, 20)
                                .opacity(min(1, max(0, (t-3.64)/0.68)))
                                .offset(y: size.height * 0.32)
                        }
                        .frame(width: size.width, height: size.height)
                    }.ignoresSafeArea()
                }
                .allowsHitTesting(false)
                .onReceive(NotificationCenter.default.publisher(for: .AVPlayerItemDidPlayToEndTime,
                                                                  object: player.currentItem)) { _ in finish() }
                .onReceive(NotificationCenter.default.publisher(for: .AVPlayerItemFailedToPlayToEndTime,
                                                                  object: player.currentItem)) { _ in finish() }
            }
            Button("Skip Intro", systemImage: "forward.end.fill", action: finish)
                .buttonStyle(.plain).font(.subheadline.bold())
                .padding(.horizontal, 16).frame(height: 44)
                .background(.black.opacity(0.65), in: Capsule())
                .padding(.horizontal, 14).padding(.top, 4)
        }
        .foregroundStyle(Edition.cream)
        .preferredColorScheme(.dark)
        .task {
            guard !bypass, let url = Bundle.main.url(forResource: "Opening", withExtension: "m4a") else {
                finish()
                return
            }
            let intro = AVPlayer(url: url)
            player = intro
            if scenePhase == .active { intro.play() }
        }
        .onChange(of: bypass) { _, skip in if skip { finish() } }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active && !bypass { player?.play() } else { player?.pause() }
        }
        .onDisappear { player?.pause() }
    }

    private func panorama(_ art: String, at t: Double, start: Double) -> some View {
        Color.clear.overlay {
            Image(art).resizable().scaledToFill()
                .scaleEffect(reduceMotion ? 1 : 1.14 - 0.025 * max(0, t - start))
        }.clipped().opacity(start == 0 ? 1 : max(0, min(1, (t-start)/0.75)))
    }
}

struct HowToPlay: View {
    let finish: () -> Void
    @Environment(\.scenePhase) private var scenePhase
    @State private var player: AVPlayer?
    @State private var paused = false
    @State private var demonstration: Round?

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
                            let zoom = max(0, min(1, (3.2 - t) / 1.4))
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
            HStack(spacing: 4) {
                Button {
                    paused.toggle()
                    if paused { player?.pause() } else { player?.play() }
                } label: {
                    Image(systemName: paused ? "play.fill" : "pause.fill").frame(width: 44, height: 44)
                }.accessibilityLabel(paused ? "Resume film" : "Pause film")
                Button("Done", action: finish).frame(minWidth: 58, minHeight: 44)
            }.buttonStyle(.plain).font(.subheadline.bold()).padding(.horizontal, 6)
                .background(.black.opacity(0.65), in: Capsule())
                .padding(.horizontal, 14).padding(.top, 4)
        }
        .foregroundStyle(Edition.cream)
        .background(Color.black.ignoresSafeArea())
        .environment(\.colorScheme, .dark)
        .task {
            guard let url = Bundle.main.url(forResource: "HowToPlay", withExtension: "mp4"),
                  let round = try? Self.sampleRound() else {
                finish()
                return
            }
            demonstration = round
            let reel = AVPlayer(url: url)
            player = reel
            if scenePhase == .active { reel.play() }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active && !paused { player?.play() } else { player?.pause() }
        }
        .onDisappear { player?.pause() }
    }

    // Deal an actual second turn, with the first flight and the Berlin Wall
    // already on the rail. This round is local to the reel.
    private static func sampleRound() throws -> Round {
        let deck = try CollectionDeck.classic.events(mode: .standard)
        let ids = ["Wright_Flyer", "Fall_of_the_Berlin_Wall", "Apollo_11", "Sputnik_1"]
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
            ZStack {
                if t < 3.2 {
                    VStack(spacing: 12) {
                        Text("HOW TO PLAY").font(.headline.bold()).tracking(4).foregroundStyle(Edition.gold)
                        Masthead(size: min(100, size.width * 0.165))
                    }.padding(.horizontal, 22).shadow(radius: 8)
                        .opacity(fade(t, from: 0.25, to: 3.2))
                } else if t >= 25 && t < 28.45 {
                    VStack(spacing: 7) {
                        Text("APOLLO 11").font(.headline.bold()).tracking(4).foregroundStyle(Edition.gold)
                        Text("The Moon landing").font(.system(.title, design: .serif).bold())
                    }.offset(y: min(size.width * 0.34, size.height * 0.32))
                        .opacity(fade(t, from: 25, to: 28.45))
                }
                if (2.8..<25.25).contains(t) || t >= 51.65 {
                    LessonSlide(time: t, anchor: round.table[0])
                        .opacity(t < 26 ? fade(t, from: 2.8, to: 25.25) : fade(t, from: 51.65, to: 61))
                }
                if t >= 28.0 && t < 52 {
                    GameView(round: round, collection: .classic, demo: DemoStep(time: t), restart: {})
                        .accessibilityHidden(true)
                        .opacity(fade(t, from: 28, to: 52))
                }
            }.frame(width: size.width, height: size.height)
        }
    }

    private func fade(_ t: Double, from: Double, to: Double) -> Double {
        min(1, max(0, min(t - from, to - t) / 0.4))
    }
}

enum DemoStep {
    case watch, slide, between, press, place, next, wrongGap, miss

    init(time: Double) {
        switch time {
        case ..<29.5: self = .watch
        case ..<30.65: self = .slide
        case ..<36.3: self = .between
        case ..<37.72: self = .press
        case ..<41.9: self = .place
        case ..<44.6: self = .next
        case ..<46.18: self = .wrongGap
        default: self = .miss
        }
    }

    var caption: String {
        switch self {
        case .watch, .slide: "SLIDE BY YEAR"
        case .between: "BETWEEN 1903 AND 1989"
        case .press, .place: "PLACING THE CARD"
        case .next: "DRAW NEXT CARD"
        case .wrongGap, .miss: "A MISSED PLACEMENT"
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

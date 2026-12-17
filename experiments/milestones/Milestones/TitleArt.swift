import AVFoundation
import SwiftUI

struct TitleArt: View {
    let height: CGFloat
    var animate = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase
    @State private var player: AVQueuePlayer?
    @State private var looper: AVPlayerLooper?

    var body: some View {
        Color.clear.frame(height: height)
            .overlay {
                Image("hourglass-still").resizable().scaledToFill()
                if let player, !reduceMotion { FilmPlate(player: player) }
            }
            .clipped()
            .mask {
                LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .white, location: 0.13),
                                       .init(color: .white, location: 0.87), .init(color: .clear, location: 1)],
                               startPoint: .top, endPoint: .bottom)
                .mask {
                    LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .white, location: 0.15),
                                           .init(color: .white, location: 0.85), .init(color: .clear, location: 1)],
                                   startPoint: .leading, endPoint: .trailing)
                }
            }
            .allowsHitTesting(false).accessibilityHidden(true)
            .onChange(of: animate && !reduceMotion && scenePhase == .active, initial: true) { _, playing in
                guard playing else { player?.pause(); return }
                if player == nil, let url = Bundle.main.url(forResource: "Hourglass", withExtension: "mp4") {
                    let queue = AVQueuePlayer()
                    queue.isMuted = true
                    looper = AVPlayerLooper(player: queue, templateItem: AVPlayerItem(url: url))
                    player = queue
                }
                player?.play()
            }
            .onDisappear { player?.pause() }
    }
}

struct Masthead: View {
    var size: CGFloat
    var taglineOpacity = 1.0
    var body: some View {
        VStack(spacing: 5) {
            Text("Milestones")
                .font(.custom("IowanOldStyle-Bold", fixedSize: size))
                .tracking(-size * 0.045).lineLimit(1).minimumScaleFactor(0.5)
                .foregroundStyle(LinearGradient(colors: [.white, Edition.cream, Edition.gold],
                                                startPoint: .top, endPoint: .bottom))
                .shadow(color: .black.opacity(0.4), radius: 6, y: 4)
            HStack(spacing: 12) {
                ornament
                Text("A SNAP HISTORY GAME").font(.system(size: min(14, size * 0.18), weight: .bold))
                    .tracking(min(3.8, size * 0.04)).lineLimit(1).minimumScaleFactor(0.7).layoutPriority(1)
                ornament.rotationEffect(.degrees(180))
            }.foregroundStyle(Edition.gold).frame(maxWidth: size * 5).opacity(taglineOpacity)
        }.accessibilityElement(children: .combine)
    }

    private var ornament: some View {
        Rectangle().fill(LinearGradient(colors: [.clear, Edition.gold], startPoint: .leading, endPoint: .trailing))
            .frame(height: 1).overlay(alignment: .trailing) {
                Rectangle().frame(width: 5, height: 5).rotationEffect(.degrees(45))
            }
    }
}

import SwiftUI

struct PackButtonStyle: PrimitiveButtonStyle {
    let play: () -> Void

    func makeBody(configuration: Configuration) -> some View {
        // Wait for the second tap before letting a single tap change screens.
        configuration.label
            .contentShape(Rectangle())
            .gesture(TapGesture(count: 2).exclusively(before: TapGesture()).onEnded { tap in
                switch tap {
                case .first: play()
                case .second: configuration.trigger()
                }
            })
            .accessibilityAction(named: "New Game", play)
    }
}

struct PackArt: View {
    let cover: String
    var animate = false

    var body: some View {
        Color.clear
            .overlay {
                Image(cover).resizable().scaledToFill()
                    .overlay {
                        if cover == "badgers" { BadgerDance(animate: animate) }
                    }
            }
            .clipped()
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

private struct BadgerDance: View {
    let animate: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase

    // Four cutouts, in the order and timing of the nine 50 ms GIF frames.
    private static let dance = [0, 1, 2, 2, 2, 2, 1, 0, 3]

    var body: some View {
        let playing = animate && !reduceMotion && scenePhase == .active
        TimelineView(.animation(minimumInterval: 0.05, paused: !playing)) { tick in
            let frame = Int(tick.date.timeIntervalSinceReferenceDate * 20) % Self.dance.count
            let pose = playing ? Self.dance[frame] : 3
            GeometryReader { bounds in
                let side = bounds.size.width
                Image("badger-dance").resizable()
                    .frame(width: side * 4, height: side)
                    .offset(x: -CGFloat(pose) * side)
                    .animation(nil, value: pose)
            }.clipped()
        }
        .aspectRatio(1, contentMode: .fit)
        // Size against the uncropped banner's 420-pixel inner circle.
        .scaleEffect(420.0 / 1000)
    }
}

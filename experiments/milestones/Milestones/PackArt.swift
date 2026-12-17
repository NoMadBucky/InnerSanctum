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
    var motionTheme: String?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase

    private var playing: Bool { animate && !reduceMotion && scenePhase == .active }
    private var illustration: some View { Image(cover).resizable().scaledToFill() }

    var body: some View {
        Color.clear
            .overlay {
                if cover == "badgers" {
                    illustration.overlay { BadgerDance(playing: playing) }
                } else if playing, let light = LeadCardLight.themes[motionTheme ?? cover] {
                    TimelineView(.animation(minimumInterval: 1.0 / 24)) { tick in
                        let elapsed = tick.date.timeIntervalSinceReferenceDate
                        let angle = 2 * Double.pi * elapsed.truncatingRemainder(dividingBy: light.period) / light.period
                        let swell = (1 - cos(angle)) / 2
                        illustration
                            .overlay { light.highlight(angle: angle, swell: swell) }
                            .scaleEffect(1 + 0.045 * swell, anchor: light.focus)
                    }
                } else {
                    illustration
                }
            }
            .clipped()
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}

private struct LeadCardLight {
    let color: Color
    let focus: UnitPoint
    let travel: CGFloat
    let period: TimeInterval

    private init(_ color: Color, x: CGFloat, y: CGFloat, travel: CGFloat, period: TimeInterval = 9) {
        self.color = color
        self.focus = UnitPoint(x: x, y: y)
        self.travel = travel
        self.period = period
    }

    private static let amber = Color(red: 1, green: 0.70, blue: 0.32)
    private static let dusk = Color(red: 0.58, green: 0.78, blue: 1)
    private static let neon = Color(red: 0.97, green: 0.42, blue: 0.78)

    // Positions follow the full artwork, so the light stays with the subject
    // as the visible crop changes. Only the lead design has a light.
    static let themes: [String: Self] = [
        "classic": Self(.yellow, x: 0.50, y: 0.48, travel: 0.15),
        "world": Self(amber, x: 0.50, y: 0.48, travel: 0.11, period: 11),
        "america": Self(amber, x: 0.66, y: 0.34, travel: 0.08, period: 11),
        "packers": Self(.yellow, x: 0.49, y: 0.26, travel: 0.25, period: 7),
        "court": Self(amber, x: 0.43, y: 0.39, travel: 0.09),
        "apgov": Self(.yellow, x: 0.51, y: 0.51, travel: 0.12),
        "cinema": Self(amber, x: 0.48, y: 0.54, travel: 0.24, period: 7),
        "synth": Self(neon, x: 0.50, y: 0.60, travel: 0.26, period: 5),
        "wisconsin": Self(amber, x: 0.50, y: 0.44, travel: 0.20, period: 12),
        "madison": Self(dusk, x: 0.60, y: 0.43, travel: 0.16, period: 10),
        "brewers": Self(amber, x: 0.50, y: 0.46, travel: 0.16, period: 8),
        "bucks": Self(.yellow, x: 0.53, y: 0.34, travel: 0.26, period: 7),
        "starlake": Self(dusk, x: 0.61, y: 0.65, travel: 0.12, period: 12),
        "heartland": Self(.yellow, x: 0.49, y: 0.45, travel: 0.23, period: 12),
        "tiedye": Self(neon, x: 0.49, y: 0.50, travel: 0.18, period: 6),
        "personal": Self(amber, x: 0.58, y: 0.41, travel: 0.05, period: 10)
    ]

    func highlight(angle: Double, swell: Double) -> some View {
        GeometryReader { bounds in
            let center = UnitPoint(x: focus.x + travel * sin(angle), y: focus.y + 0.04 * cos(angle))
            RadialGradient(colors: [color.opacity(0.16 + 0.30 * swell), .clear], center: center,
                           startRadius: 0, endRadius: bounds.size.height * 0.74)
                .blendMode(.screen)
        }
    }
}

private struct BadgerDance: View {
    let playing: Bool

    // Four cutouts, in the order and timing of the nine 50 ms GIF frames.
    private static let dance = [0, 1, 2, 2, 2, 2, 1, 0, 3]

    var body: some View {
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

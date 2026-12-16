import AVFoundation
import SwiftUI

// The opening runs on one film clock, including the move from full-screen
// footage to a card. Rotation and interruptions never restart a cue.
struct OpeningSequence: View {
    let player: AVPlayer
    let time: Double
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private func progress(_ start: Double, _ end: Double) -> Double {
        let u = min(1, max(0, (time - start) / (end - start)))
        return u * u * (3 - 2 * u)
    }

    // Match the pullback, paper sounds and final dissolve in build_newsreel.py.
    private var pullback: Double { progress(6.1, 11) }
    private var draw: CGFloat { reduceMotion ? (time >= 21.8 ? 1 : 0) : progress(21.1, 22.5) }
    private var drop: CGFloat { reduceMotion ? (time >= 25.9 ? 1 : 0) : progress(24.55, 25.9) }
    private var reveal: Double { progress(25.75, 26.05) }

    var body: some View {
        GeometryReader { bounds in
            let size = bounds.size
            let ticket = min(size.width * 0.28, size.height * 0.21, 210)
            let railY = size.height * (0.74 - 0.14 * drop)
            ZStack {
                if time >= 21.1 {
                    Image("classic-1").resizable().scaledToFill().opacity(0.12)
                        .frame(width: size.width, height: size.height).clipped()
                    timeline(ticket)
                        .position(x: size.width / 2, y: railY)
                        .opacity(progress(21.65, 22.65))
                    Text("Watch your timeline grow.")
                        .font(.custom("IowanOldStyle-Bold", fixedSize: min(size.width * 0.095, size.height * 0.074)))
                        .multilineTextAlignment(.center)
                        .frame(width: size.width * 0.86)
                        .position(x: size.width / 2, y: size.height * 0.32)
                        .opacity(progress(25.95, 26.65))
                }
                if time < 26.05 {
                    film(size, ticket: ticket, railY: railY)
                }
                if time < 22.5 { titles(size) }
            }
            .frame(width: size.width, height: size.height)
        }
    }

    private func titles(_ size: CGSize) -> some View {
        let type = min(size.width * 0.085, size.height * 0.067)
        // Lift the scrim for the full hourglass, then restore it over the train.
        let clearGlass = progress(9, 11) * (1 - progress(14, 14.8))
        return ZStack {
            LinearGradient(stops: [.init(color: .clear, location: 0.48),
                                   .init(color: Edition.ink.opacity(0.20), location: 0.62),
                                   .init(color: Edition.ink.opacity(0.92), location: 0.78),
                                   .init(color: Edition.ink, location: 1)],
                           startPoint: .top, endPoint: .bottom)
                .opacity(0.88 * progress(2.45, 3.25) * (1 - clearGlass) * (1 - draw))
            ZStack {
                VStack(spacing: 7) {
                    Text("BLONIEN PRODUCTIONS").font(.system(size: type * 0.52, weight: .bold)).tracking(3)
                    Text("presents").font(.system(size: type * 0.68, design: .serif).italic())
                }
                .opacity(progress(3, 3.6) * (1 - progress(5.45, 6.05)))
                Masthead(size: type * 2, taglineOpacity: progress(7.5, 8.05))
                    .opacity(progress(6.2, 6.9) * (1 - progress(13.35, 14.15)))
                VStack(spacing: 7) {
                    Text("A world of history,").font(.custom("IowanOldStyle-Bold", fixedSize: type))
                    Text("shuffled into a deck of cards.")
                        .font(.custom("IowanOldStyle-Italic", fixedSize: type * 0.68))
                        .foregroundStyle(Edition.gold).opacity(progress(17.25, 17.85))
                }
                .opacity(progress(14.45, 15.1) * (1 - progress(20.25, 20.95)))
            }
            .lineLimit(1).minimumScaleFactor(0.7)
            .padding(.horizontal, 20).shadow(color: .black, radius: 5)
            .offset(y: size.height * 0.29)
        }
    }

    // Keep the same player layer as the archival footage recedes into the
    // illustration of the undated card. The square plate fills either crop.
    private func film(_ size: CGSize, ticket: CGFloat, railY: CGFloat) -> some View {
        let card = min(size.width * 0.85, size.height * 0.49, 600)
        let width = size.width + (card - size.width) * draw
        let height = size.height + (card * 0.6 - size.height) * draw
        let side = max(width, height)
        // The square film leaves room for the brass caps in landscape. In
        // portrait, bring the glass closer and ease back as the train arrives.
        let zoom = 1 + max(0, 1.26 * height / side - 1) * pullback * (1 - progress(14, 17.6))
        let y = size.height * (0.5 - 0.15 * draw)
        let shape = RoundedRectangle(cornerRadius: card * 0.056 * draw)
        return VStack(spacing: 0) {
            Color.clear.frame(width: width, height: height)
                .overlay { FilmPlate(player: player).frame(width: side * zoom, height: side * zoom) }
                .clipped()
            Text("Apollo 11 lands on the Moon")
                .font(.custom("IowanOldStyle-Bold", fixedSize: card * 0.078))
                .multilineTextAlignment(.center).foregroundStyle(Edition.ink)
                .frame(width: card * 0.9, height: card * 0.26)
                .opacity(progress(22.1, 22.5))
                .frame(width: width, height: card * 0.26 * draw).background(Edition.cream)
        }
        .clipShape(shape)
        .overlay { shape.strokeBorder(Edition.gold.opacity(draw), lineWidth: 2) }
        .scaleEffect(1 + (ticket / card - 1) * drop)
        .position(x: size.width / 2, y: y + (railY - y) * drop)
        .opacity(1 - reveal)
    }

    private func timeline(_ width: CGFloat) -> some View {
        let shape = RoundedRectangle(cornerRadius: width * 0.11)
        return HStack(spacing: width * 0.10) {
            milestone("1903", "First\nflight", width)
            ZStack {
                shape.strokeBorder(Edition.gold, style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
                    .overlay { Image(systemName: "plus").font(.title2.bold()).foregroundStyle(Edition.gold) }
                    .opacity(1 - reveal)
                milestone("1969", "Moon\nlanding", width, color: Edition.mint)
                    .shadow(color: Edition.mint.opacity(0.45), radius: 12)
                    .opacity(reveal)
            }.frame(width: width, height: width * 1.25)
            milestone("1989", "Berlin Wall\nfalls", width)
        }
        .overlay(alignment: .top) {
            HStack(spacing: 0) {
                ForEach(0..<3) { _ in Gauge(pitch: width * 1.1) }
            }
            .frame(height: 14)
            .overlay { Image(systemName: "arrowtriangle.down.fill").foregroundStyle(Edition.gold) }
            .offset(y: -22)
        }
    }

    private func milestone(_ year: String, _ title: String, _ width: CGFloat, color: Color = Edition.cream) -> some View {
        VStack(spacing: width * 0.06) {
            Text(year).font(.custom("IowanOldStyle-Bold", fixedSize: width * 0.29))
            Text(title).font(.system(size: width * 0.14, weight: .medium)).multilineTextAlignment(.center)
        }
        .frame(width: width, height: width * 1.25)
        .foregroundStyle(Edition.ink)
        .background(color, in: .rect(cornerRadius: width * 0.11))
        .overlay { RoundedRectangle(cornerRadius: width * 0.08).inset(by: 4).stroke(Edition.ink.opacity(0.24)) }
    }
}

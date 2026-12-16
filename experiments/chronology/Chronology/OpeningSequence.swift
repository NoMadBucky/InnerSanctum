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

    private var draw: CGFloat { reduceMotion ? (time >= 9.4 ? 1 : 0) : progress(8.98, 9.86) }
    private var drop: CGFloat { reduceMotion ? (time >= 12.2 ? 1 : 0) : progress(11.42, 12.2) }
    private var reveal: Double { progress(12.10, 12.30) }

    var body: some View {
        GeometryReader { bounds in
            let size = bounds.size
            let ticket = min(size.width * 0.28, size.height * 0.21, 210)
            let railY = size.height * (0.74 - 0.14 * drop)
            ZStack {
                if time >= 8.9 {
                    Image("classic-1").resizable().scaledToFill().opacity(0.12)
                        .frame(width: size.width, height: size.height).clipped()
                    timeline(ticket)
                        .position(x: size.width / 2, y: railY)
                        .opacity(progress(9.34, 9.96))
                    Text("Watch your timeline grow.")
                        .font(.custom("IowanOldStyle-Bold", fixedSize: min(size.width * 0.095, size.height * 0.074)))
                        .multilineTextAlignment(.center)
                        .frame(width: size.width * 0.86)
                        .position(x: size.width / 2, y: size.height * 0.32)
                        .opacity(progress(12.22, 12.72))
                }
                if time < 12.3 {
                    film(size, ticket: ticket, railY: railY)
                }
                if time < 9.3 { titles(size) }
            }
            .frame(width: size.width, height: size.height)
        }
    }

    private func titles(_ size: CGSize) -> some View {
        let type = min(size.width * 0.085, size.height * 0.067)
        return ZStack {
            LinearGradient(stops: [.init(color: .clear, location: 0.48),
                                   .init(color: Edition.ink.opacity(0.20), location: 0.62),
                                   .init(color: Edition.ink.opacity(0.92), location: 0.78),
                                   .init(color: Edition.ink, location: 1)],
                           startPoint: .top, endPoint: .bottom)
                .opacity(0.88 * progress(1.3, 2) * (1 - draw))
            ZStack {
                VStack(spacing: 7) {
                    Text("BLONIEN PRODUCTIONS").font(.system(size: type * 0.52, weight: .bold)).tracking(3)
                    Text("presents").font(.system(size: type * 0.68, design: .serif).italic())
                }
                .opacity(progress(1.75, 2.2) * (1 - progress(3.48, 3.92)))
                Masthead(size: type * 2)
                    .opacity(progress(3.9, 4.35) * (1 - progress(5.44, 5.88)))
                VStack(spacing: 7) {
                    Text("A world of history,").font(.custom("IowanOldStyle-Bold", fixedSize: type))
                    Text("shuffled into a deck of cards.")
                        .font(.custom("IowanOldStyle-Italic", fixedSize: type * 0.68))
                        .foregroundStyle(Edition.gold).opacity(progress(7.25, 7.65))
                }
                .opacity(progress(5.8, 6.2) * (1 - progress(8.98, 9.3)))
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
        let y = size.height * (0.5 - 0.15 * draw)
        let shape = RoundedRectangle(cornerRadius: card * 0.056 * draw)
        return VStack(spacing: 0) {
            Color.clear.frame(width: width, height: height)
                .overlay { FilmPlate(player: player).frame(width: side, height: side) }
                .clipped()
            Text("Apollo 11 lands on the Moon")
                .font(.custom("IowanOldStyle-Bold", fixedSize: card * 0.078))
                .multilineTextAlignment(.center).foregroundStyle(Edition.ink)
                .frame(width: card * 0.9, height: card * 0.26 * draw)
                .opacity(progress(9.40, 9.86))
                .frame(width: width).background(Edition.cream)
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

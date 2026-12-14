import SwiftUI

struct TitleArt: View {
    let height: CGFloat
    var animate = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        Color.clear.frame(height: height)
            .overlay {
                Image("classic").resizable().scaledToFill()
                TimelineView(.animation(minimumInterval: 1/30,
                                        paused: !animate || reduceMotion || scenePhase != .active)) { clock in
                    let seconds = clock.date.timeIntervalSinceReferenceDate
                    Canvas { context, size in
                        let center = CGPoint(x: size.width/2, y: size.height/2)
                        // Glints travel along the engraved dial in the Classic Mix illustration.
                        for i in 0..<3 {
                            let radius = size.height * [0.34, 0.41, 0.52][i]
                            let angle = seconds * [0.12, -0.08, 0.06][i] + Double(i)*2
                            let x = center.x + cos(angle)*radius, y = center.y + sin(angle)*radius
                            let p = CGPoint(x: x, y: y)
                            let glow = Gradient(colors: [Edition.gold.opacity(0.95), Edition.gold.opacity(0)])
                            context.fill(Path(ellipseIn: CGRect(x: x-10, y: y-10, width: 20, height: 20)),
                                         with: .radialGradient(glow, center: p, startRadius: 0, endRadius: 10))
                            context.fill(Path(ellipseIn: CGRect(x: x-2, y: y-2, width: 4, height: 4)), with: .color(.white))
                        }
                    }
                }
            }
            .clipped()
            .mask {
                LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .white, location: 0.20),
                                       .init(color: .white, location: 0.78), .init(color: .clear, location: 1)],
                               startPoint: .top, endPoint: .bottom)
                .mask {
                    LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .white, location: 0.15),
                                           .init(color: .white, location: 0.85), .init(color: .clear, location: 1)],
                                   startPoint: .leading, endPoint: .trailing)
                }
            }
            .accessibilityHidden(true)
    }
}

struct Masthead: View {
    var size: CGFloat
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
            }.foregroundStyle(Edition.gold).frame(maxWidth: size * 5)
        }.accessibilityElement(children: .combine)
    }

    private var ornament: some View {
        Rectangle().fill(LinearGradient(colors: [.clear, Edition.gold], startPoint: .leading, endPoint: .trailing))
            .frame(height: 1).overlay(alignment: .trailing) {
                Rectangle().frame(width: 5, height: 5).rotationEffect(.degrees(45))
            }
    }
}

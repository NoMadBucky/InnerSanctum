import SwiftUI

enum PlacementPhase { case choosing, flying, burning, guiding, revealed }

struct NextActionCue: ViewModifier {
    let active: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase

    func body(content: Content) -> some View {
        content.overlay {
            if active && scenePhase == .active {
                let outline = RoundedRectangle(cornerRadius: 20)
                    .stroke(Edition.gold, lineWidth: 2).padding(-4)
                    .allowsHitTesting(false).accessibilityHidden(true)
                if reduceMotion {
                    outline
                } else {
                    outline.phaseAnimator([false, true]) { ring, bright in
                        ring.opacity(bright ? 0.95 : 0.10)
                            .shadow(color: Edition.gold.opacity(bright ? 0.9 : 0), radius: 6)
                    } animation: { bright in
                        .easeInOut(duration: 0.85).delay(bright ? 0.55 : 0)
                    }
                }
            }
        }
    }
}

struct RailPosition: Equatable {
    let nearest: Int
    let centered: Bool
    init(offset: CGFloat, pitch: CGFloat) {
        nearest = Int((offset / pitch).rounded())
        centered = abs(offset - CGFloat(nearest) * pitch) < 1
    }
}

struct Exhibit: View {
    let event: Event
    let cover: String
    let dated: Bool
    var expanded = false
    var compact = false
    @Environment(\.horizontalSizeClass) private var widthClass
    private var illustrationHeight: CGFloat {
        if expanded { return widthClass == .regular ? 210 : 164 }
        if widthClass == .regular && !compact { return dated ? 114 : 150 }
        return dated ? 76 : 112
    }
    var body: some View {
        VStack(spacing: 0) {
            Color.clear.frame(height: illustrationHeight)
                .overlay { Image(cover).resizable().scaledToFill() }.clipped()
                .accessibilityHidden(true)
            VStack(spacing: 10) {
                if dated {
                    Text(event.date).font(.system(.title3, design: .serif).bold())
                        .foregroundStyle(Color(red: 0.49, green: 0.27, blue: 0.05))
                }
                Text(event.title).font(.system(.title2, design: .serif).bold())
                if expanded && !event.note.isEmpty { Text(event.note).font(.callout) }
            }.padding(18).frame(maxWidth: .infinity)
                .multilineTextAlignment(.center).foregroundStyle(Edition.ink)
        }
        .background(Edition.cream)
        .clipShape(.rect(cornerRadius: 19))
        .overlay { RoundedRectangle(cornerRadius: 19).stroke(Edition.gold.opacity(0.75)) }
        .shadow(color: .black.opacity(0.22), radius: 9, y: 5)
    }
}

// A single illustrated spread across the wide table. The seam stays in the
// middle, over the rail's gold pointer, through the reveal.
struct PanoramaCard<Badge: View>: View {
    let cover: String
    let event: Event
    let starting, dated: Bool
    let read: () -> Void
    @ViewBuilder let badge: () -> Badge

    var body: some View {
        GeometryReader { frame in
            let width = frame.size.width
            HStack(spacing: 0) {
                Color.clear
                    .overlay { Image(cover).resizable().scaledToFill() }.clipped()
                    .overlay(alignment: .bottomLeading) {
                        badge().font(.subheadline.bold()).tracking(1.4).foregroundStyle(Edition.gold)
                            .padding(.horizontal, 18).padding(.vertical, 11)
                            .background(Edition.ink.opacity(0.94), in: Capsule()).padding(22)
                    }
                    .frame(width: width * 0.51)
                ViewThatFits(in: .vertical) {
                    copy(width)
                    ScrollView { copy(width) }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Edition.cream)
                .overlay(alignment: .leading) { Rectangle().fill(Edition.gold).frame(width: 3) }
            }
            .frame(width: width, height: frame.size.height)
            .clipShape(.rect(cornerRadius: 24))
            .overlay { RoundedRectangle(cornerRadius: 24).strokeBorder(Edition.gold.opacity(0.92), lineWidth: 1.5) }
            .shadow(color: .black.opacity(0.35), radius: 14, y: 6)
        }
    }

    private func copy(_ width: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            if dated {
                Text(event.date).font(.system(.title2, design: .serif).bold())
                    .foregroundStyle(Color(red: 0.48, green: 0.26, blue: 0.05))
            }
            Text(event.title).font(.custom("IowanOldStyle-Bold", size: min(width * 0.033, 46)))
                .minimumScaleFactor(0.69).fixedSize(horizontal: false, vertical: true)
            if starting && !event.note.isEmpty {
                Text(event.note).font(.title3).fixedSize(horizontal: false, vertical: true)
            }
            if dated {
                Button(action: read) {
                    Label("Learn More", systemImage: "book").font(.headline)
                        .padding(.horizontal, 16).frame(minHeight: 44)
                        .background(Edition.ink.opacity(0.09), in: Capsule())
                }.buttonStyle(.plain)
            }
        }.frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 32).padding(.vertical, 18).foregroundStyle(Edition.ink)
    }
}

struct Gauge: View {
    let pitch: CGFloat
    var body: some View {
        Canvas { context, size in
            for tick in 0..<20 {
                let x = CGFloat(tick) * pitch / 20
                guard x < size.width else { break }
                let major = tick.isMultiple(of: 5)
                let rect = CGRect(x: x, y: 0, width: major ? 1.5 : 1, height: major ? 12 : 6)
                context.fill(Path(rect), with: .color(Edition.gold.opacity(major ? 0.8 : 0.38)))
            }
        }.accessibilityHidden(true)
    }
}

struct TicketBack: View {
    let cover: String
    var body: some View {
        Image(cover).resizable().scaledToFill()
            .frame(width: 80, height: 118).clipped()
            .clipShape(.rect(cornerRadius: 12))
            .overlay { RoundedRectangle(cornerRadius: 12).stroke(Edition.gold, lineWidth: 2) }
    }
}

struct RestoredTicket: View {
    let event: Event
    let cover: String
    let correct: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var burst = false
    var body: some View {
        VStack(spacing: 4) {
            Image(cover).resizable().scaledToFill().frame(width: 80, height: 42).clipped()
            Text(event.yearLabel).font(.system(.title3, design: .serif).bold())
                .lineLimit(1).minimumScaleFactor(0.5)
            Image(systemName: correct ? "checkmark.seal.fill" : "arrow.down.to.line")
                .font(.title3)
            Spacer(minLength: 0)
        }.foregroundStyle(Edition.ink).frame(width: 80, height: 118)
            .background(correct ? Edition.mint : Edition.gold)
            .clipShape(.rect(cornerRadius: 12))
            .shadow(color: (correct ? Edition.mint : Edition.gold).opacity(0.42), radius: 7)
            .overlay {
                if !reduceMotion && correct {
                    ZStack {
                        ForEach(0..<16) { i in
                            Capsule().fill(Edition.gold).frame(width: 3, height: 12)
                                .offset(y: burst ? -98 : -33)
                                .rotationEffect(.degrees(Double(i) * 22.5))
                        }
                    }.opacity(burst ? 0 : 1).allowsHitTesting(false)
                }
            }.onAppear { withAnimation(.easeOut(duration: 0.62)) { burst = true } }
    }
}

struct BurningTicket: View, Animatable {
    let cover: String
    var progress: CGFloat
    var animatableData: CGFloat {
        get { progress }
        set { progress = newValue }
    }

    var body: some View {
        Canvas { context, size in
            guard let ticket = context.resolveSymbol(id: 1) else { return }
            let edge = size.height + 12 - progress * (size.height + 28)
            var seam = Path()
            for i in 0...40 {
                let x = CGFloat(i) * size.width / 40
                let y = edge + sin(x * 0.35 + progress * 24) * 3 + sin(x * 0.17) * 5
                if i == 0 { seam.move(to: CGPoint(x: x, y: y)) }
                else { seam.addLine(to: CGPoint(x: x, y: y)) }
            }
            var mask = seam
            mask.addLine(to: CGPoint(x: size.width, y: 0))
            mask.addLine(to: .zero)
            mask.closeSubpath()
            context.drawLayer { layer in
                layer.clip(to: mask)
                layer.draw(ticket, at: .zero, anchor: .topLeading)
            }
            context.opacity = min(1, progress * 10, (1 - progress) * 6)
            context.stroke(seam, with: .color(.orange), lineWidth: 6)
            context.stroke(seam, with: .color(.yellow), lineWidth: 2)
            for i in 0..<32 {
                let age = (progress * 2 + CGFloat(i) * 0.618).truncatingRemainder(dividingBy: 1)
                let x = CGFloat(i * 31 % 80) + cos(CGFloat(i)) * age * 13
                let y = edge - age * 40
                let spark = CGRect(x: x, y: y, width: 3 * (1 - age), height: 6 * (1 - age))
                context.fill(Path(ellipseIn: spark), with: .color(i.isMultiple(of: 2) ? .orange : .yellow))
            }
        } symbols: {
            TicketBack(cover: cover).tag(1)
        }.accessibilityHidden(true)
    }
}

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

struct Exhibit: View {
    let event: Event
    let cover: String
    let dated: Bool
    var expanded = false
    var compact = false
    var animateArtwork = false
    @Environment(\.horizontalSizeClass) private var widthClass
    private var smallPhone: Bool { compact && widthClass == .compact }
    private var illustrationHeight: CGFloat {
        if expanded { return widthClass == .regular ? 210 : 164 }
        // Leave room for a three-line clue above the rail on a short phone.
        if smallPhone { return dated ? 50 : 96 }
        if widthClass == .regular && !compact { return dated ? 114 : 150 }
        return dated ? 76 : 112
    }

    var body: some View {
        let fullBand = cover.hasPrefix("badgers")
        let tight = smallPhone || (fullBand && dated && !expanded && widthClass == .compact)
        VStack(spacing: 0) {
            let illustration = PackArt(cover: cover, animate: animateArtwork)
            if fullBand {
                // The sheet music, crest and dancer need the full central band even on a reveal.
                Color.clear.aspectRatio(3.2, contentMode: .fit)
                    .frame(maxWidth: .infinity, minHeight: illustrationHeight)
                    .overlay { illustration }
            } else {
                illustration.frame(height: illustrationHeight)
            }
            VStack(spacing: tight ? 6 : 10) {
                if dated {
                    Text(event.date).font(.system(.title3, design: .serif).bold())
                        .foregroundStyle(Color(red: 0.49, green: 0.27, blue: 0.05))
                }
                Text(event.title).font(.system(smallPhone ? .title3 : .title2, design: .serif).bold())
                    .fixedSize(horizontal: false, vertical: true)
                if expanded && !event.note.isEmpty { Text(event.note).font(.callout) }
            }.padding(.horizontal, 18).padding(.vertical, tight ? 10 : 18)
                .frame(maxWidth: .infinity)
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
    var animateArtwork = false
    let read: () -> Void
    @ViewBuilder let badge: () -> Badge

    var body: some View {
        GeometryReader { frame in
            let width = frame.size.width
            HStack(spacing: 0) {
                PackArt(cover: cover, animate: animateArtwork)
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
            for tick in 0..<Int(ceil(size.width * 20 / pitch)) {
                let x = CGFloat(tick) * pitch / 20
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
        PackArt(cover: cover).frame(width: 80, height: 118)
            .clipShape(.rect(cornerRadius: 12))
            .overlay { RoundedRectangle(cornerRadius: 12).stroke(Edition.gold, lineWidth: 2) }
    }
}

struct EmptyPocket: View {
    var active = true
    var targeted = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        RoundedRectangle(cornerRadius: 12)
            .fill(Edition.gold.opacity(targeted ? 0.32 : active ? 0.095 : 0.025))
            .strokeBorder(Edition.gold.opacity(active ? 1 : 0.32),
                          style: StrokeStyle(lineWidth: targeted ? 3 : 1.5, dash: targeted ? [] : [5, 4]))
            .overlay {
                Image(systemName: targeted ? "arrow.down.to.line" : "questionmark").font(.title2.bold())
                    .foregroundStyle(Edition.gold.opacity(active ? 1 : 0.7))
            }.scaleEffect(active ? 1 : 0.80)
            .animation(reduceMotion ? nil : .easeOut(duration: 0.16), value: active)
    }
}

struct PocketTicket: View {
    let cover: String
    var year: String?

    var body: some View {
        Color.clear
            .overlay { Image(cover).resizable().scaledToFill() }
            .clipShape(.rect(cornerRadius: 12))
            .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(Edition.gold, lineWidth: 2) }
            .overlay {
                if let year {
                    Text(year).font(.system(.title3, design: .serif).bold())
                        .lineLimit(1).minimumScaleFactor(0.5).foregroundStyle(Edition.ink)
                        .padding(.horizontal, 4).frame(maxWidth: .infinity, minHeight: 36)
                        .background(Edition.cream).padding(.horizontal, 2)
                } else {
                    Image(systemName: "questionmark").font(.title3.bold()).foregroundStyle(Edition.gold)
                        .frame(width: 36, height: 36).background(Edition.ink.opacity(0.92), in: Circle())
                }
            }
            .shadow(color: Edition.gold.opacity(0.35), radius: 7)
    }
}

struct LiftedCard<Face: View>: View {
    let drag: DragGesture.Value
    let source, rail: CGRect
    let tablet: Bool
    let target: CGPoint?
    let cover: String
    @ViewBuilder let face: () -> Face
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        // Preserve the grab point at pickup, then bring the ticket under
        // the finger. Moving back up reverses the same transformation.
        let distance = max(64, rail.minY - drag.startLocation.y)
        let t = min(1, max(0, drag.translation.height / distance))
        let progress = reduceMotion ? 1 : t * t * (3 - 2 * t)
        let scale: CGFloat = tablet ? 1.16 : 1
        let width = source.width * (1 - progress) + 80 * scale * progress
        let height = source.height * (1 - progress) + 118 * scale * progress
        let x = drag.location.x + (source.midX - drag.startLocation.x) * (1 - progress)
        let y = drag.location.y + (source.midY - drag.startLocation.y) * (1 - progress)
        let turn = min(1, max(0, (progress - 0.22) * 2.5))
        ZStack {
            if turn < 1 {
                face()
                    .frame(width: source.width, height: source.height)
                    .scaleEffect(width / max(1, source.width))
                    .opacity(1 - turn)
            }
            PocketTicket(cover: cover).frame(width: width, height: height).opacity(turn)
        }
        .shadow(color: .black.opacity(0.35), radius: 12, y: 7)
        .position(x: min(rail.maxX - width / 2, max(rail.minX + width / 2, attracted(x, to: target?.x))),
                  y: attracted(y, to: target?.y))
    }

    // Ease into a nearby pocket without jumping across a dated card at
    // the boundary between targets or pulling away from the user's finger.
    private func attracted(_ value: CGFloat, to center: CGFloat?) -> CGFloat {
        guard let center else { return value }
        let delta = center - value
        return value + delta * max(0, min(1, (90 - abs(delta)) / 48))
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
            PackArt(cover: cover).frame(width: 80, height: 42)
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

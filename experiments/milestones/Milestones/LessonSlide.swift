import SwiftUI

struct LessonSlide: View {
    let time: Double
    let anchor: Event
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private var chapter: Int {
        switch time {
        case ..<10.85: 1
        case ..<19.6: 2
        case ..<26: 3
        case ..<55.4: 4
        default: 5
        }
    }

    var body: some View {
        GeometryReader { bounds in
            let wide = bounds.size.width > bounds.size.height
            let layout = wide ? AnyLayout(HStackLayout(spacing: 48)) : AnyLayout(VStackLayout(spacing: 32))
            layout {
                VStack(spacing: 14) {
                    Text("HOW TO PLAY   /   0\(chapter)").font(.caption.bold()).tracking(3)
                        .foregroundStyle(Edition.gold)
                    Text(heading).font(.custom("IowanOldStyle-Bold", size: wide ? 52 : 34))
                    Text(explanation).font(wide ? .title2 : .headline)
                        .foregroundStyle(Edition.cream.opacity(0.9))
                }.multilineTextAlignment(.center)
                    .frame(maxWidth: wide ? bounds.size.width * 0.35 : 520)
                illustration.frame(maxWidth: 570)
            }
            .padding(.horizontal, wide ? 48 : 22).padding(.top, 44)
            .frame(width: bounds.size.width, height: bounds.size.height)
            .background {
                Edition.ink.ignoresSafeArea()
                Image("classic-1").resizable().scaledToFill().opacity(0.09).ignoresSafeArea()
            }
            .animation(.easeInOut(duration: 0.35), value: chapter)
            .animation(.easeInOut(duration: 0.35), value: time >= 6.25)
            .animation(.easeInOut(duration: 0.35), value: time >= 14.55)
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.3), value: time >= 21.9)
        }
    }

    private var heading: String {
        switch chapter {
        case 1: time < 6.25 ? "Choose a pack" : "Combine packs"
        case 2: "Choose a mode"
        case 3: "Your first card"
        case 4: "Explore the story"
        default: "See Results"
        }
    }

    private var explanation: String {
        switch chapter {
        case 1: time < 6.25 ? "Tap View All Packs to open Collections. Double-tap a pack to play." : "Select two or more packs, then tap Use Packs. Each year appears once."
        case 2: time < 14.55 ? "Standard gives you ten guesses. Each correct placement earns one point." : "Long Play ends after three misses or when the deck runs out."
        case 3: "Pick one of three events. Its date starts your timeline for free. Draw your first guess."
        case 4: "Tap any dated card or Learn More to read the details. A miss shows the correct gap but adds no card."
        default: "Scores are separate for each pack and mode. Finish in the top five to sign with three initials."
        }
    }

    @ViewBuilder private var illustration: some View {
        switch chapter {
        case 1:
            VStack(spacing: 12) {
                Label(time < 6.25 ? "Collections" : "Combine", systemImage: "rectangle.stack")
                    .font(.title2.bold())
                ForEach(CollectionDeck.singles.prefix(3)) { pack in
                    HStack {
                        Image(pack.cover).resizable().scaledToFill()
                            .frame(width: 105, height: 68).clipped()
                        Text(pack.name).font(.system(.headline, design: .serif))
                        Spacer()
                        Image(systemName: pack == .classic || (time >= 7.5 && pack.id == "world")
                              ? "checkmark.circle.fill" : "circle").foregroundStyle(Edition.gold).padding(.trailing, 14)
                    }.background(Edition.panel, in: .rect(cornerRadius: 12)).clipShape(.rect(cornerRadius: 12))
                }
                if time >= 7.5 { sampleAction("Use 2 packs") }
            }
        case 2:
            HStack(alignment: .top, spacing: 10) {
                ModeCard(option: .standard, active: time < 14.55)
                ModeCard(option: .longPlay, active: time >= 14.55)
            }
        case 3:
            VStack(spacing: 12) {
                if time < 21.9 {
                    OpeningCard(title: "King John seals Magna Carta", cover: "classic-1", artHeight: 32)
                        .clipShape(.rect(cornerRadius: 12))
                    OpeningCard(title: anchor.title, cover: "classic-2", artHeight: 32)
                        .clipShape(.rect(cornerRadius: 12))
                        .overlay {
                            if time >= 21.1 {
                                RoundedRectangle(cornerRadius: 12).stroke(Edition.gold, lineWidth: 3)
                                DemoTouch()
                            }
                        }
                    OpeningCard(title: "Hubble launches aboard Discovery", cover: "classic-3", artHeight: 32)
                        .clipShape(.rect(cornerRadius: 12))
                } else {
                    Exhibit(event: anchor, cover: "classic-2", dated: true)
                    PocketTicket(cover: "classic-2", year: anchor.yearLabel)
                        .frame(width: 80, height: 118)
                        .offset(y: reduceMotion ? 0 : min(0, (time - 22.5) * 160))
                    sampleAction("Draw First Card")
                }
            }
        case 4:
            VStack(spacing: 18) {
                Exhibit(event: anchor, cover: "classic-2", dated: true, expanded: true)
                Label("Learn More", systemImage: "book").foregroundStyle(Edition.gold).font(.headline)
            }
        default:
            VStack(spacing: 18) {
                Image(systemName: "trophy.fill").font(.system(size: 70)).foregroundStyle(Edition.gold)
                Text("You made the board!").font(.system(.title2, design: .serif).bold())
                Text(time < 58.4 ? "–  –  –" : "A  C  E").font(.system(.largeTitle, design: .monospaced).bold())
                sampleAction("Save Initials")
            }
        }
    }

    private func sampleAction(_ title: String) -> some View {
        Text(title).font(.headline).foregroundStyle(Edition.ink)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Edition.gold, in: .rect(cornerRadius: 16))
    }
}

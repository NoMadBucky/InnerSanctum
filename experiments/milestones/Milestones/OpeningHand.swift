import SwiftUI

struct OpeningHand: View {
    let titles: [String]
    let artwork: CardArtwork
    let wide: Bool
    let animateArtwork: Bool
    let choose: (Int) -> Void
    var watching: String?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var step = Step.stacked

    private enum Step { case stacked, split, crossed, dealt }
    private var skipShuffle: Bool { reduceMotion || voiceOver }
    private var across: Bool { wide && !typeSize.isAccessibilitySize }

    var body: some View {
        GeometryReader { bounds in
            let height = bounds.size.height
            let spacing: CGFloat = across ? 24 : height < 640 ? 12 : 18
            let cards = across ? AnyLayout(HStackLayout(spacing: spacing)) : AnyLayout(VStackLayout(spacing: spacing))
            ScrollView {
                VStack(spacing: across ? 42 : spacing + 6) {
                    VStack(spacing: 8) {
                        Text(watching.map { "\($0) is choosing" } ?? "Pick your free card")
                            .font(.system(across ? .largeTitle : .title, design: .serif).bold())
                            .foregroundStyle(Edition.cream).accessibilityAddTraits(.isHeader)
                        Label(watching == nil ? "Tap an event to reveal its date." : "One free card starts the timeline.",
                              systemImage: watching == nil ? "hand.tap" : "eye")
                            .font(.headline).foregroundStyle(Edition.gold)
                    }.multilineTextAlignment(.center)
                    cards {
                        ForEach(titles.indices, id: \.self) { index in
                            choice(index, height: height, spacing: spacing)
                        }
                    }
                }
                .frame(maxWidth: across ? 1120 : 580)
                .padding(.horizontal, across ? 36 : 20).padding(.vertical, 16)
                .frame(maxWidth: .infinity, minHeight: height)
            }.scrollBounceBehavior(.basedOnSize)
        }
        .task(id: skipShuffle) {
            guard !skipShuffle, step != .dealt else { step = .dealt; return }
            do {
                withAnimation(.easeOut(duration: 0.17)) { step = .split }
                try await Task.sleep(for: .milliseconds(180))
                withAnimation(.easeInOut(duration: 0.22)) { step = .crossed }
                try await Task.sleep(for: .milliseconds(230))
                withAnimation(.snappy(duration: 0.4)) { step = .dealt }
            } catch { return }
        }
    }

    private func choice(_ index: Int, height: CGFloat, spacing: CGFloat) -> some View {
        let cover = artwork.openingCover(at: index)
        let dealt = skipShuffle || step == .dealt
        let side = CGFloat(index) - CGFloat(titles.count - 1) / 2
        let spread: CGFloat = step == .split ? 1 : step == .crossed ? -0.7 : 0
        let horizontal = across
        let artHeight = horizontal ? min(234, height * 0.30) : min(156, max(42, height * 0.115))
        return Button { choose(index) } label: {
            OpeningCard(title: titles[index], cover: cover, artHeight: artHeight, wide: horizontal,
                        animateArtwork: dealt && animateArtwork)
                .overlay {
                    if !dealt {
                        PackArt(cover: cover)
                            .overlay {
                                Image(systemName: "hourglass").font(.largeTitle)
                                    .foregroundStyle(Edition.gold).padding(16)
                                    .background(Edition.ink.opacity(0.92), in: Circle())
                            }
                    }
                }
                .clipShape(.rect(cornerRadius: 18))
                .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(Edition.gold, lineWidth: 1.5) }
                .shadow(color: .black.opacity(0.32), radius: 9, y: 6)
        }
        .buttonStyle(.plain)
        .disabled(watching != nil)
        .accessibilityLabel(titles[index])
        .accessibilityHint(watching == nil ? "Reveal the date and start your timeline" : "")
        .accessibilityIdentifier("openingCard.\(index)")
        .allowsHitTesting(dealt)
        .accessibilityHidden(!dealt)
        // Gather at the middle card, cut the deck twice, then deal into the
        // same positions used by the buttons, including after rotation.
        .visualEffect { content, geometry in
            let x = horizontal ? -(geometry.size.width + spacing) : spread * 65
            let y = horizontal ? spread * 80 : -(geometry.size.height + spacing)
            return content
                .rotationEffect(.degrees(dealt ? 0 : side * (5 + spread * 8)))
                .offset(x: dealt ? 0 : x * side, y: dealt ? 0 : y * side)
        }
    }
}

struct OpeningCard: View {
    let title, cover: String
    let artHeight: CGFloat
    var wide = false
    var animateArtwork = false

    var body: some View {
        VStack(spacing: 0) {
            PackArt(cover: cover, animate: animateArtwork).frame(height: artHeight)
            Rectangle().fill(Edition.gold).frame(height: 1.5)
            Text(title)
                .font(.system(wide ? .title2 : .headline, design: .serif).bold())
                .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                .foregroundStyle(Edition.ink)
                .padding(.horizontal, 16).padding(.vertical, 12)
                .frame(maxWidth: .infinity, minHeight: wide ? 170 : 72)
        }.background(Edition.cream)
    }
}

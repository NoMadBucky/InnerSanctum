import SwiftUI

struct WelcomeView: View {
    @Binding var mode: GameMode
    @Binding var collection: CollectionDeck
    let start, scores: () -> Void
    var showingScores = false
    @State private var credits = false
    @State private var replaying = false
    @State private var teaching = false
    @State private var rules = false
    @State private var library = false

    var body: some View {
        GeometryReader { frame in
            let wide = frame.size.width >= 830 && frame.size.width > frame.size.height
            ScrollView {
                if wide {
                    landscape(frame.size)
                } else {
                    let artHeight = min(320, max(134, frame.size.height - 600))
                    VStack(spacing: 0) {
                        TitleArt(height: artHeight, animate: animateTitle)
                        Masthead(size: min(96, frame.size.width * 0.167))
                            .padding(.horizontal, 24).padding(.top, -artHeight * 0.1)
                        if frame.size.height > 920 {
                            Text("Find your place in history.").font(.system(.title2, design: .serif).italic())
                                .padding(.top, 24)
                        }
                        controls.frame(maxWidth: 480).padding(.horizontal, 24).padding(.top, 24)
                    }.padding(.vertical, 16).frame(minHeight: frame.size.height)
                        .frame(maxWidth: .infinity)
                }
            }.scrollBounceBehavior(.basedOnSize)
        }
        .foregroundStyle(Edition.cream)
        .background {
            RadialGradient(colors: [Edition.panel, Edition.ink, Color(red: 0.01, green: 0.044, blue: 0.083)],
                           center: .topLeading, startRadius: 0, endRadius: 1000).ignoresSafeArea()
            Image("classic-1").resizable().scaledToFill().opacity(0.055).ignoresSafeArea()
        }
        .fullScreenCover(isPresented: $library) { CollectionLibrary(selected: $collection) }
        .fullScreenCover(isPresented: $teaching) { HowToPlay { teaching = false } }
        .sheet(isPresented: $rules) { RulesView() }
        .fullScreenCover(isPresented: $replaying) {
            StartupNewsreel(explicitReplay: true) { replaying = false }
        }
        .overlay(alignment: .topTrailing) {
            Button { credits = true } label: {
                Image(systemName: "info.circle").frame(width: 44, height: 44)
            }.foregroundStyle(Edition.gold).accessibilityLabel("Credits").padding(.horizontal, 8)
        }
        .sheet(isPresented: $credits) {
            NavigationStack {
                List {
                    Text("Milestones\nA Blonien Productions game")
                    Text("Lunar module Eagle in orbit · Apollo 11 / NASA")
                    Text("Narration · Lewis / Kokoro")
                    Link("Orchestral samples · Versilian Studios Community Edition (CC0)",
                         destination: URL(string: "https://github.com/sgossner/VSCO-2-CE")!)
                }.navigationTitle("Credits")
                    .toolbar { Button("Done") { credits = false } }
            }
        }
        .environment(\.colorScheme, .dark)
    }

    private var animateTitle: Bool {
        !showingScores && !credits && !replaying && !teaching && !rules && !library
    }

    private func landscape(_ size: CGSize) -> some View {
        let inset = size.width * 0.045
        let height = max(200, size.height * 0.435)
        return VStack(spacing: 0) {
            ZStack(alignment: .leading) {
                TitleArt(height: height * 1.18, animate: animateTitle)
                    .frame(width: size.width * 0.78)
                    .offset(x: size.width * 0.32)
                VStack(spacing: 14) {
                    Masthead(size: size.width * 0.093)
                    Text("Find your place in history.")
                        .font(.custom("IowanOldStyle-Italic", size: size.width * 0.023))
                }.frame(width: size.width * 0.455).padding(.leading, inset)
            }.frame(width: size.width, height: height, alignment: .leading).clipped()
            HStack(alignment: .top, spacing: inset) {
                VStack(spacing: 14) {
                    HStack {
                        Text("Your collection").font(.system(.title2, design: .serif).bold())
                        Spacer()
                        Button("Browse all", systemImage: "square.grid.2x2") { library = true }
                            .foregroundStyle(Edition.gold)
                    }
                    pack
                }
                VStack(alignment: .leading, spacing: 16) {
                    Text("Choose your mode").font(.system(.title2, design: .serif).bold())
                    HStack(spacing: 16) {
                        ForEach(GameMode.allCases, id: \.self) { option in
                            Button { mode = option } label: {
                                ModeCard(option: option, active: mode == option)
                            }
                            .buttonStyle(.plain).accessibilityLabel(option.rawValue)
                            .accessibilityAddTraits(mode == option ? .isSelected : [])
                        }
                    }
                    newGame
                }
            }.fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, inset).padding(.vertical, 18)
            Spacer(minLength: 12)
            shortcuts.padding(.vertical, 14)
                .background(Edition.ink.opacity(0.7))
                .overlay(alignment: .top) { Rectangle().fill(Edition.gold.opacity(0.35)).frame(height: 1) }
        }.frame(minHeight: size.height)
    }

    private var pack: some View {
        Button { library = true } label: {
                VStack(spacing: 0) {
                    Color.clear.aspectRatio(3.2, contentMode: .fit).frame(maxWidth: .infinity)
                        .overlay { Image(collection == .classic ? "classic-2" : collection.cover).resizable().scaledToFill() }
                        .clipped()
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text("COLLECTIONS").font(.caption2.bold()).tracking(1.8).foregroundStyle(.secondary)
                            Text(collection.name).font(.system(.title2, design: .serif).bold())
                                .lineLimit(2).minimumScaleFactor(0.8)
                            if !collection.components.isEmpty {
                                Text(collection.packNames).font(.caption).lineLimit(2)
                            }
                        }.multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                        Image(systemName: "rectangle.stack").font(.title3)
                        Image(systemName: "chevron.right").font(.caption.bold())
                    }.padding(.horizontal, 18).padding(.vertical, 12)
                }
                .foregroundStyle(Edition.ink).background(Edition.cream)
                .clipShape(.rect(cornerRadius: 18))
                .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(Edition.gold.opacity(0.68)) }
                .background { RoundedRectangle(cornerRadius: 18).fill(Edition.gold.opacity(0.6)).padding(.horizontal, 6).offset(y: 4) }
                .shadow(color: .black.opacity(0.35), radius: 12, y: 7)
            }.buttonStyle(.plain).accessibilityLabel("Collections")
                .accessibilityValue(collection.name + " " + collection.packNames)
                .accessibilityHint("Choose, combine, or import a pack")
                .overlay(alignment: .topTrailing) {
                    if collection == .government { GovernmentMaterialsButton() }
                }
    }

    private var controls: some View {
        VStack(spacing: 20) {
            pack
            VStack(spacing: 10) {
                HStack(spacing: 4) {
                    ForEach(GameMode.allCases, id: \.self) { option in
                        let active = option == mode
                        Button { mode = option } label: {
                            Label(option.rawValue, systemImage: option == .standard ? "10.circle" : "infinity")
                                .font(.subheadline.bold()).frame(maxWidth: .infinity, minHeight: 44)
                                .foregroundStyle(active ? Edition.ink : Edition.cream)
                                .background(active ? Edition.cream : .clear, in: .rect(cornerRadius: 11))
                                .contentShape(Rectangle())
                        }.buttonStyle(.plain).accessibilityAddTraits(active ? .isSelected : [])
                    }
                }.padding(4).background(.black.opacity(0.28), in: .rect(cornerRadius: 14))
                    .overlay { RoundedRectangle(cornerRadius: 14).stroke(Edition.cream.opacity(0.24)) }
                Text(mode == .standard ? "Ten guesses to build your timeline." : "Play until three misses or the last card.")
                    .font(.subheadline).multilineTextAlignment(.center)
            }
            newGame
            shortcuts
        }
    }

    private var newGame: some View {
        Button(action: start) {
            Label("New Game", systemImage: "play.fill").padding(.vertical, 8)
        }.buttonStyle(Edition.Action())
    }

    private var shortcuts: some View {
        HStack(spacing: 0) {
            shortcut("How to Play", "play.rectangle") { teaching = true }
            shortcut("Rules", "book") { rules = true }
            shortcut("High Scores", "trophy", action: scores)
            shortcut("Replay Intro", "film") { replaying = true }
        }
    }

    private func shortcut(_ name: String, _ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 7) {
                Image(systemName: icon).font(.title3).foregroundStyle(Edition.gold)
                Text(name).font(.footnote.weight(.medium)).lineLimit(1).minimumScaleFactor(0.74)
            }.frame(maxWidth: .infinity, minHeight: 48).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityLabel(name)
    }
}

struct ModeCard: View {
    let option: GameMode
    let active: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Image(systemName: option == .standard ? "10.circle" : "infinity")
                    .font(.title).frame(height: 36)
                Spacer()
                Image(systemName: active ? "checkmark.circle.fill" : "circle")
            }
            Text(option.rawValue).font(.system(.title2, design: .serif).bold())
            Text(option == .standard ? "Ten guesses to build your timeline." : "Until three misses or the last card.")
                .font(.subheadline).lineLimit(3, reservesSpace: true)
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(active ? Edition.ink : Edition.cream)
        .background(active ? Edition.cream : Edition.panel, in: .rect(cornerRadius: 18))
        .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(Edition.gold.opacity(active ? 1 : 0.4)) }
    }
}

private struct ModePicker: View {
    @Binding var mode: GameMode
    var body: some View {
        Picker("Game mode", selection: $mode) {
            ForEach(GameMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
        }.pickerStyle(.segmented)
    }
}

struct ScoreBoard: View {
    @State var mode: GameMode
    let collection: CollectionDeck
    @AppStorage private var standardScores: Data
    @AppStorage private var longScores: Data
    init(mode: GameMode, collection: CollectionDeck) {
        self.collection = collection
        _mode = State(initialValue: mode)
        _standardScores = AppStorage(wrappedValue: Data(), collection.scoresKey(.standard))
        _longScores = AppStorage(wrappedValue: Data(), collection.scoresKey(.longPlay))
    }
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            let entries = ScoreHistory.entries(mode == .standard ? standardScores : longScores)
            List {
                Text(collection.name).font(.system(.title2, design: .serif).bold())
                if !collection.components.isEmpty { Text(collection.packNames).font(.subheadline) }
                ModePicker(mode: $mode)
                if entries.isEmpty {
                    ContentUnavailableView("No scores yet", systemImage: "rosette",
                                           description: Text("Finish a round to record your first score."))
                } else {
                    Section("Your top \(ScoreHistory.limit) rounds on this device") {
                        ForEach(Array(entries.enumerated()), id: \.element.id) { index, entry in
                            HStack {
                                Text("#\(index + 1)").foregroundStyle(.secondary)
                                Text(entry.initials ?? "–––").font(.system(.headline, design: .monospaced))
                                Text(entry.date, style: .date)
                                Spacer()
                                Text(mode == .standard ? "\(entry.score)/\(Round.guesses)" : "\(entry.score) correct").bold()
                            }
                        }
                    }
                }
            }.navigationTitle("High Scores")
                .toolbar { Button("Done") { dismiss() } }
        }
    }
}

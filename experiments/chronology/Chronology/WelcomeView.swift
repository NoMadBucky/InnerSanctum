import SwiftUI

struct WelcomeView: View {
    @Binding var mode: GameMode
    @Binding var collection: CollectionDeck
    let start, scores: () -> Void
    var showingScores = false
    @State private var credits = false
    @State private var replaying = false
    @State private var rules = false
    @State private var library = false

    var body: some View {
        GeometryReader { frame in
            let wide = frame.size.width >= 830 && frame.size.width > frame.size.height
            let layout = wide ? AnyLayout(HStackLayout(spacing: 24)) : AnyLayout(VStackLayout(spacing: 30))
            let artHeight = wide ? min(370, frame.size.height * 0.50) : min(320, max(138, frame.size.height - 595))
            ScrollView {
                layout {
                    VStack(spacing: 0) {
                        TitleArt(height: artHeight, animate: !showingScores && !credits && !replaying && !rules && !library)
                        Masthead(size: wide ? 105 : min(96, frame.size.width * 0.167))
                            .padding(.horizontal, 24).padding(.top, -artHeight * 0.1)
                        if wide || frame.size.height > 920 {
                            Text("Find your place in history.").font(.system(.title2, design: .serif).italic())
                                .padding(.top, 24)
                        }
                    }.frame(maxWidth: 680)
                    controls
                        .frame(maxWidth: wide ? 445 : 480)
                        .padding(.horizontal, wide ? 38 : 24)
                }
                .padding(.vertical, wide ? 40 : 16)
                .frame(maxWidth: 1250, minHeight: frame.size.height)
                .frame(maxWidth: .infinity)
            }.scrollBounceBehavior(.basedOnSize)
        }
        .foregroundStyle(Edition.cream)
        .background {
            RadialGradient(colors: [Edition.panel, Edition.ink, Color(red: 0.01, green: 0.044, blue: 0.083)],
                           center: .topLeading, startRadius: 0, endRadius: 1000).ignoresSafeArea()
            Image("classic-1").resizable().scaledToFill().opacity(0.055).ignoresSafeArea()
        }
        .sheet(isPresented: $library) { CollectionLibrary(selected: $collection) }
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

    private var controls: some View {
        VStack(spacing: 20) {
            Button { library = true } label: {
                VStack(spacing: 0) {
                    Color.clear.aspectRatio(3.2, contentMode: .fit)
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
            Button(action: start) {
                Label("New Game", systemImage: "play.fill").padding(.vertical, 8)
            }.buttonStyle(Edition.Action())
            HStack(spacing: 0) {
                shortcut("Rules", "book") { rules = true }
                shortcut("High Scores", "trophy", action: scores)
                shortcut("Replay Intro", "film") { replaying = true }
            }
        }
    }

    private func shortcut(_ name: String, _ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 7) {
                Image(systemName: icon).font(.title3).foregroundStyle(Edition.gold)
                Text(name).font(.footnote.weight(.medium))
            }.frame(maxWidth: .infinity, minHeight: 48).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityLabel(name)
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

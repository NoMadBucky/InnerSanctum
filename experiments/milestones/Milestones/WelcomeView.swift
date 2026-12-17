import SwiftUI

struct WelcomeView: View {
    @Binding var mode: GameMode
    @Binding var collection: CollectionDeck
    @Binding var saved: [CollectionDeck]
    @Binding var playIntroEveryLaunch: Bool
    @AppStorage("\(GameStorage.prefix).lastMix") private var lastMixID = ""
    let start, scores: () -> Void
    var showingScores = false
    @State private var credits = false
    @State private var settings = false
    @State private var replaying = false
    @State private var teaching = false
    @State private var rules = false
    @State private var library = false
    @State private var online = false

    var body: some View {
        GeometryReader { frame in
            let wide = frame.size.width >= 830 && frame.size.width > frame.size.height
            ScrollView {
                if wide {
                    landscape(frame.size)
                } else {
                    let compact = frame.size.height < 720
                    let artHeight = min(320, max(112, frame.size.height - 600))
                    VStack(spacing: 0) {
                        TitleArt(height: artHeight, animate: animateArtwork)
                            .frame(maxWidth: artHeight * 3)
                        Masthead(size: min(96, frame.size.width * (compact ? 0.15 : 0.167)))
                            .padding(.horizontal, 24).padding(.top, -artHeight * 0.1)
                        if frame.size.height > 920 {
                            Text("Find your place in history.").font(.system(.title2, design: .serif).italic())
                                .padding(.top, 24)
                        }
                        controls(compact: compact).frame(maxWidth: 480)
                            .padding(.horizontal, 24).padding(.top, compact ? 0 : 8)
                    }.padding(.vertical, compact ? 4 : 12).frame(minHeight: frame.size.height)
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
        .fullScreenCover(isPresented: $library) {
            CollectionLibrary(selected: $collection, saved: $saved, packs: packs, mode: mode, start: start)
        }
        .fullScreenCover(isPresented: $teaching) { HowToPlay { teaching = false } }
        .fullScreenCover(isPresented: $online) { OnlineRoomView(mode: mode, collection: collection) }
        .sheet(isPresented: $rules) { RulesView() }
        .fullScreenCover(isPresented: $replaying) {
            StartupNewsreel(explicitReplay: true) { replaying = false }
        }
        .overlay(alignment: .topLeading) {
            Button { online = true } label: {
                Label("Play Online", systemImage: "person.2.fill")
                    .font(.subheadline.bold()).padding(.horizontal, 12).padding(.vertical, 8)
                    .background(Edition.ink.opacity(0.9), in: Capsule())
                    .overlay { Capsule().stroke(Edition.gold.opacity(0.45)) }
                    .frame(minHeight: 44)
            }.foregroundStyle(Edition.gold).padding(.leading, 12)
        }
        .overlay(alignment: .topTrailing) {
            HStack(spacing: 0) {
                Button { settings = true } label: {
                    Image(systemName: "gearshape").frame(width: 44, height: 44).contentShape(Rectangle())
                }.accessibilityLabel("Settings")
                Button { credits = true } label: {
                    Image(systemName: "info.circle").frame(width: 44, height: 44).contentShape(Rectangle())
                }.accessibilityLabel("Credits")
            }.foregroundStyle(Edition.gold).padding(.horizontal, 8)
        }
        .sheet(isPresented: $settings) {
            NavigationStack {
                Form {
                    Section {
                        Toggle("Play Intro on Every Launch", isOn: $playIntroEveryLaunch)
                    } header: {
                        Text("Startup")
                    } footer: {
                        Text("When off, Milestones opens directly to your last pack after you watch or skip the intro once. "
                             + "VoiceOver and Reduce Motion skip automatic playback.")
                    }
                }.navigationTitle("Settings")
                    .toolbar { Button("Done") { settings = false } }
            }
        }
        .sheet(isPresented: $credits) {
            NavigationStack {
                List {
                    Text("Milestones\nA Blonien Productions game")
                    Text("Arrival of a Train at La Ciotat · Lumière brothers")
                    Text("San Francisco earthquake aftermath · Prelinger Archives")
                    Text("Lunar module Eagle in orbit · Apollo 11 / NASA")
                    Text("Narration · Lewis / Kokoro")
                    Link("Bell Meditation · fauxpress (CC0)",
                         destination: URL(string: "https://freesound.org/people/fauxpress/sounds/42095/")!)
                    Link("Orchestral samples · Versilian Studios Community Edition (CC0)",
                         destination: URL(string: "https://github.com/sgossner/VSCO-2-CE")!)
                    Section("Badgers Sports History") {
                        Link("Dancing badger · Adapted from Badgers by Jonti Picking (Mr Weebl)",
                             destination: URL(string: "https://weebls-stuff.com/toons/badgers/")!)
                        Link("Wisconsin Field House · History of the terra-cotta W",
                             destination: URL(string: "https://onwisconsin.uwalumni.com/creating-the-badger-brand/")!)
                        Text("On, Wisconsin! · March song cover, words by Carl Beck and music by W. T. Purdy")
                        Link("Wisconsin vs. Pittsburgh · Program cover by Norman Todhunter",
                             destination: URL(string: "https://commons.wikimedia.org/wiki/File:Football_program_for_the_October_15,_1938_Wisconsin_versus_Pittsburgh_game.jpg")!)
                    }
                }.navigationTitle("Credits")
                    .toolbar { Button("Done") { credits = false } }
            }
        }
        .environment(\.colorScheme, .dark)
    }

    private var animateArtwork: Bool {
        !showingScores && !credits && !settings && !replaying && !teaching && !rules && !library && !online
    }

    private func landscape(_ size: CGSize) -> some View {
        let inset = size.width * 0.045
        let height = max(200, size.height * 0.435)
        return VStack(spacing: 0) {
            ZStack(alignment: .leading) {
                TitleArt(height: height, animate: animateArtwork)
                    .frame(width: size.width * 0.78)
                    .offset(x: size.width * 0.32)
                VStack(spacing: 14) {
                    Masthead(size: size.width * 0.093)
                    Text("Find your place in history.")
                        .font(.custom("IowanOldStyle-Italic", size: size.width * 0.023))
                }.frame(width: size.width * 0.455).padding(.leading, inset)
            }.frame(width: size.width, height: height, alignment: .leading).clipped()
            HStack(alignment: .top, spacing: inset) {
                pack
                VStack(alignment: .leading, spacing: 4) {
                    Text("Choose your mode").font(.system(.title2, design: .serif).bold())
                        .frame(minHeight: 44)
                    HStack(spacing: 16) {
                        ForEach(GameMode.allCases, id: \.self) { option in
                            Button { mode = option } label: {
                                ModeCard(option: option, active: mode == option)
                            }
                            .buttonStyle(.plain).accessibilityLabel(option.rawValue)
                            .accessibilityAddTraits(mode == option ? .isSelected : [])
                        }
                    }
                    newGame.padding(.top, 12)
                }
            }.fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, inset).padding(.vertical, 18)
            Spacer(minLength: 12)
            shortcuts.padding(.vertical, 14)
                .background(Edition.ink.opacity(0.7))
                .overlay(alignment: .top) { Rectangle().fill(Edition.gold.opacity(0.35)).frame(height: 1) }
        }.frame(minHeight: size.height)
    }

    private var packs: [CollectionDeck] {
        // Keep the last mix in both pickers, resolving its sources again after edits.
        let mix = collection.isMix ? collection : CollectionDeck.resolve(lastMixID, saved: saved)
        return (mix.isMix ? [mix] : []) + saved + CollectionDeck.library
    }

    private var pack: some View {
        VStack(spacing: 4) {
            HStack {
                Text("Choose a pack").font(.system(.title2, design: .serif).bold())
                    .lineLimit(1).minimumScaleFactor(0.75)
                Spacer(minLength: 8)
                Button { library = true } label: {
                    Label("View All Packs", systemImage: "square.grid.2x2")
                        .font(.subheadline.bold()).frame(minHeight: 44).contentShape(Rectangle())
                }.buttonStyle(.plain).foregroundStyle(Edition.gold).layoutPriority(1)
            }
            CollectionPager(selected: $collection, packs: packs, animate: animateArtwork, start: start)
                .onChange(of: collection.id, initial: true) {
                    if collection.isMix { lastMixID = collection.id }
                }
        }
    }

    private func controls(compact: Bool) -> some View {
        VStack(spacing: compact ? 8 : 16) {
            pack
            VStack(spacing: compact ? 6 : 10) {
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

private struct CollectionPager: View {
    @Binding var selected: CollectionDeck
    let packs: [CollectionDeck]
    let animate: Bool
    let start: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ScaledMetric(relativeTo: .title2) private var captionHeight: CGFloat = 86

    var body: some View {
        let index = packs.firstIndex(of: selected) ?? 0
        Color.clear.aspectRatio(3.2, contentMode: .fit)
            .padding(.bottom, captionHeight)
            .overlay {
                TabView(selection: $selected) {
                    ForEach(Array(packs.enumerated()), id: \.element.id) { offset, pack in
                        page(pack, number: offset + 1).tag(pack)
                    }
                }.tabViewStyle(.page(indexDisplayMode: .never))
            }
            .background(Edition.cream)
            .overlay(alignment: .bottom) {
                HStack {
                    arrow(from: index, step: -1)
                    Spacer()
                    arrow(from: index, step: 1)
                }.padding(.horizontal, 6).frame(height: captionHeight)
            }
            .clipShape(.rect(cornerRadius: 18))
            .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(Edition.gold.opacity(0.68)) }
            .foregroundStyle(Edition.ink)
            .background { RoundedRectangle(cornerRadius: 18).fill(Edition.gold.opacity(0.6)).padding(.horizontal, 6).offset(y: 4) }
            .shadow(color: .black.opacity(0.35), radius: 12, y: 7)
    }

    private func page(_ pack: CollectionDeck, number: Int) -> some View {
        func play() {
            selected = pack
            start()
        }
        return VStack(spacing: 0) {
            PackArt(cover: pack == .classic ? "classic-2" : pack.cover,
                    animate: animate && selected == pack, motionTheme: pack.cover)
            VStack(spacing: 3) {
                Text("\(number) of \(packs.count)  ·  Double-tap to play")
                    .font(.caption.weight(.semibold)).foregroundStyle(Edition.panel)
                    .lineLimit(1).minimumScaleFactor(0.7)
                Text(pack.name).font(.system(.title2, design: .serif).bold())
                    .lineLimit(2).minimumScaleFactor(0.8)
                if !pack.components.isEmpty {
                    Text(pack.packNames).font(.caption).lineLimit(2)
                }
            }.multilineTextAlignment(.center)
                .padding(.horizontal, 52).frame(maxWidth: .infinity).frame(height: captionHeight)
        }
        .contentShape(Rectangle())
        .onTapGesture(count: 2, perform: play)
        .accessibilityRepresentation {
            Button("Play selected pack", action: play)
                .accessibilityValue(pack.components.isEmpty ? pack.name : "\(pack.name) \(pack.packNames)")
        }
        .overlay(alignment: .topTrailing) {
            if pack == .government { GovernmentMaterialsButton() }
        }
    }

    private func arrow(from index: Int, step: Int) -> some View {
        let forward = step > 0
        let enabled = packs.indices.contains(index + step)
        return Button {
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) { selected = packs[index + step] }
        } label: {
            Image(systemName: forward ? "chevron.right" : "chevron.left")
                .font(.headline.bold()).frame(width: 34, height: 34)
                .background(Edition.ink.opacity(0.09), in: Circle())
                .frame(width: 44, height: 44).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityLabel(forward ? "Next collection" : "Previous collection")
            .disabled(!enabled).opacity(enabled ? 1 : 0.28)
            .background {
                // Fade moving titles underneath the stationary arrows.
                LinearGradient(stops: [.init(color: Edition.cream, location: 0.8),
                                       .init(color: Edition.cream.opacity(0), location: 1)],
                               startPoint: forward ? .trailing : .leading, endPoint: forward ? .leading : .trailing)
                    .frame(width: 56, height: captionHeight).allowsHitTesting(false)
            }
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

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
            ScrollView {
                VStack(spacing: 16) {
                    Spacer(minLength: 34)
                    VStack(spacing: 8) {
                        Label("A SNAP HISTORY GAME", systemImage: "hourglass")
                            .font(.caption.bold()).tracking(2).foregroundStyle(Edition.gold)
                        Text("Milestones").font(.system(size: 54, weight: .bold, design: .serif))
                            .tracking(-2).minimumScaleFactor(0.7).lineLimit(1)
                        Text("Find your place in history.").font(.system(.title3, design: .serif).italic())
                    }.shadow(radius: 5).accessibilityElement(children: .combine)
                    Spacer(minLength: 18)
                    Button { library = true } label: {
                        HStack(spacing: 14) {
                            Image(collection.cover).resizable().scaledToFill()
                                .frame(width: 86, height: 76).clipped().accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 4) {
                                Text("COLLECTIONS").font(.caption2.bold()).tracking(1.6).foregroundStyle(Edition.gold)
                                Text(collection.name).font(.system(.headline, design: .serif))
                                    .lineLimit(2).multilineTextAlignment(.leading)
                                if !collection.components.isEmpty {
                                    Text(collection.packNames).font(.caption2).foregroundStyle(Edition.cream)
                                        .multilineTextAlignment(.leading).lineLimit(2)
                                }
                            }
                            Spacer()
                            Image(systemName: "chevron.right").padding(.trailing, 16)
                        }.background(Edition.panel, in: .rect(cornerRadius: 16))
                            .clipShape(.rect(cornerRadius: 16))
                            .overlay { RoundedRectangle(cornerRadius: 16).stroke(Edition.gold.opacity(0.5)) }
                    }.buttonStyle(.plain).accessibilityLabel("Collections")
                        .accessibilityValue(collection.name + " " + collection.packNames)
                    ModePicker(mode: $mode)
                    Text(mode == .standard ? "Ten guesses to build your timeline." :
                            "Keep playing until three misses or the last card.")
                        .font(.subheadline).multilineTextAlignment(.center)
                    Button("New Game", action: start).buttonStyle(Edition.Action())
                    HStack(spacing: 20) {
                        Button("Rules") { rules = true }
                        Button("High Scores", action: scores)
                        Button("Replay Intro") { replaying = true }
                    }.font(.subheadline.weight(.medium)).tint(Edition.cream)
                        .frame(minHeight: 44)
                }.padding(.horizontal, 22).frame(minHeight: frame.size.height)
            }
        }
        .background {
            IntroBackdrop(visible: !showingScores && !credits && !replaying && !rules && !library)
            LinearGradient(colors: [Edition.ink.opacity(0.35), .clear, Edition.ink, Edition.ink],
                           startPoint: .top, endPoint: .bottom).ignoresSafeArea()
        }
        .sheet(isPresented: $library) { CollectionLibrary(selected: $collection) }
        .sheet(isPresented: $rules) { RulesView() }
        .fullScreenCover(isPresented: $replaying) {
            StartupNewsreel(explicitReplay: true) { replaying = false }
        }
        .overlay(alignment: .topTrailing) {
            Button { credits = true } label: {
                Image(systemName: "info.circle").frame(width: 44, height: 44)
                    .background(.black.opacity(0.5), in: Circle())
            }.foregroundStyle(.white).accessibilityLabel("Montage credits").padding(.horizontal)
        }
        .sheet(isPresented: $credits) {
            NavigationStack {
                List {
                    Text("Diamond Sutra frontispiece · International Dunhuang Project\nThe Great Wave · Katsushika Hokusai\nFirst flight · John T. Daniels\nEarthrise · William Anders / NASA")
                    Link("Mandela voting in 1994 · Paul Weinberg", destination: URL(string: "https://commons.wikimedia.org/wiki/File:Mandela_voting_in_1994.jpg")!)
                    Text("Images cropped, panned and crossfaded for Milestones.")
                    Link("Montage license: CC BY-SA 3.0", destination: URL(string: "https://creativecommons.org/licenses/by-sa/3.0/")!)
                }.navigationTitle("Montage credits")
                    .toolbar { Button("Done") { credits = false } }
            }
        }
        .environment(\.colorScheme, .dark)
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

import SwiftUI
#if os(macOS)
import AppKit
#else
import UIKit
#endif

struct House {
    let dark: Bool
    init(_ scheme: ColorScheme) { dark = scheme == .dark }
    var paper: Color { dark ? Color(red: 0.07, green: 0.10, blue: 0.14) : Color(red: 0.97, green: 0.94, blue: 0.87) }
    var ink: Color { dark ? Color(red: 0.97, green: 0.93, blue: 0.84) : Color(red: 0.13, green: 0.17, blue: 0.20) }
    var brass: Color { dark ? Color(red: 0.91, green: 0.77, blue: 0.48) : Color(red: 0.47, green: 0.32, blue: 0.13) }
}

struct Poster: View {
    @EnvironmentObject var studio: Studio
    let film: Film?
    let width: CGFloat
    var fit = false
    var body: some View {
        let _ = studio.coverGeneration
        ZStack {
            if let key = film?.posterKey, let url = studio.coverURL(key), let image = image(url) {
                image.resizable().aspectRatio(contentMode: fit ? .fit : .fill)
            } else {
                let colors: [Color] = [Color(red: 0.17, green: 0.29, blue: 0.32), Color(red: 0.33, green: 0.17, blue: 0.24),
                                       Color(red: 0.18, green: 0.29, blue: 0.23), Color(red: 0.20, green: 0.22, blue: 0.34)]
                let index = (film?.id.utf8.reduce(0) { ($0 + Int($1)) % colors.count }) ?? 0
                colors[index]
                if studio.isSample && film?.year != nil {
                    Canvas { ctx, size in
                        var rays = Path()
                        let foot = CGPoint(x: size.width * 0.5, y: size.height * 1.18)
                        for i in -4...10 {
                            rays.move(to: foot); rays.addLine(to: CGPoint(x: Double(i) * size.width / 6, y: 0))
                        }
                        ctx.stroke(rays, with: .color(.white.opacity(0.18)), lineWidth: 1)
                        var step = Path()
                        for d in [0.09, 0.14, 0.19] {
                            let offset = size.width * d
                            step.move(to: CGPoint(x: offset, y: size.height * 0.34))
                            step.addLine(to: CGPoint(x: offset, y: offset))
                            step.addLine(to: CGPoint(x: size.width - offset, y: offset))
                            step.addLine(to: CGPoint(x: size.width - offset, y: size.height * 0.34))
                        }
                        ctx.stroke(step, with: .color(.yellow.opacity(0.42)), lineWidth: 1)
                    }
                }
                Rectangle().strokeBorder(.white.opacity(0.3), lineWidth: 1).padding(4)
                VStack(spacing: 6) {
                    Image(systemName: ["sparkles", "moon.stars", "sun.horizon", "diamond"][index])
                        .font(.system(size: width * 0.26, weight: .light))
                    if width >= 88 { Text(film?.title ?? "Unavailable").font(.system(.caption, design: .serif)).multilineTextAlignment(.center) }
                }.foregroundStyle(Color(red: 0.95, green: 0.84, blue: 0.60)).padding(7)
            }
        }
        .frame(width: width, height: width * 1.5).clipped()
        .accessibilityHidden(true)
    }
    private func image(_ url: URL) -> Image? {
        #if os(macOS)
        return NSImage(contentsOf: url).map(Image.init(nsImage:))
        #else
        return UIImage(contentsOfFile: url.path).map(Image.init(uiImage:))
        #endif
    }
}

struct Theater: View {
    @EnvironmentObject private var studio: Studio
    @Environment(\.colorScheme) private var scheme
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var openingFinished = false
    @State private var settings = false
    @State private var searchingTMDb = false
    @State private var query = ""
    @State private var reactionCount = 0
    @State private var sort = FilmSort.released
    @State private var shelf = MovieShelf.library
    @State private var reviewDates: [FilmRef: Date] = [:]
    @State private var reviewReload = 0
    @State private var path: [FilmRef] = []
    @State private var entered = false
    @State private var quiz = false
    var body: some View {
        Group {
            if !openingFinished && !reduceMotion {
                OpeningReel { openingFinished = true }
            } else if entered {
                watched
            } else {
                TheaterLobby(enter: { entered = true }, play: { quiz = true }, settings: { settings = true })
            }
        }
        .onChange(of: reduceMotion, initial: true) { _, reduced in
            if reduced { openingFinished = true }
        }
        .sheet(isPresented: $quiz) { NameThatFilm().id(studio.journal?.base.library) }
        .sheet(isPresented: $settings) { HomePanel() }
        .task(id: phase) {
            guard phase == .active else { return }
            await studio.sync()
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(30)) } catch { return }
                if studio.journal?.pending.isEmpty == false { await studio.sync() }
            }
        }
    }

    private var watched: some View {
        let h = House(scheme)
        let shelfFilms = studio.journal?.base.films.filter(shelf.includes) ?? []
        return NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(spacing: 10) {
                        Text("Film journal").font(.subheadline).foregroundStyle(.secondary)
                        Text(shelf.rawValue).font(.system(.largeTitle, design: .serif).weight(.medium))
                            .multilineTextAlignment(.center).accessibilityAddTraits(.isHeader)
                        Divider()
                        HStack {
                            Text(studio.isSample ? "SAMPLE PROGRAM" : studio.isSnapshot ? "SCREENING COPY" :
                                    studio.journal?.base.origin == "personal" ? "PERSONAL OKF" : "HOME PROGRAM")
                            Spacer()
                            Text(shelf == .reactions ? "\(reactionCount) TAKES" : "\(shelfFilms.count) FILMS")
                        }.font(.caption.monospaced()).foregroundStyle(h.brass)
                    }
                    if let j = studio.journal {
                        if j.needsReview {
                            Button { settings = true } label: { Label("Review ranking conflict", systemImage: "exclamationmark.circle") }
                        }
                        if shelf != .reactions {
                            TextField("Find a film or transcript", text: $query).textFieldStyle(.roundedBorder)
                        }
                        if shelf != .reactions {
                            Button { searchingTMDb = true } label: { Label("Search TMDb", systemImage: "magnifyingglass") }
                                .buttonStyle(.bordered)
                        }
                        HStack {
                            Text("Collection").font(.subheadline.bold())
                            Spacer()
                            Picker("Show movies", selection: $shelf) {
                                ForEach(MovieShelf.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                            }.pickerStyle(.menu).labelsHidden()
                        }
                        if shelf == .reactions {
                            ReactionsShelf(count: $reactionCount).id(j.base.library)
                        } else {
                            HStack {
                                Text("Sort by").font(.subheadline.bold())
                                Spacer()
                                Picker("Sort movies", selection: $sort) {
                                    ForEach(FilmSort.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                                }.pickerStyle(.menu).labelsHidden()
                            }
                            let ranks = Dictionary(j.order.enumerated().map { ($0.element, $0.offset + 1) },
                                                   uniquingKeysWith: min)
                            let matches = shelfFilms.filter { film in
                                query.isEmpty || film.title.localizedCaseInsensitiveContains(query) ||
                                    film.archivedReactions?.contains { $0.transcript?.localizedCaseInsensitiveContains(query) == true } == true
                            }
                            let films = sort.films(matches, ranks: ranks, reviews: reviewDates)
                            if films.isEmpty { Text(query.isEmpty ? "No films in this collection yet." : "No matching films.") }
                            else {
                                FilmCardShelf(films: films, ranks: ranks) { path.append($0) }
                                    .id(shelf)
                            }
                        }
                    } else {
                        Text(studio.notice ?? "Loading the film catalog…")
                    }
                }.frame(maxWidth: 720).padding(22).frame(maxWidth: .infinity)
            }.background(h.paper).foregroundStyle(h.ink)
            .toolbar {
                Button { entered = false } label: { Label("Home", systemImage: "house") }
                Button { settings = true } label: { Label("Settings", systemImage: "gearshape") }
            }
            .navigationDestination(for: FilmRef.self) { ref in FilmDetail(ref: ref) }
        }
        .onReceive(studio.$journal) { _ in if sort == .reviewed { reviewReload += 1 } }
        .onChange(of: path) { _, new in if new.isEmpty && sort == .reviewed { reviewReload += 1 } }
        .onChange(of: sort) { _, _ in reviewReload += 1 }
        .task(id: reviewReload) {
            guard sort == .reviewed, let catalog = studio.journal?.base, let root = studio.reactionShelfRoot else { return }
            let worker = Task.detached(priority: .userInitiated) {
                var dates: [FilmRef: Date] = [:]
                for film in catalog.films {
                    try Task.checkCancellation()
                    let store = ReactionStore(root: root, library: catalog.library, film: film.ref)
                    let local = try store.list().map(\.recordedAt)
                    dates[film.ref] = (local + (film.archivedReactions ?? []).map(\.recordedAt)).max()
                }
                return dates
            }
            do {
                let dates = try await withTaskCancellationHandler { try await worker.value } onCancel: { worker.cancel() }
                try Task.checkCancellation()
                reviewDates = dates
            } catch { if !Task.isCancelled { studio.notice = error.localizedDescription } }
        }
        .sheet(isPresented: $searchingTMDb) {
            if let catalog = studio.journal?.base {
                let creds = catalog.origin == "personal" && studio.credentials?.library == catalog.library ? studio.credentials : nil
                MovieDiscovery(credentials: creds, catalog: catalog, initial: query) { ref in
                    searchingTMDb = false
                    path.append(ref)
                }
            }
        }
        .onChange(of: studio.journal?.base.library) { _, _ in path.removeAll(); reviewDates = [:] }
    }
}

private struct TheaterLobby: View {
    @Environment(\.colorScheme) private var scheme
    let enter: () -> Void
    let play: () -> Void
    let settings: () -> Void

    var body: some View {
        let h = House(scheme)
        GeometryReader { bounds in
            ScrollView {
                VStack(spacing: 18) {
                    Image("LobbyMarquee").resizable().scaledToFit()
                        .frame(width: min(192, bounds.size.width * 0.44, bounds.size.height * 0.32))
                        .clipShape(RoundedRectangle(cornerRadius: 22))
                        .accessibilityHidden(true)
                    BijouWordmark.text
                        .accessibilityAddTraits(.isHeader)
                    BillingLine(title: "MOVIE JOURNAL").foregroundStyle(MarqueeFinish.gold)
                    VStack(spacing: 10) {
                        destination("Film Journal", "Browse your library and record reactions.", "books.vertical", enter)
                            .accessibilityIdentifier("enter-theater")
                        destination("Name That Film", "Blockbusters, recent hits or your watched films.", "questionmark.diamond", play)
                    }
                    Button(action: settings) { Label("Settings", systemImage: "gearshape") }
                        .buttonStyle(.plain).foregroundStyle(MarqueeFinish.gold).frame(minHeight: 44)
                    definition
                }
                .multilineTextAlignment(.center).padding(.vertical, 18)
                .modifier(MarqueePanel()).frame(maxWidth: 520).padding(18)
                .frame(maxWidth: .infinity, minHeight: bounds.size.height)
            }
        }.background(h.paper).foregroundStyle(h.ink)
    }

    private func destination(_ title: String, _ subtitle: String, _ symbol: String,
                             _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 14) {
                Image(systemName: symbol).font(.title2).frame(width: 32)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(.system(.title3, design: .serif).weight(.semibold))
                    Text(subtitle).font(.caption)
                }
                Spacer()
                Image(systemName: "chevron.right").font(.caption)
            }.multilineTextAlignment(.leading).padding(14)
                .background(MarqueeFinish.ivory, in: RoundedRectangle(cornerRadius: 9))
                .foregroundStyle(MarqueeFinish.enamel)
        }.buttonStyle(.plain)
    }

    private var definition: some View {
        VStack(alignment: .leading, spacing: 6) {
            Rectangle().fill(MarqueeFinish.gold.opacity(0.5)).frame(height: 1)
                .padding(.bottom, 6).accessibilityHidden(true)
            Text("bijou").font(.system(.title2, design: .serif).italic())
                .accessibilityAddTraits(.isHeader)
            Text("adjective · before noun · mainly UK").font(.subheadline)
            Text("US /ˈbiː.ʒuː/   UK /ˈbiː.ʒuː/").font(.caption).foregroundStyle(MarqueeFinish.gold)
            Text("(especially of a building) small but attractive:")
                .font(.system(.body, design: .serif)).padding(.vertical, 3)
            Text("The street is lined with bijou cafés and bars.")
            Text("The agent described the flat as a bijou residence.")
        }
        .font(.system(.subheadline, design: .serif).italic())
        .multilineTextAlignment(.leading)
        .frame(maxWidth: 380, alignment: .leading)
    }
}

struct FilmDetail: View {
    let ref: FilmRef
    @EnvironmentObject private var studio: Studio
    @Environment(\.colorScheme) private var scheme
    @State private var placing = false
    @State private var posterOpen = false
    @State private var dating: Film?
    @State private var recordAfterDismiss = false
    @State private var recordRequest: UUID?
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var plexUnavailable = false
    @Environment(\.openURL) private var openURL
    var body: some View {
        let h = House(scheme)
        ScrollViewReader { reader in
            ScrollView {
                if let j = studio.journal, let f = j.base.films.first(where: { $0.ref == ref }) {
                    VStack(alignment: .leading, spacing: 16) {
                        let billing = typeSize.isAccessibilitySize
                            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14))
                            : AnyLayout(HStackLayout(alignment: .top, spacing: 14))
                        billing {
                            Button { posterOpen = true } label: { Poster(film: f, width: 96) }
                                .buttonStyle(.plain).accessibilityLabel("View full poster for \(f.title)")
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Film notes").font(.subheadline).foregroundStyle(.secondary)
                                Text(f.title).font(.system(.title, design: .serif).weight(.medium))
                                if let year = f.year { Text(year).font(.headline) }
                                Text(f.viewingLabel).font(.subheadline)
                                if studio.credentials?.library == j.base.library {
                                    Button { dating = f } label: {
                                        Label(f.isViewed ? "Update watched date" : "Mark as watched",
                                              systemImage: "calendar.badge.checkmark")
                                    }.buttonStyle(.bordered).tint(h.brass).accessibilityIdentifier("watched-date")
                                }
                            }
                        }.frame(maxWidth: .infinity, alignment: .leading)
                        if let store = studio.reactionStore(library: j.base.library, film: ref) {
                            Divider()
                            AudioReactions(store: store, viewed: f.watched, film: ref, archived: f.archivedReactions ?? [],
                                           recordRequest: $recordRequest).id(store.directory)
                            Divider()
                        }
                        if let d = f.description { Text(d).font(.system(.title3, design: .serif)) }
                        VStack(alignment: .leading, spacing: 10) {
                            if let destination = f.tmdbEntry ?? f.tmdbSearch {
                                Link(destination: destination) {
                                    Label(f.tmdbEntry == nil ? "Search TMDb" : "View on TMDb", systemImage: "film")
                                }
                            }
                        #if os(iOS)
                            if f.isInLibrary {
                                if let links = f.plexMovieLinks {
                                    Button {
                                        openURL(links.app) { if !$0 { openURL(links.web) } }
                                    } label: { Label("Open movie in Plex", systemImage: "play.rectangle") }
                                } else {
                                    Button {
                                        openURL(URL(string: "plex://")!) { if !$0 { plexUnavailable = true } }
                                    } label: { Label("Open Plex", systemImage: "play.rectangle") }
                                }
                            }
                        #endif
                        }
                        .buttonStyle(.bordered).controlSize(.large)
                        let rank = j.order.firstIndex(of: ref)
                        if let rank { Text("Your ranking: #\(rank + 1) of \(j.order.count)").font(.headline).accessibilityIdentifier("rank-position") }
                        if f.isViewed {
                            Button(rank == nil ? "Rank" : "Rerank") { placing = true }
                                .buttonStyle(.borderedProminent).disabled(j.needsReview).accessibilityIdentifier("rank-action")
                        }
                        if j.needsReview { Text("Open Home Sync to review the ranking.").font(.caption) }
                        Divider()
                        ForEach(Array(f.body.components(separatedBy: "\n\n").enumerated()), id: \.offset) { _, block in
                            if block.hasPrefix("#") {
                                Text(block.trimmingCharacters(in: CharacterSet(charactersIn: "# "))).font(.headline)
                            } else {
                                Text((try? AttributedString(markdown: block, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(block))
                                    .textSelection(.enabled)
                            }
                        }
                        if !f.sources.isEmpty { Text("Sources").font(.headline) }
                        ForEach(Array(f.sources.enumerated()), id: \.offset) { _, s in
                            if let u = URL(string: s.address), ["https", "http"].contains(u.scheme ?? "") { Link(s.title, destination: u) }
                            else { Text("\(s.title) · \(s.address)").textSelection(.enabled) }
                        }
                        if let fields = f.metadata, !fields.isEmpty {
                            DisclosureGroup("Recorded metadata") {
                                VStack(alignment: .leading, spacing: 4) {
                                    ForEach(fields.keys.sorted(), id: \.self) { key in
                                        Text("\(key): \(fields[key] ?? "")").font(.callout).textSelection(.enabled)
                                    }
                                }.frame(maxWidth: .infinity, alignment: .leading)
                            }
                        }
                    }.frame(maxWidth: 700, alignment: .leading).padding(22).frame(maxWidth: .infinity)
                } else { Text("This film is no longer in the catalog.") }
            }.background(h.paper).foregroundStyle(h.ink)
            .sheet(item: $dating, onDismiss: {
                guard recordAfterDismiss else { return }
                recordAfterDismiss = false
                if let library = studio.journal?.base.library, let store = studio.reactionStore(library: library, film: ref) {
                    reader.scrollTo(store.directory, anchor: .top)
                    recordRequest = UUID()
                }
            }) { film in
                WatchedDateSheet(film: film) { recordAfterDismiss = true }
            }
            .sheet(isPresented: $placing) {
                if let j = studio.journal { PlacementEditor(film: ref, catalog: j.base, order: j.order, review: false) }
            }
            #if os(iOS)
            .fullScreenCover(isPresented: $posterOpen) { posterPage }
            #else
            .sheet(isPresented: $posterOpen) { posterPage.frame(minWidth: 480, minHeight: 560) }
            #endif
            .alert("Plex could not be opened", isPresented: $plexUnavailable) {
                Button("OK") {}
            } message: { Text("Check that the Plex app is installed on this iPhone.") }
        }
    }
    private var posterPage: some View {
        GeometryReader { bounds in
            ZStack(alignment: .topTrailing) {
                Color.black.ignoresSafeArea()
                if let f = studio.journal?.base.films.first(where: { $0.ref == ref }) {
                    Poster(film: f, width: min(bounds.size.width, bounds.size.height / 1.5), fit: true)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .accessibilityHidden(false).accessibilityLabel("\(f.title) poster")
                }
                Button { posterOpen = false } label: {
                    Label("Close poster", systemImage: "xmark.circle.fill").labelStyle(.iconOnly)
                        .font(.title).padding(8)
                }.buttonStyle(.plain).foregroundStyle(.white).background(.black.opacity(0.7), in: Circle()).padding()
                    .keyboardShortcut(.cancelAction)
            }
        }
    }
}

private struct WatchedDateSheet: View {
    // Keep the day shown when the sheet opened, even if a sync arrives during editing.
    let film: Film
    let recordReaction: () -> Void
    @EnvironmentObject private var studio: Studio
    @Environment(\.dismiss) private var dismiss
    @State private var date = Date()
    @State private var saving = false
    @State private var issue: String?
    @State private var saved = false
    private var day: String {
        date.formatted(Date.ISO8601FormatStyle(timeZone: .current).year().month().day())
    }
    private var title: String {
        if film.isViewed { return saved ? "Watched date updated" : "Update watched date" }
        return saved ? "Marked as watched" : "Mark as watched"
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(title).font(.system(.title, design: .serif))
            Text(film.title).font(.headline)
            if saved {
                Text("Watched \(date.formatted(date: .abbreviated, time: .omitted)). Record a reaction?")
                Button {
                    recordReaction()
                    dismiss()
                } label: { Label("Record reaction", systemImage: "mic") }
                .buttonStyle(JournalActionStyle())
                Button("Done") { dismiss() }
            } else {
                if let previous = film.watched {
                    Text("Saving replaces the last watched date of \(previous).").font(.callout)
                }
                DatePicker("Watched date", selection: $date, in: ...Date(), displayedComponents: .date)
                if day == film.watched { Text("This date is already recorded.").font(.callout) }
                if let issue { Text(issue).font(.callout) }
                HStack {
                    Button("Cancel") { dismiss() }
                    Spacer()
                    Button(saving ? "Saving…" : "Save") {
                        saving = true
                        Task {
                            defer { saving = false }
                            do { try await studio.markWatched(film, day: day); saved = true }
                            catch { issue = error.localizedDescription }
                        }
                    }.buttonStyle(JournalActionStyle()).disabled(studio.syncing || day == film.watched)
                }
            }
        }.padding(24).disabled(saving).interactiveDismissDisabled(saving)
        #if os(iOS)
        .presentationDetents([.medium, .large])
        #else
        .frame(minWidth: 340)
        #endif
    }
}

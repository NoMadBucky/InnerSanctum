import SwiftUI
import UniformTypeIdentifiers

extension CollectionDeck {
    var tableColor: Color {
        switch cover {
        case "world": Color(red: 0.39, green: 0.18, blue: 0.13)
        case "america": Color(red: 0.15, green: 0.19, blue: 0.39)
        case "packers": Color(red: 0.025, green: 0.29, blue: 0.21)
        case "court": Color(red: 0.26, green: 0.20, blue: 0.32)
        case "apgov": Color(red: 0.06, green: 0.22, blue: 0.33)
        case "cinema": Color(red: 0.37, green: 0.10, blue: 0.23)
        case "synth": Color(red: 0.15, green: 0.10, blue: 0.34)
        case "wisconsin": Color(red: 0.09, green: 0.30, blue: 0.38)
        case "madison": Color(red: 0.32, green: 0.13, blue: 0.16)
        case "badgers": Color(red: 0.46, green: 0.055, blue: 0.105)
        case "brewers": Color(red: 0.035, green: 0.14, blue: 0.28)
        case "bucks": Color(red: 0.04, green: 0.24, blue: 0.16)
        case "starlake": Color(red: 0.02, green: 0.25, blue: 0.29)
        case "heartland": Color(red: 0.12, green: 0.29, blue: 0.23)
        case "tiedye": Color(red: 0.22, green: 0.15, blue: 0.37)
        case "personal": Color(red: 0.30, green: 0.19, blue: 0.39)
        default: Edition.panel
        }
    }
}

enum Edition {
    static let ink = Color(red: 0.035, green: 0.098, blue: 0.14)
    static let panel = Color(red: 0.067, green: 0.18, blue: 0.22)
    static let cream = Color(red: 1, green: 0.958, blue: 0.86)
    static let gold = Color(red: 1, green: 0.78, blue: 0.41)
    static let mint = Color(red: 0.49, green: 0.94, blue: 0.78)
    static let coral = Color(red: 1, green: 0.57, blue: 0.41)

    struct Action: ButtonStyle {
        @Environment(\.isEnabled) var enabled
        func makeBody(configuration: Configuration) -> some View {
            configuration.label.font(.headline).foregroundStyle(ink)
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(LinearGradient(colors: [Color(red: 1, green: 0.86, blue: 0.57), gold],
                                           startPoint: .top, endPoint: .bottom), in: .rect(cornerRadius: 16))
                .opacity(!enabled ? 0.5 : configuration.isPressed ? 0.78 : 1)
        }
    }
}

private struct CSVDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.commaSeparatedText] }
    let data: Data
    init(_ data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}

struct CollectionLibrary: View {
    @Binding var selected: CollectionDeck
    @Binding var saved: [CollectionDeck]
    let packs: [CollectionDeck]
    let mode: GameMode
    let start: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var creating = false
    @State private var importing = false
    @State private var export: CSVDocument?
    @State private var filename = ""
    @State private var exporting = false
    @State private var problem: String?
    @State private var deleting: CollectionDeck?
    @State private var pending: ImportPreview?
    @State private var styling: CollectionDeck?

    private struct ImportPreview: Identifiable {
        let id = UUID()
        let name: String
        let data: Data
        let events: [Event]
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    NavigationLink {
                        CombinePacks(saved: saved, selected: selected) { mix in
                            selected = mix
                            dismiss()
                        }
                    } label: {
                        HStack(spacing: 14) {
                            Image("tiedye").resizable().scaledToFill().frame(width: 70, height: 66)
                                .clipped().accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Combine").font(.system(.title3, design: .serif).bold())
                                Text("Pick packs for one timeline").font(.caption).foregroundStyle(Edition.cream)
                            }.multilineTextAlignment(.leading)
                            Spacer()
                            Image(systemName: "chevron.right").padding(.trailing, 14)
                        }.background(Edition.panel, in: .rect(cornerRadius: 14))
                            .clipShape(.rect(cornerRadius: 14))
                    }.accessibilityLabel("Combine")
                    Text("Tap to select. Double-tap to start **\(mode.rawValue)**.")
                        .font(.subheadline).foregroundStyle(Edition.cream)
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 330), spacing: 18)], spacing: 18) {
                        ForEach(packs) { deck in cover(deck) }
                    }
                    Text("Make your own").font(.system(.title2, design: .serif).bold())
                    Text("Create a pack here, or download a CSV to work on in a spreadsheet. Use at least 11 different years. Keep Date as text: YYYY, YYYY-MM or YYYY-MM-DD. For ancient dates, try 0044-03-15 BCE or c. 2560 BCE. Only Date and Milestone are required.")
                        .foregroundStyle(.secondary).font(.callout)
                    Button("Download blank CSV") { download(nil) }.buttonStyle(.bordered)
                }.padding()
            }
            .background(Edition.ink)
            .navigationTitle("Collections")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
                ToolbarItemGroup(placement: .primaryAction) {
                    Button("Create Pack", systemImage: "plus") { creating = true }
                        .labelStyle(.iconOnly)
                    Button("Import CSV", systemImage: "square.and.arrow.down") { importing = true }
                        .labelStyle(.titleAndIcon)
                }
            }
            .fileExporter(isPresented: $exporting, document: export, contentType: .commaSeparatedText,
                          defaultFilename: filename) { result in
                if case .failure(let error) = result { problem = error.localizedDescription }
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.commaSeparatedText]) { result in
                do {
                    let url = try result.get()
                    let accessed = url.startAccessingSecurityScopedResource()
                    defer { if accessed { url.stopAccessingSecurityScopedResource() } }
                    let handle = try FileHandle(forReadingFrom: url)
                    defer { try? handle.close() }
                    let sizeLimit = DeckCSV.fileSizeLimit
                    guard let data = try handle.read(upToCount: sizeLimit + 1), data.count <= sizeLimit else {
                        throw DeckCSV.Problem(message: "Choose a nonempty CSV smaller than 1 MB.")
                    }
                    pending = ImportPreview(name: url.deletingPathExtension().lastPathComponent,
                                            data: data, events: try DeckCSV.read(data))
                } catch { problem = error.localizedDescription }
            }
            .sheet(isPresented: $creating) { PackEditor(save: add) }
            .sheet(item: $pending) { preview in
                NavigationStack {
                    List(preview.events) { event in
                        Text(event.date).font(.caption.bold()).foregroundStyle(Edition.gold)
                        Text(event.title)
                    }.navigationTitle("\(preview.events.count) milestones")
                        .toolbar {
                            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { pending = nil } }
                            ToolbarItem(placement: .confirmationAction) {
                                Button("Add collection") {
                                    pending = nil
                                    do {
                                        try add(preview.data, named: preview.name)
                                    } catch { problem = error.localizedDescription }
                                }
                            }
                        }
                }
            }
            .sheet(item: $styling) { deck in
                NavigationStack {
                    List {
                        ForEach(["personal"] + CollectionDeck.library.map(\.cover), id: \.self) { cover in
                            Button {
                                var changed = deck
                                changed.applyStyle(cover)
                                saved = CollectionDeck.saved()
                                if selected.id == deck.id { selected = changed }
                                styling = nil
                            } label: {
                                HStack {
                                    PackArt(cover: cover).frame(width: 110, height: 44)
                                        .clipShape(.rect(cornerRadius: 7))
                                    Text(CollectionDeck.library.first { $0.cover == cover }?.name ?? "Twilight")
                                    Spacer()
                                    if cover == deck.cover { Image(systemName: "checkmark") }
                                }
                            }
                        }
                    }.navigationTitle("Pack style")
                }
            }
            .alert("Collection error", isPresented: .init(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
                Button("OK") {}
            } message: { Text(problem ?? "") }
            .confirmationDialog("Delete this collection and its high scores?",
                                isPresented: .init(get: { deleting != nil }, set: { if !$0 { deleting = nil } }),
                                titleVisibility: .visible, presenting: deleting) { deck in
                Button("Delete \(deck.name)", role: .destructive) {
                    do {
                        try deck.remove()
                        if selected == deck || selected.components.contains(deck) { selected = .classic }
                        saved.removeAll { $0 == deck }
                    } catch { problem = error.localizedDescription }
                }
            }
        }.preferredColorScheme(.dark).tint(Edition.gold)
    }

    private func add(_ data: Data, named name: String) throws {
        let deck = try CollectionDeck.save(data, named: name)
        saved.insert(deck, at: 0)
        selected = deck
    }

    private func cover(_ deck: CollectionDeck) -> some View {
        ZStack(alignment: .bottomTrailing) {
            Button {
                selected = deck
                dismiss()
            } label: {
                HStack {
                    if selected == deck { Image(systemName: "checkmark.circle.fill").foregroundStyle(Edition.gold) }
                    VStack(alignment: .leading, spacing: 4) {
                        Text(deck.name).font(.system(.title2, design: .serif).bold())
                        if !deck.components.isEmpty { Text(deck.packNames).font(.caption) }
                    }.multilineTextAlignment(.leading)
                    Spacer()
                }.padding(.leading, 16).padding(.trailing, 52).padding(.bottom, 16)
                    .frame(maxWidth: .infinity, minHeight: 154, alignment: .bottomLeading)
            }.buttonStyle(PackButtonStyle {
                selected = deck
                dismiss()
                start()
            })
                .accessibilityLabel(deck.name)
                .accessibilityHint(deck.packNames)
                .accessibilityAddTraits(selected == deck ? .isSelected : [])
            if deck != .classic && deck.components.isEmpty {
                Menu {
                    Button("Download CSV", systemImage: "arrow.down.doc") { download(deck) }
                    if deck.isCustom {
                        Button("Change style", systemImage: "paintpalette") { styling = deck }
                        Button("Delete", systemImage: "trash", role: .destructive) { deleting = deck }
                    }
                } label: {
                    Image(systemName: "ellipsis.circle").font(.title2).frame(width: 48, height: 48)
                }.padding(5).accessibilityLabel("Options for \(deck.name)")
            }
        }
            .background {
                PackArt(cover: deck.cover)
                    .overlay { LinearGradient(colors: [.clear, .black.opacity(0.32), .black.opacity(0.93)],
                                              startPoint: .top, endPoint: .bottom) }
                    .allowsHitTesting(false)
            }.clipShape(.rect(cornerRadius: 18))
            .overlay { RoundedRectangle(cornerRadius: 18).stroke(selected == deck ? Edition.gold : .white.opacity(0.18)) }
            .overlay(alignment: .topTrailing) {
                if deck == .government { GovernmentMaterialsButton() }
            }
    }

    private func download(_ deck: CollectionDeck?) {
        do {
            filename = deck?.name ?? "Milestones Template"
            export = CSVDocument(try deck?.data() ?? Data(DeckCSV.template.utf8))
            exporting = true
        } catch { problem = error.localizedDescription }
    }
}

struct CombinePacks: View {
    let saved: [CollectionDeck]
    let choose: (CollectionDeck) -> Void
    @State private var ids: Set<String>

    init(saved: [CollectionDeck], selected: CollectionDeck, choose: @escaping (CollectionDeck) -> Void) {
        self.saved = saved
        self.choose = choose
        _ids = State(initialValue: selected.components.isEmpty ? [selected.id] : Set(selected.components.map(\.id)))
    }

    var body: some View {
        let packs = saved + CollectionDeck.singles
        let mix = CollectionDeck.combine(ids, saved: saved)
        List {
            Section {
                HStack {
                    Button("Select all") { ids = Set(packs.map(\.id)) }
                        .disabled(ids.count == packs.count)
                    Spacer()
                    Button("Deselect all") { ids.removeAll() }
                        .disabled(ids.isEmpty)
                }.buttonStyle(.borderless)
                ForEach(packs) { pack in
                    Button {
                        if !ids.insert(pack.id).inserted { ids.remove(pack.id) }
                    } label: {
                        HStack(spacing: 12) {
                            PackArt(cover: pack.cover).frame(width: 64, height: 44)
                                .clipShape(.rect(cornerRadius: 7))
                            Text(pack.name).foregroundStyle(Edition.cream)
                            Spacer()
                            Image(systemName: ids.contains(pack.id) ? "checkmark.circle.fill" : "circle")
                                .accessibilityHidden(true)
                        }.contentShape(Rectangle())
                    }.accessibilityAddTraits(ids.contains(pack.id) ? .isSelected : [])
                }
            } header: {
                Text("Choose at least two packs")
            } footer: {
                Text(saved.isEmpty ? "One event per year. All cards share the same four tie-dye designs."
                     : "One event per year. Personal cards take priority when years overlap. All cards share the same four tie-dye designs.")
            }
        }
        .navigationTitle("Combine")
        .scrollContentBackground(.hidden).background(Edition.ink)
        .safeAreaInset(edge: .bottom) {
            Button("Use \(ids.count) \(ids.count == 1 ? "pack" : "packs")") {
                if let mix { choose(mix) }
            }.buttonStyle(Edition.Action()).disabled(mix == nil)
                .padding().background(.ultraThinMaterial)
        }
    }
}

import SwiftUI

struct PackEditor: View {
    let save: (Data, String) throws -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var rows: [DeckCSV.Row] = []
    @State private var path: [Page] = []
    @State private var problem: String?
    @State private var confirmingDiscard = false
    @State private var saving = false

    private enum Page: Hashable {
        case milestone(UUID)
        case pasteDraft
    }

    private var packName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var hasDraft: Bool { !packName.isEmpty || !rows.isEmpty }

    var body: some View {
        NavigationStack(path: $path) {
            Form {
                Section("Pack") {
                    TextField("Pack name", text: $name)
                }
                Section {
                    ShareLink(item: researchPrompt) {
                        Label("Share Research Prompt", systemImage: "square.and.arrow.up")
                    }.disabled(packName.isEmpty)
                    NavigationLink(value: Page.pasteDraft) {
                        Label("Paste CSV Draft", systemImage: "doc.on.clipboard")
                    }
                } header: {
                    Text("Start with a draft")
                } footer: {
                    Text("Use the pack name as a research topic, then paste the resulting CSV here to review its milestones and sources.")
                }
                Section {
                    Button("Add Milestone", systemImage: "plus") {
                        let row = DeckCSV.Row()
                        rows.append(row)
                        path.append(.milestone(row.id))
                    }
                    ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                        NavigationLink(value: Page.milestone(row.id)) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(row.title.isEmpty ? "Untitled milestone" : row.title)
                                Text("Row \(index + 1) · \(row.date.isEmpty ? "Date needed" : row.date)")
                                    .font(.caption).foregroundStyle(Edition.gold)
                            }
                        }
                    }.onDelete { rows.remove(atOffsets: $0) }
                } header: {
                    Text("Milestones · \(rows.count)")
                } footer: {
                    Text("A playable pack needs at least \(Round.guesses + 1) milestones from distinct years.")
                }
            }
            .scrollContentBackground(.hidden).background(Edition.ink)
            .navigationTitle("Create Pack")
            .navigationBarTitleDisplayMode(.inline)
            .navigationDestination(for: Page.self) { page in
                switch page {
                case .milestone(let id):
                    if let index = rows.firstIndex(where: { $0.id == id }) {
                        MilestoneEditor(row: $rows[index])
                    }
                case .pasteDraft:
                    PastePackDraft { rows.append(contentsOf: $0) }
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") {
                        if hasDraft { confirmingDiscard = true } else { dismiss() }
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save Pack", action: savePack).disabled(packName.isEmpty || saving)
                }
            }
            .confirmationDialog("Discard this draft?", isPresented: $confirmingDiscard, titleVisibility: .visible) {
                Button("Discard Draft", role: .destructive) { dismiss() }
            }
            .alert("Pack could not be saved", isPresented: .init(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
                Button("OK") {}
            } message: { Text(problem ?? "") }
        }
        .interactiveDismissDisabled(hasDraft)
    }

    private func savePack() {
        guard !saving else { return }
        saving = true
        do {
            guard packName.count <= CollectionDeck.nameLimit else {
                throw DeckCSV.Problem(message: "Use \(CollectionDeck.nameLimit) characters or fewer for the pack name.")
            }
            try save(DeckCSV.makeDraft(rows), packName)
            dismiss()
        } catch {
            problem = error.localizedDescription
            saving = false
        }
    }

    private var researchPrompt: String {
        """
        Research a Milestones history pack on this topic: \(packName)

        Find at least \(Round.guesses + 1) verifiable events from distinct years if the sources support them. \
        Give each row an original clue naming one event without giving away its year, a short explanation, \
        and a direct source URL that supports the stated date. Prefer primary or institutional sources. \
        Leave out unsupported events; do not invent citations or exact dates.

        Return plain UTF-8 CSV with the heading Date,Milestone,Details,Source. \
        Use YYYY, YYYY-MM or YYYY-MM-DD only as precisely as the source allows. \
        Use four digits for early years, append BCE for ancient dates, and use c. before an estimated year. \
        Quote fields containing commas, line breaks or quotation marks; double quotation marks within a quoted field.
        """
    }
}

private struct MilestoneEditor: View {
    @Binding var row: DeckCSV.Row
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Form {
            Section {
                TextField("Date", text: $row.date)
                    .textInputAutocapitalization(.never).autocorrectionDisabled()
            } footer: {
                Text("Use YYYY, YYYY-MM or YYYY-MM-DD. For ancient or estimated dates, try 0044-03-15 BCE or c. 2560 BCE.")
            }
            Section("Clue") {
                TextField("Milestone", text: $row.title, axis: .vertical)
                    .accessibilityIdentifier("milestoneTitle")
            }
            Section("Learn More") {
                TextField("Details (optional)", text: $row.details, axis: .vertical)
                TextField("Source URL (optional)", text: $row.source)
                    .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                if let url = DeckCSV.sourceURL(row.source) {
                    Link("Open Source", destination: url)
                }
            }
        }
        .scrollContentBackground(.hidden).background(Edition.ink)
        .navigationTitle("Milestone")
        .toolbar { Button("Done") { dismiss() } }
    }
}

private struct PastePackDraft: View {
    let add: ([DeckCSV.Row]) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var problem: String?

    var body: some View {
        Form {
            Section {
                TextEditor(text: $text).font(.body.monospaced()).frame(minHeight: 200)
                    .accessibilityLabel("Draft CSV")
                    .textInputAutocapitalization(.never).autocorrectionDisabled()
            } footer: {
                if let problem {
                    Text(problem).foregroundStyle(Edition.coral)
                } else {
                    Text("Paste the CSV, including its headings. The rows will be added to your draft for review.")
                }
            }
        }
        .scrollContentBackground(.hidden).background(Edition.ink)
        .navigationTitle("Paste CSV Draft")
        .toolbar {
            Button("Add to Draft", action: addRows).disabled(text.isEmpty)
        }
    }

    private func addRows() {
        do {
            guard text.utf8.count <= DeckCSV.fileSizeLimit else {
                throw DeckCSV.Problem(message: "Paste CSV under 1 MB.")
            }
            let rows = try DeckCSV.rows(in: Data(text.utf8)).filter { !$0.isEmpty }
            guard !rows.isEmpty else { throw DeckCSV.Problem(message: "The draft CSV has no milestones.") }
            add(rows)
            dismiss()
        } catch {
            problem = error.localizedDescription
        }
    }
}

import PDFKit
import SwiftUI

struct EventReader: View {
    let event: Event
    @Environment(\.dismiss) private var dismiss
    @State private var description: String?
    @State private var loading = true

    var body: some View {
        NavigationStack {
            List {
                Section(event.date) {
                    Text(event.title).font(.headline)
                    if !event.note.isEmpty { Text(event.note) }
                    if let source = event.source {
                        Link("Historical source", destination: source)
                        if source.absoluteString == "https://www.menominee-nsn.gov/CulturePages/HistoricalInfo/TimeLine",
                           event.year == 1975 {
                            Link("Photo: Brando and Groppi at Gresham",
                                 destination: URL(string: "https://wisconsinhistory.org/record/image/W0133QC")!)
                        }
                        if source.absoluteString == "https://emke.uwm.edu/entry/les-paul/" {
                            Link("Les Paul’s early experiments",
                                 destination: URL(string: "https://hearinghealthfoundation.org/blogs/les-paul-wizard-of-waukesha")!)
                        }
                    }
                    if let attribution = event.attribution {
                        Text(attribution).font(.caption).foregroundStyle(.secondary)
                        Link("Creative Commons Attribution-ShareAlike 4.0",
                             destination: URL(string: "https://creativecommons.org/licenses/by-sa/4.0/")!)
                    }
                }
                // CSV IDs are only unique within a pack. Match the artifact by
                // citation so a different 1927 card never inherits the drawings.
                if event.source?.absoluteString == "https://patents.google.com/patent/US1650334A/en" {
                    PatentDrawings()
                }
                if !event.id.hasPrefix("csv:") {
                    Section("Wikipedia") {
                        if loading { ProgressView() }
                        else { Text(description ?? "Preview unavailable. You can still open the article.") }
                        Link("Read the article", destination: event.article)
                    }
                }
            }.navigationTitle("Learn More")
                .toolbar { Button("Done") { dismiss() } }
        }.task(id: event.id) {
            guard !event.id.hasPrefix("csv:") else { return }
            struct Summary: Decodable { let description: String? }
            defer { loading = false }
            let url = URL(string: "https://en.wikipedia.org/api/rest_v1/page/summary/")!
                .appendingPathComponent(event.id)
            do {
                var request = URLRequest(url: url, timeoutInterval: 6)
                request.setValue("ChronologyPrototype/0.1 (iOS educational card game)", forHTTPHeaderField: "User-Agent")
                let (data, response) = try await URLSession.shared.data(for: request)
                if (response as? HTTPURLResponse)?.statusCode == 200 {
                    description = try JSONDecoder().decode(Summary.self, from: data).description
                }
            } catch { description = nil }
        }
    }
}

private struct PatentDrawings: View {
    @State private var document: PDFDocument?
    @State private var sheets: [UIImage] = []
    @State private var showingPatent = false

    var body: some View {
        Section("Vehicle for Snow Travel") {
            if let document {
                Button { showingPatent = true } label: {
                    VStack(spacing: 12) {
                        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())]) {
                            ForEach(sheets.indices, id: \.self) { i in
                                Image(uiImage: sheets[i]).resizable().scaledToFit()
                                    .clipShape(.rect(cornerRadius: 6))
                            }
                        }
                        Label("Open original patent", systemImage: "doc.text.magnifyingglass")
                    }
                }.accessibilityLabel("Open original patent")
                    .accessibilityHint("Four drawings of Eliason’s snowmobile and the patent text. Pinch to zoom.")
                    .fullScreenCover(isPresented: $showingPatent) {
                        NavigationStack {
                            PatentViewer(document: document)
                                .navigationTitle("US 1,650,334").navigationBarTitleDisplayMode(.inline)
                                .toolbar {
                                    ToolbarItem(placement: .confirmationAction) {
                                        Button("Done") { showingPatent = false }
                                    }
                                }
                        }
                    }
            }
            Link("The original Sayner motor toboggan",
                 destination: URL(string: "https://sayner-starlake-cloverland.org/who-invented-the-snowmobile/")!)
        }.task {
            guard document == nil, let file = Bundle.main.url(forResource: "US1650334", withExtension: "pdf"),
                  let patent = PDFDocument(url: file) else { return }
            sheets = (0..<4).compactMap {
                patent.page(at: $0)?.thumbnail(of: CGSize(width: 360, height: 530), for: .mediaBox)
            }
            document = patent
        }
    }
}

private struct PatentViewer: UIViewRepresentable {
    let document: PDFDocument
    func makeUIView(context: Context) -> PDFView {
        let view = PDFView()
        view.document = document
        view.autoScales = true
        return view
    }
    func updateUIView(_ view: PDFView, context: Context) {}
}

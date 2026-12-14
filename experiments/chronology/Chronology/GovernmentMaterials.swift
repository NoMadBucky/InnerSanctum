import SwiftUI

struct GovernmentMaterialsButton: View {
    @State private var open = false

    var body: some View {
        Button { open = true } label: {
            Label("Subject materials", systemImage: "book.fill")
                .font(.subheadline.bold()).foregroundStyle(Edition.gold)
                .padding(.horizontal, 14).padding(.vertical, 9)
                .background(Edition.ink.opacity(0.94), in: Capsule())
                .frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).padding(7)
        .sheet(isPresented: $open) { GovernmentMaterials() }
    }
}

private struct GovernmentMaterials: View {
    @Environment(\.dismiss) private var dismiss
    @State private var reading: Event?
    @State private var cards: [Event] = []
    private let units = [
        "Foundations of American Democracy", "Interactions Among Branches of Government",
        "Civil Liberties and Civil Rights", "American Political Ideologies and Beliefs",
        "Political Participation"
    ]
    private let exam = "https://apcentral.collegeboard.org/courses/ap-united-states-government-and-politics/exam"

    var body: some View {
        NavigationStack {
            List {
                VStack(alignment: .leading, spacing: 8) {
                    Color.clear.frame(height: 94)
                        .overlay { Image("apgov-2").resizable().scaledToFill() }
                        .clipped().accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 8) {
                        Text(CollectionDeck.government.name).font(.headline)
                        Text("Tuesday, May 4, 2027")
                            .font(.system(.title, design: .serif).bold())
                        Label("Session 1 · Digital exam in Bluebook", systemImage: "calendar")
                            .font(.subheadline)
                    }.padding(.horizontal, 18).padding(.top, 6).padding(.bottom, 18)
                }
                .foregroundStyle(Edition.ink).listRowInsets(EdgeInsets()).listRowBackground(Edition.cream)

                Section("College Board · 2026–27") {
                    resource("Exam guide and schedule", exam)
                    resource("Course and Exam Description (PDF)",
                             "https://apcentral.collegeboard.org/media/pdf/ap-us-government-and-politics-course-and-exam-description.pdf")
                    resource("Four new required readings (PDF)",
                             "https://apcentral.collegeboard.org/media/pdf/ap-us-government-and-politics-course-and-exam-description-clarifications.pdf")
                    resource("Past questions, scoring and sample responses", exam + "/past-exam-questions")
                    resource("Practice in Bluebook", "https://bluebook.collegeboard.org/students/practice")
                }.listRowBackground(Edition.panel)

                if !cards.isEmpty {
                    Section("Review by unit · \(cards.count) milestones") {
                        ForEach(units.indices, id: \.self) { index in
                            DisclosureGroup("\(index + 1). \(units[index])") {
                                // The AP topic at the start of each reveal also travels with the CSV.
                                ForEach(cards.filter { $0.note.hasPrefix("AP \(index + 1).") }) { card in
                                    Button { reading = card } label: {
                                        VStack(alignment: .leading, spacing: 3) {
                                            Text(card.date).font(.caption.bold()).foregroundStyle(Edition.gold)
                                            Text(card.title)
                                        }.frame(maxWidth: .infinity, alignment: .leading)
                                    }
                                }
                            }
                        }
                    }.listRowBackground(Edition.panel)
                }
                Section("Further reading") {
                    DisclosureGroup("Companion texts and decisions") {
                        resource("Adam Smith · The Wealth of Nations", "https://www.gutenberg.org/ebooks/3300")
                        resource("Brutus No. 1 (PDF)", "https://minio.la.utexas.edu/webeditor-files/coretexts/pdf/178720brutus201.pdf")
                        ForEach([10, 39, 51, 70, 78], id: \.self) { number in
                            resource("Federalist No. \(number)", "https://avalon.law.yale.edu/18th_century/fed\(number).asp")
                        }
                        resource("Gettysburg Address", "https://www.abrahamlincolnonline.org/lincoln/speeches/gettysburg.htm")
                        resource("Engel v. Vitale", "https://www.courtlistener.com/opinion/106443/engel-v-vitale/")
                        resource("Letter from Birmingham Jail", "https://kinginstitute.stanford.edu/letter-birmingham-jail")
                        resource("McDonald v. Chicago", "https://www.courtlistener.com/opinion/149702/mcdonald-v-city-of-chicago/")
                    }
                }.listRowBackground(Edition.panel)
            }
            .scrollContentBackground(.hidden).background(Edition.ink)
            .navigationTitle("Subject materials").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() } }
            .sheet(item: $reading) { EventReader(event: $0) }
            .task { cards = (try? CollectionDeck.government.events(mode: .longPlay)) ?? [] }
        }.preferredColorScheme(.dark).tint(Edition.gold)
    }

    private func resource(_ name: String, _ url: String) -> some View {
        Link(destination: URL(string: url)!) {
            HStack {
                Text(name)
                Spacer()
                Image(systemName: "arrow.up.right").font(.footnote)
            }.foregroundStyle(Edition.cream)
        }
    }
}

import SwiftUI

struct EventEditor: View {
    @Environment(\.dismiss) private var dismiss
    let event: SharedEvent?
    let save: (CalendarChange) async throws -> Void
    @State private var details: EventDetails
    @State private var pending: CalendarChange?
    @State private var isSaving = false
    @State private var problem: String?
    @State private var confirmCancellation = false

    init(event: SharedEvent?, save: @escaping (CalendarChange) async throws -> Void) {
        self.event = event
        self.save = save
        let start = Calendar.current.dateInterval(of: .minute, for: .now)?.end ?? .now
        _details = State(initialValue: event?.versions.first?.details ?? EventDetails(
            title: "", startsAt: start, endsAt: start.addingTimeInterval(3600)
        ))
    }

    var body: some View {
        NavigationStack {
            Form {
                if event?.needsReview == true {
                    Section {
                        Text("These edits started from an earlier version. Choose what should appear on the family calendar.")
                    }
                    ForEach(event?.versions ?? []) { version in
                        Section(version.author) {
                            if let details = version.details {
                                Text(details.title).font(.headline)
                                Text(details.startsAt.formatted(date: .abbreviated, time: .shortened))
                                Text("Ends \(details.endsAt.formatted(date: .abbreviated, time: .shortened))")
                            } else {
                                Text("Canceled the event")
                            }
                            Button(version.details == nil ? "Keep cancellation" : "Keep this version") {
                                submit(CalendarChange(event: event, details: version.details))
                            }
                            .disabled(pending != nil)
                        }
                    }
                } else {
                    Section("Event") {
                        TextField("Title", text: $details.title)
                        DatePicker("Starts", selection: $details.startsAt)
                        DatePicker("Ends", selection: $details.endsAt)
                        if details.endsAt <= details.startsAt {
                            Text("End time must be after the start.").font(.footnote).foregroundStyle(.secondary)
                        }
                    }
                    .disabled(pending != nil)
                    if event != nil {
                        Button("Cancel event", role: .destructive) { confirmCancellation = true }
                            .disabled(pending != nil)
                    }
                }
                if isSaving {
                    ProgressView("Saving…")
                } else if let problem {
                    Section {
                        Text(problem).foregroundStyle(.secondary)
                        if let pending {
                            Button("Retry same edit") { submit(pending) }
                        }
                    }
                }
            }
            .navigationTitle(event?.needsReview == true ? "Review edits" : (event == nil ? "New event" : "Edit event"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { dismiss() }.disabled(isSaving)
                }
                if event?.needsReview != true {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Save") {
                            var draft = details
                            draft.title = draft.title.trimmingCharacters(in: .whitespacesAndNewlines)
                            submit(CalendarChange(event: event, details: draft))
                        }
                        .disabled(pending != nil || details.endsAt <= details.startsAt ||
                                  details.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ||
                                  details.title.utf8.count > 160)
                    }
                }
            }
            .confirmationDialog("Cancel this family event?", isPresented: $confirmCancellation, titleVisibility: .visible) {
                Button("Cancel event", role: .destructive) {
                    submit(CalendarChange(event: event, details: nil))
                }
            } message: {
                Text("It will disappear from the shared calendar after the edit is accepted.")
            }
        }
        .interactiveDismissDisabled(isSaving)
    }

    private func submit(_ change: CalendarChange) {
        guard !isSaving else { return }
        pending = change
        isSaving = true
        problem = nil
        Task {
            defer { isSaving = false }
            do {
                try await save(change)
                dismiss()
            } catch let error as FamilyLab.Failure where error.rejected {
                pending = nil
                problem = error.localizedDescription
            } catch {
                problem = error.localizedDescription
            }
        }
    }
}

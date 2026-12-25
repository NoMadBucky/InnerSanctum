#if NEST_PREVIEW
import SwiftUI

struct PlanDraft: Identifiable {
    let id = UUID()
    let plan: SavedTrip.Plan
    let queued: TripWork.Edit?
    let current: SavedTrip.Plan?

    init(day: String) {
        plan = .init(id: 0, version: 0, day: day, time: "", kind: "Plan", title: "", place: "", confirmation: "", notes: "")
        queued = nil
        current = nil
    }

    init(plan: SavedTrip.Plan, queued: TripWork.Edit?, current: SavedTrip.Plan?) {
        self.queued = queued
        self.current = current
        var copy = plan
        if queued?.review == true {
            // Capture the version actually shown in the comparison. A later
            // refresh while the sheet is open must still cause a conflict.
            copy.id = current?.id ?? 0
            copy.version = current?.version ?? 0
        }
        self.plan = copy
    }
}

struct TripEditor: View {
    let store: TripStore
    let trip: SavedTrip
    let draft: PlanDraft
    let saved: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @State private var plan: SavedTrip.Plan
    @State private var error = ""
    @State private var confirmDelete = false
    @State private var confirmPasses = false
    @State private var confirmDiscard = false
    @State private var confirmCancel = false

    init(store: TripStore, trip: SavedTrip, draft: PlanDraft, saved: @escaping (String) -> Void) {
        self.store = store
        self.trip = trip
        self.draft = draft
        self.saved = saved
        _plan = State(initialValue: draft.plan)
    }

    private var review: Bool { draft.queued?.review == true }
    private var deleting: Bool { draft.queued?.deleting == true }
    private var waiting: Bool { draft.queued?.attempted == true && !review }
    private var hasPasses: Bool { trip.passes?.id == plan.id }
    private var detaches: Bool {
        hasPasses && (plan.day != draft.current?.day || plan.kind != "Reservation" ||
                      normalized.confirmation != draft.current?.confirmation)
    }
    private var saveLabel: String {
        if review { return plan.id == 0 ? "Save as new" : "Save my version" }
        return "Save"
    }

    var body: some View {
        NavigationStack {
            Form {
                if !error.isEmpty { Text(error).foregroundStyle(.red) }
                if review { comparison }
                if waiting {
                    Label("Waiting for confirmation. Check the trip after it syncs before editing again.", systemImage: "clock")
                } else if deleting && !review {
                    Label("This item will be deleted for everyone when you reconnect.", systemImage: "clock")
                }
                Group {
                    Section(review ? "Your version" : "Details") {
                        TextField("Title", text: $plan.title).accessibilityIdentifier("plan-title")
                        Picker("Type", selection: $plan.kind) {
                            ForEach(["Plan", "Meetup", "Reservation", "Pending"], id: \.self) { Text($0) }
                        }
                        .onChange(of: plan.kind) {
                            if !plan.booking && plan.day.isEmpty { plan.day = trip.travelDay(.now) }
                        }
                        TextField("Place", text: $plan.place, axis: .vertical)
                        if plan.booking {
                            TextField("Confirmation", text: $plan.confirmation)
                                .accessibilityIdentifier("booking-confirmation")
                                .textInputAutocapitalization(.characters).autocorrectionDisabled()
                        }
                    }
                    Section {
                        Picker("Date", selection: $plan.day) {
                            if plan.booking { Text("Not set").tag("") }
                            ForEach(trip.dates, id: \.self) { Text(tripDate($0)).tag($0) }
                        }
                        .onChange(of: plan.day) { if plan.day.isEmpty { plan.time = "" } }
                        if !plan.day.isEmpty {
                            Toggle("Set a time", isOn: Binding(get: { !plan.time.isEmpty },
                                                              set: { plan.time = $0 ? "12:00" : "" }))
                            if !plan.time.isEmpty {
                                DatePicker("Time", selection: wallTime, displayedComponents: .hourAndMinute)
                                    .environment(\.timeZone, .gmt)
                            }
                        }
                    } footer: {
                        if !plan.day.isEmpty {
                            Text("Times use the local clock in \(trip.clock(on: plan.day).label).")
                        }
                    }
                    Section {
                        TextField("Notes", text: $plan.notes, axis: .vertical).lineLimit(3...8)
                        if let warning { Text(warning).foregroundStyle(.red) }
                        if detaches { Label("This change will detach the QR passes.", systemImage: "exclamationmark.triangle") }
                    } footer: {
                        Text("Changes sync with everyone on this trip. Contact the provider separately to change a booking.")
                    }
                }
                .disabled(waiting || deleting)
                if let queued = draft.queued, !waiting {
                    Button(deleting ? "Cancel deletion" : review ? "Discard my changes" : "Discard queued change") { confirmDiscard = true }
                        .confirmationDialog(deleting ? "Keep this item in the family trip?" : "Discard your local change?",
                                            isPresented: $confirmDiscard, titleVisibility: .visible) {
                            Button(deleting ? "Keep in trip" : "Discard change", role: deleting ? nil : .destructive) {
                                do { try store.discard(queued); dismiss() }
                                catch { self.error = "The change is already syncing. Reopen the item to check it." }
                            }
                        }
                }
                if store.admin && plan.id > 0 && !waiting && (!deleting || review) {
                    Button("Delete from trip", role: .destructive) { confirmDelete = true }
                        .confirmationDialog("Delete “\(draft.current?.title ?? draft.plan.title)” from the family trip?",
                                            isPresented: $confirmDelete, titleVisibility: .visible) {
                            Button("Delete for everyone", role: .destructive) { save(deleting: true) }
                        } message: {
                            Text(hasPasses ? "This also detaches the QR passes." : "This won’t cancel a reservation with the provider.")
                        }
                }
            }
            .scrollContentBackground(.hidden).background(Color.tripPaper)
            // The comparison section carries the review title. Leave room
            // for “Save my version” on a small phone with larger text.
            .navigationTitle(review ? "" : deleting ? "Pending deletion" : plan.id == 0 && draft.queued == nil ? "New plan" : "Edit plan")
            .navigationBarTitleDisplayMode(.inline)
            .interactiveDismissDisabled(plan != draft.plan)
            .privacySensitive()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(waiting || deleting ? "Done" : "Cancel") {
                        if plan == draft.plan { dismiss() } else { confirmCancel = true }
                    }
                }
                if !waiting && !deleting {
                    ToolbarItem(placement: .confirmationAction) {
                        Button(saveLabel) {
                            if detaches { confirmPasses = true } else { save() }
                        }
                        .disabled(!normalized.valid(in: trip))
                        .keyboardShortcut("s")
                        .accessibilityIdentifier("save-plan")
                    }
                }
            }
            .alert("Detach QR passes?", isPresented: $confirmPasses) {
                Button("Save and detach", role: .destructive) { save() }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("Changing this reservation will remove the attached passes from everyone’s trip when it syncs.")
            }
            .alert("Discard unsaved edits?", isPresented: $confirmCancel) {
                Button("Keep editing", role: .cancel) {}
                Button("Discard edits", role: .destructive) { dismiss() }
            }
        }
        .overlay { if phase != .active { Color(uiColor: .systemBackground).ignoresSafeArea() } }
    }

    private var comparison: some View {
        Section {
            if let row = draft.current {
                if draft.queued?.deleting == true {
                    Text("Someone changed this item before you could delete it. Review their version before deleting again.")
                        .font(.callout)
                } else {
                    Text("Someone changed this item. Compare both versions before saving.").font(.callout)
                }
                Text(verbatim: row.title).bold()
                Text(verbatim: [row.kind, tripDate(row.day), row.time, row.place, row.confirmation, row.notes]
                    .filter { !$0.isEmpty }.joined(separator: " · ")).font(.subheadline)
            } else {
                Text("This item is no longer in the family itinerary. You can save a new copy or discard yours.")
            }
        } header: { Text("Review the family version") }
    }

    // This picker represents a wall clock, never a conversion from the
    // phone's current zone. The trip supplies the zone for the chosen day.
    private var wallTime: Binding<Date> {
        Binding {
            (try? Date("2001-01-01T\(plan.time):00Z", strategy: .iso8601)) ?? .distantPast
        } set: { date in
            var calendar = Calendar(identifier: .gregorian)
            calendar.timeZone = .gmt
            plan.time = String(format: "%02d:%02d", calendar.component(.hour, from: date), calendar.component(.minute, from: date))
        }
    }

    private var warning: String? {
        if plan.title.utf16.count > 100 { return "Shorten the title to 100 characters." }
        if plan.place.utf16.count > 200 { return "Shorten the place to 200 characters." }
        if plan.booking && plan.confirmation.utf16.count > 80 { return "Shorten the confirmation to 80 characters." }
        if plan.notes.utf16.count > 1500 { return "Shorten the notes to 1,500 characters." }
        return nil
    }

    private var normalized: SavedTrip.Plan {
        var copy = plan
        copy.title = copy.title.trimmingCharacters(in: .whitespacesAndNewlines)
        copy.place = copy.place.trimmingCharacters(in: .whitespacesAndNewlines)
        copy.notes = copy.notes.trimmingCharacters(in: .whitespacesAndNewlines)
        copy.confirmation = copy.booking ? copy.confirmation.trimmingCharacters(in: .whitespacesAndNewlines) : ""
        return copy
    }

    private func save(deleting: Bool = false) {
        do {
            try store.save(deleting ? draft.plan : normalized, deleting: deleting, replacing: draft.queued?.id)
            if !deleting { saved(normalized.day) }
            dismiss()
        } catch FamilyIdentity.Failure.conflict {
            error = "This item is already syncing. Reopen it to see the latest change."
        } catch { self.error = store.storageIssue ?? "Couldn’t save. Check the date and entry details." }
    }
}
#endif

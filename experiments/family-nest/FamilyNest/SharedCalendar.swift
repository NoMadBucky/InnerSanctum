import SwiftUI

struct AgendaRows: View {
    let events: [AgendaEvent]
    var zone: TimeZone = .current

    var body: some View {
        Section("Next 30 days") {
            if events.isEmpty { Text("No scheduled events").foregroundStyle(.secondary) }
            ForEach(events) { event in
                HStack(spacing: 16) {
                    VStack {
                        Text(event.start, format: Date.FormatStyle(timeZone: zone).month(.abbreviated))
                            .font(.caption.weight(.semibold)).textCase(.uppercase)
                        Text(event.start, format: Date.FormatStyle(timeZone: zone).day()).font(.title2.weight(.medium))
                    }
                    .foregroundStyle(Color.nest)
                    .frame(minWidth: 44)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(event.title).font(.headline)
                        Text(event.timing(in: zone)).font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                .padding(.vertical, 4)
                .accessibilityElement(children: .combine)
                .privacySensitive()
            }
        }
    }
}

#if NEST_PREVIEW
struct SharedCalendar: View {
    let store: TripStore?
    @Environment(\.scenePhase) private var phase
    @State private var agenda: CalendarFeed.Agenda?
    @State private var updated: Date?
    @State private var zone = TimeZone.current
    @State private var loading = false
    @State private var failed = false

    var body: some View {
        List {
            Section {
                HStack(spacing: 14) {
                    Image("ParentBirds").resizable().frame(width: 54, height: 54)
                        .clipShape(RoundedRectangle(cornerRadius: 13)).accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(store == nil ? "Fictional events" : "Family Nest").font(.headline)
                        if let updated, store != nil {
                            Text("Saved \(updated.formatted(.dateTime.month().day().hour().minute().timeZone()))")
                                .font(.subheadline).foregroundStyle(.secondary)
                            if zone != .current {
                                Text("Events use \(zone.identifier) time until you refresh.").font(.footnote)
                            }
                        } else {
                            Text(store == nil ? "No account connected" : "Read-only calendar")
                                .font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                }
                .padding(.vertical, 4)
            } footer: {
                if store != nil { Text("Read-only · Pull down to refresh.") }
            }
            if loading && agenda == nil {
                ProgressView("Opening calendar…")
            } else if failed {
                Section {
                    Text(agenda == nil ? "Connect once to save the calendar on this device." : "Couldn’t refresh. Showing the last saved calendar.")
                    Button("Try again") { Task { await refresh() } }
                }
            }
            if let agenda {
                if agenda.incomplete {
                    Label("Some events couldn’t be displayed.", systemImage: "exclamationmark.triangle")
                }
                AgendaRows(events: agenda.events, zone: zone)
            }
        }
        .scrollContentBackground(.hidden)
        .frame(maxWidth: 820).frame(maxWidth: .infinity).background(Color.tripPaper)
        .navigationTitle(store == nil ? "Sample calendar" : "Family calendar")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if agenda == nil, let saved = store?.savedCalendar() { show(saved) }
            if failed || (updated ?? .distantPast).timeIntervalSinceNow < -300 || zone != .current { await refresh() }
        }
        .refreshable { await refresh() }
        .onChange(of: store?.offline) { _, offline in
            if offline == false && (failed || zone != .current) { Task { await refresh() } }
        }
        .onChange(of: phase) { _, current in
            if current == .active, failed || zone != .current || (updated ?? .distantPast).timeIntervalSinceNow < -300 {
                Task { await refresh() }
            }
        }
    }

    private func show(_ copy: TripStore.CalendarCopy) {
        agenda = copy.agenda
        zone = copy.zone
        updated = copy.updated
    }

    private func refresh() async {
        guard !loading else { return }
        guard let store else {
            // The signed-out sample never opens Keychain or contacts the service.
            let calendar = Calendar.current
            let tomorrow = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: .now))!
            let dinner = calendar.date(bySettingHour: 17, minute: 30, second: 0, of: tomorrow)!
            agenda = .init(events: [
                AgendaEvent(id: "1", title: "School break", start: tomorrow,
                            end: calendar.date(byAdding: .day, value: 1, to: tomorrow)!, allDay: true),
                AgendaEvent(id: "2", title: "Dinner together", start: dinner,
                            end: dinner.addingTimeInterval(3600), allDay: false),
            ])
            return
        }
        failed = false
        loading = true
        defer { loading = false }
        do {
            show(try await store.calendar())
        } catch {
            if !Task.isCancelled { failed = true }
        }
    }
}
#endif

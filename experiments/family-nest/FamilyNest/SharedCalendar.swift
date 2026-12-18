import SwiftUI

struct AgendaRows: View {
    let events: [AgendaEvent]

    var body: some View {
        Section("Next 30 days") {
            if events.isEmpty { Text("No scheduled events").foregroundStyle(.secondary) }
            ForEach(events) { event in
                HStack(spacing: 16) {
                    VStack {
                        Text(event.start, format: .dateTime.month(.abbreviated))
                            .font(.caption.weight(.semibold)).textCase(.uppercase)
                        Text(event.start, format: .dateTime.day()).font(.title2.weight(.medium))
                    }
                    .foregroundStyle(Color.nest)
                    .frame(minWidth: 44)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(event.title).font(.headline)
                        Text(event.timing).font(.subheadline).foregroundStyle(.secondary)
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
    let identity: FamilyIdentity?
    var expired: () -> Void = {}
    @Environment(\.scenePhase) private var phase
    @State private var agenda: CalendarFeed.Agenda?
    @State private var updated: Date?
    @State private var loading = false
    @State private var failed = false

    var body: some View {
        List {
            Section {
                HStack(spacing: 14) {
                    Image("ParentBirds").resizable().frame(width: 54, height: 54)
                        .clipShape(RoundedRectangle(cornerRadius: 13)).accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(identity == nil ? "Fictional events" : "Family Nest").font(.headline)
                        if let updated, identity != nil {
                            Text("Updated at \(updated, style: .time)").font(.subheadline).foregroundStyle(.secondary)
                        } else {
                            Text(identity == nil ? "No account connected" : "Read-only calendar")
                                .font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                }
                .padding(.vertical, 4)
            } footer: {
                if identity != nil { Text("Read-only · Pull down to refresh.") }
            }
            if loading && agenda == nil {
                ProgressView("Opening calendar…")
            } else if failed {
                Section {
                    Text("Couldn’t refresh the calendar. Check your internet connection or try again later.")
                    Button("Try again") { Task { await refresh() } }
                }
            }
            if let agenda {
                if agenda.incomplete {
                    Label("Some events couldn’t be displayed.", systemImage: "exclamationmark.triangle")
                }
                AgendaRows(events: agenda.events)
            }
        }
        .navigationTitle(identity == nil ? "Sample calendar" : "Family calendar")
        .task { if agenda == nil { await refresh() } }
        .refreshable { await refresh() }
        .onChange(of: phase) { _, current in
            if current == .active, (updated ?? .distantPast).timeIntervalSinceNow < -300 {
                Task { await refresh() }
            }
        }
    }

    private func refresh() async {
        guard !loading else { return }
        guard let identity else {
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
            guard let data = try PhoneSecrets.load(identity.keychainName) else { throw FamilyIdentity.Failure.expired }
            agenda = try await identity.calendar(String(decoding: data, as: UTF8.self))
            updated = .now
        } catch FamilyIdentity.Failure.expired {
            agenda = nil
            expired()
        } catch {
            failed = true
        }
    }
}
#endif

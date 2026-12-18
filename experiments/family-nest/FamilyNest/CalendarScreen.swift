import SwiftUI

struct CalendarScreen: View {
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.dismiss) private var dismiss
    @Binding var seat: LabSeat
    @State private var snapshot: CalendarSnapshot?
    @State private var refreshID: UUID?
    @State private var problem: String?
    @State private var editor: EditorContext?

    private struct EditorContext: Identifiable {
        let id = UUID()
        let seat: LabSeat
        let event: SharedEvent?
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Label {
                        VStack(alignment: .leading, spacing: 3) {
                            Text("Viewing as \(seat.name)").font(.subheadline.weight(.semibold))
                            Text("Fictional data · Simulator lab").font(.caption).foregroundStyle(.secondary)
                        }
                    } icon: {
                        Image(systemName: "person.2").foregroundStyle(.secondary)
                    }
                }

                if let problem {
                    Section {
                        Label(problem, systemImage: "exclamationmark.circle")
                        Button("Try again") { Task { await refresh() } }
                    }
                }

                if let snapshot {
                    if snapshot.incompleteEvents > 0 {
                        Section {
                            Label("Some event history is unavailable.", systemImage: "clock.badge.exclamationmark")
                        }
                    }
                    calendarSections(snapshot)
                } else if problem == nil {
                    ProgressView("Opening calendar…")
                }
            }
            .navigationTitle("Revision lab")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    SeatMenu(seat: $seat)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("New event", systemImage: "plus") {
                        editor = EditorContext(seat: seat, event: nil)
                    }
                    .disabled(snapshot == nil || problem != nil)
                }
            }
            .task(id: seat) {
                snapshot = nil
                problem = nil
                await refresh()
            }
            .refreshable { await refresh() }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active { Task { await refresh() } }
            }
            .sheet(item: $editor) { context in
                EventEditor(event: context.event) { change in
                    let latest = try await FamilyLab.calendar(as: context.seat, change: change)
                    guard seat == context.seat else { return }
                    refreshID = nil
                    snapshot = latest
                    problem = nil
                }
            }
        }
    }

    @ViewBuilder
    private func calendarSections(_ snapshot: CalendarSnapshot) -> some View {
        let conflicts = snapshot.events.filter(\.needsReview).sorted { $0.startDate < $1.startDate }
        if !conflicts.isEmpty {
            Section("Needs review") {
                ForEach(conflicts) { event in
                    Button {
                        editor = EditorContext(seat: seat, event: event)
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(event.versions.compactMap(\.details?.title).first ?? "Canceled event")
                                .foregroundStyle(.primary)
                            Text("\(event.versions.count) versions · Choose which to keep")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
                .disabled(problem != nil)
            }
        }

        Section("Shared calendar") {
            let scheduled = snapshot.events.filter { !$0.needsReview }.sorted { $0.startDate < $1.startDate }
            if scheduled.isEmpty {
                Text("No scheduled events").foregroundStyle(.secondary)
            }
            ForEach(scheduled) { event in
                if let version = event.versions.first, let details = version.details {
                    Button {
                        editor = EditorContext(seat: seat, event: event)
                    } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(details.title).font(.headline).foregroundStyle(.primary)
                            Text(details.startsAt, format: .dateTime.weekday(.wide).month(.abbreviated).day().hour().minute())
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                            Text("Last edited by \(version.author)").font(.caption).foregroundStyle(.secondary)
                        }
                        .padding(.vertical, 4)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
            .disabled(problem != nil)
        }
    }

    private func refresh() async {
        let id = UUID()
        let requestedSeat = seat
        refreshID = id
        defer { if refreshID == id { refreshID = nil } }
        do {
            let latest = try await FamilyLab.calendar(as: requestedSeat)
            guard refreshID == id, seat == requestedSeat, !Task.isCancelled else { return }
            snapshot = latest
            problem = nil
        } catch {
            guard refreshID == id, seat == requestedSeat, !Task.isCancelled else { return }
            problem = error.localizedDescription
        }
    }
}

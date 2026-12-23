#if NEST_PREVIEW
import PDFKit
import SwiftUI

struct TripScreen: View {
    let identity: FamilyIdentity
    let profile: FamilyIdentity.Profile
    let signOut: () -> Void
    @State private var trip: SavedTrip?
    @State private var saved = false
    @State private var passesRemoved = false
    @State private var loading = false
    @State private var problem: String?

    var body: some View {
        List {
            if let trip {
                Section {
                    TripStatus(trip: trip, saved: saved)
                    Button(saved ? "Remove from this device" : "Keep on this device",
                           systemImage: saved ? "trash" : "arrow.down.circle") {
                        do {
                            let vault = TripVault.device(identity)
                            if saved { try vault.clear() }
                            else { try vault.save(trip, token: token()) }
                            saved.toggle()
                            problem = nil
                        } catch { problem = "Couldn’t change the saved copy. Unlock this device and try again." }
                    }
                    .disabled(loading)
                } footer: {
                    Text(saved ? "Pull down to update before leaving coverage. Refreshing won’t extend the session. Signing out removes this copy."
                         : "Save this copy until the session ends. Anyone using your unlocked device could see it.")
                }
            }
            if loading { ProgressView("Updating trip…") }
            if let problem {
                Section {
                    Text(problem)
                    Button("Try again") { Task { await refresh() } }
                }
            }
            if let trip { TripRows(trip: trip) }
        }
        .navigationTitle(trip?.destination ?? "Trip")
        .privacySensitive()
        .task {
            guard trip == nil else { return }
            if let bytes = try? token(),
               let local = try? TripVault.device(identity).load(token: bytes),
               local.account == profile.account, local.expires == profile.expires {
                trip = local
                saved = true
            }
            await refresh()
        }
        .refreshable { await refresh() }
        .alert("QR passes removed", isPresented: $passesRemoved) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(saved ? "The updated itinerary was saved without QR passes. Check your booking before going offline."
                 : "The updated itinerary no longer includes QR passes. Check your booking before going offline.")
        }
    }

    private func token() throws -> Data {
        guard let data = try PhoneSecrets.load(identity.keychainName) else { throw FamilyIdentity.Failure.expired }
        return data
    }

    private func refresh() async {
        guard !loading else { return }
        loading = true
        defer { loading = false }
        do {
            let login = try token()
            let current = try await identity.trip(String(decoding: login, as: UTF8.self), for: profile)
            // Sign-out or a new login may have finished while the request ran.
            guard !Task.isCancelled, try token() == login else { return }
            if saved { try TripVault.device(identity).save(current, token: login) }
            passesRemoved = current.removesPasses(from: trip)
            trip = current
            problem = nil
        } catch FamilyIdentity.Failure.expired, FamilyIdentity.Failure.denied, SavedTrip.Failure.expired {
            if !Task.isCancelled { signOut() }
        } catch {
            guard !Task.isCancelled else { return }
            if let trip {
                problem = trip.passes == nil ? "Couldn’t refresh. Showing the previous itinerary without QR passes."
                    : "Couldn’t refresh. Showing the previous itinerary and QR passes."
            } else {
                problem = "Trip unavailable. Check your connection and try again."
            }
        }
    }
}

struct OfflineTripScreen: View {
    let trip: SavedTrip
    let retry: () -> Void
    let signOut: () -> Void

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Label("Offline · Saved copy", systemImage: "wifi.slash")
                    TripStatus(trip: trip, saved: true)
                    Button("Reconnect", action: retry)
                }
                TripRows(trip: trip)
                Button("Sign out and remove copy", role: .destructive, action: signOut)
            }
            .navigationTitle(trip.destination)
            .privacySensitive()
        }
    }
}

private struct TripStatus: View {
    let trip: SavedTrip
    let saved: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(saved ? "Itinerary saved on this device" : "Itinerary online only",
                  systemImage: saved ? "checkmark.circle.fill" : "network")
                .font(.headline).foregroundStyle(Color.nest)
            if trip.passes != nil {
                Text(saved ? "QR passes saved on this device" : "QR passes online only")
            } else {
                Text("No QR passes included")
            }
            Text("Last sync: \(stamp(trip.syncedAt))")
            Text(saved ? "Offline until \(stamp(trip.expires))" : "Session ends \(stamp(trip.expires))")
        }
        .font(.subheadline)
    }

    private func stamp(_ seconds: TimeInterval) -> String {
        Date(timeIntervalSince1970: seconds).formatted(.dateTime.month().day().hour().minute().timeZone())
    }
}

private struct TripRows: View {
    let trip: SavedTrip

    var body: some View {
        if let passes = trip.passes {
            Section {
                NavigationLink {
                    PassPages(data: passes.pdf)
                } label: {
                    Label("Show QR passes", systemImage: "qrcode").font(.headline).foregroundStyle(Color.nest)
                }
            }
        }
        Section(trip.flights.airline) {
            DisclosureGroup("Flight confirmation & travelers") {
                Text(verbatim: trip.flights.confirmation).font(.body.monospaced().bold()).textSelection(.enabled)
                ForEach(trip.flights.passengers, id: \.self) { Text(verbatim: $0) }
            }
        }
        ForEach(trip.days) { day in
            Section(day.id.isEmpty ? "Other bookings" : dayLabel(day.id)) {
                ForEach(Array(day.entries.enumerated()), id: \.offset) { _, entry in
                    switch entry {
                    case .plan(let plan): planRow(plan)
                    case .flight(let event): flightRow(event)
                    }
                }
            }
        }
    }

    private func dayLabel(_ day: String) -> String {
        guard let date = try? Date(day + "T00:00:00Z", strategy: .iso8601) else { return day }
        var style = Date.FormatStyle().weekday(.wide).month(.wide).day()
        style.timeZone = .gmt
        return date.formatted(style)
    }

    private func planRow(_ plan: SavedTrip.Plan) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            if !plan.time.isEmpty {
                Text(verbatim: "\(plan.time) · \(trip.clock(on: plan.day).label) local time")
                    .font(.subheadline.bold()).foregroundStyle(Color.nest)
            }
            Text(verbatim: plan.title).font(.headline)
            if plan.kind == "Pending" { Text("Details pending").foregroundStyle(.secondary) }
            if !plan.place.isEmpty { Text(verbatim: plan.place).textSelection(.enabled) }
            if !plan.confirmation.isEmpty {
                Text(verbatim: plan.confirmation).font(.body.monospaced().bold()).textSelection(.enabled)
            }
            if !plan.notes.isEmpty { Text(verbatim: plan.notes).font(.subheadline) }
        }
        .padding(.vertical, 5)
    }

    private func flightRow(_ event: SavedTrip.FlightEvent) -> some View {
        let leg = event.leg
        let style = Date.FormatStyle(timeZone: event.zone).month().day().hour().minute().timeZone()
        return VStack(alignment: .leading, spacing: 8) {
            Label("\(event.journey) · \(event.isArrival ? "Arrival" : "Departure")",
                  systemImage: event.isArrival ? "airplane.arrival" : "airplane.departure").font(.headline)
            Text(verbatim: "\(leg.flight) · \(leg.from) → \(leg.to)").font(.subheadline.bold()).foregroundStyle(Color.nest)
            Text(verbatim: "\(event.city) local time · \(event.time.formatted(style))")
            if let note = leg.note { Text(verbatim: note).font(.subheadline) }
        }
        .padding(.vertical, 5)
    }
}

private struct PassPages: View {
    let data: Data
    @State private var document: PDFDocument?
    @State private var index = 0

    var body: some View {
        VStack(spacing: 0) {
            if let document {
                PassPage(document: document, index: index)
                HStack {
                    Button("Previous pass", systemImage: "chevron.left") { index -= 1 }
                        .disabled(index == 0)
                    Spacer()
                    VStack {
                        if let outline = document.outlineRoot, outline.numberOfChildren == document.pageCount,
                           let label = outline.child(at: index)?.label {
                            Text(verbatim: label).font(.headline)
                        }
                        Text("Pass \(index + 1) of \(document.pageCount)").font(.subheadline.monospacedDigit())
                    }
                    .multilineTextAlignment(.center)
                    Spacer()
                    Button("Next pass", systemImage: "chevron.right") { index += 1 }
                        .disabled(index + 1 == document.pageCount)
                }
                .labelStyle(.iconOnly)
                .buttonStyle(.bordered)
                .controlSize(.large)
                .padding()
            }
        }
        .navigationTitle("QR passes")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .tabBar)
        .privacySensitive()
        .task(id: data) {
            index = 0
            document = PDFDocument(data: data)
        }
    }
}

private struct PassPage: UIViewRepresentable {
    let document: PDFDocument
    let index: Int

    func makeUIView(context: Context) -> PDFView {
        let view = PDFView()
        view.displayMode = .singlePage
        view.autoScales = true
        return view
    }
    func updateUIView(_ view: PDFView, context: Context) {
        if view.document !== document { view.document = document }
        guard let page = document.page(at: index), view.currentPage !== page else { return }
        view.go(to: page)
        view.autoScales = true
    }
}
#endif

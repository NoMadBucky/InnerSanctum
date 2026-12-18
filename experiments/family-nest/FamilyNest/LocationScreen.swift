#if DEBUG
import CoreLocation
import SwiftUI

struct LocationScreen: View {
    @Binding var seat: LabSeat
    @Environment(\.scenePhase) private var phase
    @State private var activity: [CheckIn] = []
    @State private var practice = PracticeCheckIns()
    @State private var keys: [String: (key: CheckIn.Key, until: Date)] = [:]
    @State private var reply: CheckIn?
    @State private var busy = false
    @State private var problem: String?
    @State private var latest = UUID()

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(LabSeat.allCases.filter { $0 != seat }) { target in
                        Button("Ask \(target.name)", systemImage: "location.circle") {
                            let id = UUID().uuidString.lowercased()
                            let key = CheckIn.Key()
                            keys[id] = (key, .now.addingTimeInterval(900))
                            send(.init(action: "request", id: id, to: target, publicKey: key.publicKey.rawRepresentation))
                        }
                        .disabled(busy || activity.contains { $0.from == seat && $0.to == target && $0.status == nil })
                    }
                } header: {
                    Text("Request location")
                } footer: {
                    Text("\(FamilyLab.mode) · \(seat.name). They can decline or send one pin. Requests and replies expire after 15 minutes.")
                }
                if let problem {
                    Label(problem, systemImage: "exclamationmark.circle")
                    Button("Refresh") { Task { await update() } }
                }
                Section("Recent requests") {
                    if activity.isEmpty {
                        if busy { ProgressView() }
                        else { Text("No active requests").foregroundStyle(.secondary) }
                    }
                    ForEach(activity) { item in
                        VStack(alignment: .leading, spacing: 8) {
                            let incoming = item.to == seat
                            Text(incoming ? "\(item.from.name) asked for your location" : "You asked \(item.to.name)")
                                .font(.headline)
                            switch item.status {
                            case .declined:
                                Text("Declined")
                            case .shared:
                                if incoming {
                                    Text("One check-in sent")
                                } else if let key = keys[item.id]?.key, let pin = try? item.open(with: key) {
                                    PinDetails(pin: pin)
                                } else {
                                    Text("Only the original requesting session can open this pin.")
                                }
                            case nil:
                                if incoming {
                                    HStack(spacing: 24) {
                                        Button("Check in once") { reply = item }
                                        Button("Decline", role: .destructive) {
                                            send(.init(action: "decline", id: item.id, cid: item.cid))
                                        }
                                    }
                                    .buttonStyle(.borderless)
                                    .disabled(busy)
                                } else {
                                    Text("Waiting for a reply")
                                }
                            }
                            Text("Expires \(item.expiresAt, style: .time)").font(.caption).foregroundStyle(.secondary)
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
            .navigationTitle("Location")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { SeatMenu(seat: $seat).disabled(busy) }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Refresh", systemImage: "arrow.clockwise") { Task { await update() } }.disabled(busy)
                }
            }
            .task(id: seat) {
                activity = []
                await update()
            }
            .onChange(of: phase) { _, value in
                if value == .active, !busy { Task { await update() } }
            }
            .onReceive(Timer.publish(every: 1, on: .main, in: .common).autoconnect()) { now in
                activity.removeAll { $0.expiresAt <= now }
                practice.expire(now)
                keys = keys.filter { $0.value.until > now }
                if let reply, reply.expiresAt <= now { self.reply = nil }
            }
            .refreshable { if !busy { await update() } }
            .sheet(item: $reply) { item in
                PinPreview(item: item) { change in
                    reply = nil
                    send(change)
                }
            }
        }
    }

    private func send(_ change: CheckIn.Change) {
        guard !busy else { return }
        busy = true
        Task { await update(change) }
    }

    private func update(_ change: CheckIn.Change? = nil) async {
        let viewer = seat
        let id = UUID()
        latest = id
        busy = true
        defer { if latest == id { busy = false } }
        do {
            let result: [CheckIn]
            if FamilyLab.onPhone {
                result = try practice.update(as: viewer, change: change)
            } else {
                result = try await FamilyLab.request("checkins", as: viewer, change: change)
            }
            guard latest == id, viewer == seat else { return }
            activity = result.filter { $0.expiresAt > .now && ($0.from == viewer || $0.to == viewer) }
            for item in activity where item.from == viewer {
                keys[item.id]?.until = item.expiresAt
                if item.status == .declined { keys[item.id] = nil }
            }
            problem = nil
        } catch {
            guard latest == id, viewer == seat, !Task.isCancelled else { return }
            problem = error.localizedDescription
        }
    }
}

private struct PinDetails: View {
    let pin: CheckInPin

    var body: some View {
        let digits = pin.approximate ? 2 : 5
        Label(pin.approximate ? "Approximate check-in" : "Check-in", systemImage: "mappin")
        Text("\(pin.latitude, specifier: "%.\(digits)f"), \(pin.longitude, specifier: "%.\(digits)f")")
            .monospacedDigit()
        Text("Captured \(pin.captured, style: .time)").font(.caption).foregroundStyle(.secondary)
    }
}

private struct PinPreview: View {
    let item: CheckIn
    let send: (CheckIn.Change) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var fix = SingleFix()
    @State private var approximate = true
    @State private var problem: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if FamilyLab.onPhone { Text("Practice only. The pin stays on this iPhone.") }
                    Text("Only \(item.from.name) can open this pin, until \(item.expiresAt, style: .time).")
                    Button("Get current location") { fix.locate() }.disabled(fix.waiting)
                    Button("Use sample pin") { fix.sample() }.disabled(fix.waiting)
                    if fix.waiting { ProgressView("Finding one location…") }
                    if let message = fix.message { Text(message) }
                } footer: {
                    Text("A preview stays on this phone until you send it. No live sharing.")
                }
                if let location = fix.location {
                    let pin = CheckInPin(latitude: location.coordinate.latitude, longitude: location.coordinate.longitude,
                                         captured: location.timestamp, approximate: approximate)
                    Section("Preview") {
                        Toggle("Round to about 1 km", isOn: $approximate)
                        PinDetails(pin: pin)
                        Button("Send once to \(item.from.name)") {
                            do { send(try item.share(pin)) }
                            catch { problem = error.localizedDescription }
                        }
                    }
                }
                if let problem { Text(problem) }
            }
            .navigationTitle("One-time check-in")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
        }
    }
}

@Observable @MainActor
private final class SingleFix: NSObject, @preconcurrency CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    var location: CLLocation?
    var waiting = false
    var message: String?

    func sample() {
        message = "Sample pin · San Francisco"
        location = CLLocation(latitude: 37.7694, longitude: -122.4862)
    }

    func locate() {
        location = nil
        message = nil
        waiting = true
        manager.delegate = self
        if manager.authorizationStatus == .notDetermined {
            manager.requestWhenInUseAuthorization()
        } else {
            locationManagerDidChangeAuthorization(manager)
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard waiting else { return }
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways: manager.requestLocation()
        case .notDetermined: break
        default:
            waiting = false
            message = "Location access is off. No check-in sent."
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard waiting else { return }
        waiting = false
        location = locations.last { $0.horizontalAccuracy >= 0 && abs($0.timestamp.timeIntervalSinceNow) < 60 }
        if location == nil { message = "No recent fix. Try again." }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        waiting = false
        message = "Couldn’t get a current fix. Try again or use the sample pin."
    }
}
#endif

#if NEST_PREVIEW
import CoreLocation
import SwiftUI

// Independent of the offline vault and the practice app. The only long
// running operation is an explicitly started, visibly indicated session.
@MainActor @Observable
final class TripLocations: NSObject, @preconcurrency CLLocationManagerDelegate {
    struct Pin: Decodable {
        let person: String
        let lat, lon, at, expires: Double
        let accuracy: Int
        let once: Bool
    }
    struct Request: Decodable {
        struct Answer: Decodable { let person: String }
        let id, person: String
        let sent, expires: Double
        let answers: [Answer]
    }
    struct Check: Decodable {
        let person, message: String
        let expires: Double
    }
    struct Board: Decodable {
        let me: String
        let people: [String]
        var pins: [Pin]
        var checkins: [Check]
        var checkRequest: Request?
        var sharingUntil: Double?
        let now: Double
    }
    struct Chart: Decodable {
        let outline: String
        let roads: [[[Double]]]
    }
    private struct Grant: Decodable { let token: String; let until, now: Double }
    private struct Login {
        let identity: FamilyIdentity
        let profile: FamilyIdentity.Profile
        let token: String

        @MainActor func send(_ input: [String: Any]) async throws -> Data {
            let payload = try JSONSerialization.data(withJSONObject: input)
            return try await identity.locations(token, payload: payload)
        }
    }

    private(set) var board: Board?
    private(set) var chart: Chart?
    private(set) var unavailable = false
    private(set) var rejected = false
    private(set) var status = ""
    private(set) var sending = false
    private(set) var now = Date.now.timeIntervalSince1970
    private(set) var until: Date?
    private var offset = 0.0
    private var generation = UUID()
    private var reading: UUID?
    private var login: Login?
    private var grant: Grant?
    private var manager: CLLocationManager?
    private var once: String?
    private var timer: Task<Void, Never>?
    private var uploading = false
    private var nextUpload = Date.distantPast
    var pending: Bool {
        guard let board, let request = board.checkRequest else { return false }
        return !request.answers.contains { $0.person == board.me }
    }
    var locating: Bool { manager != nil }
    var oneTime: Bool { once != nil }

    private func credential(_ identity: FamilyIdentity, _ profile: FamilyIdentity.Profile) throws -> Login {
        guard profile.expires > Date.now.timeIntervalSince1970,
              let data = try PhoneSecrets.load(identity.keychainName) else { throw FamilyIdentity.Failure.expired }
        return Login(identity: identity, profile: profile, token: String(decoding: data, as: UTF8.self))
    }

    func tick() {
        now = Date.now.timeIntervalSince1970 + offset
        board?.pins.removeAll { $0.expires <= now }
        board?.checkins.removeAll { $0.expires <= now }
        if let request = board?.checkRequest, request.expires <= now { board?.checkRequest = nil }
        if let end = board?.sharingUntil, end <= now { board?.sharingUntil = nil }
        if let once, !uploading, once != board?.checkRequest?.id || !pending || board?.sharingUntil != nil {
            stop("The request changed. One-time pin cancelled.")
        }
        if let until, until <= .now { stop("Sharing ended.") }
    }

    // Requests are checked in the foreground, even on the calendar tab.
    // A pending request never starts Core Location.
    func refresh(_ identity: FamilyIdentity, _ profile: FamilyIdentity.Profile,
                 action: [String: Any] = ["action": "list"]) async {
        let change = action["action"] as? String != "list"
        guard !rejected, !sending, !oneTime, change || reading == nil else { return }
        let id = UUID()
        reading = id
        sending = change
        defer { if reading == id { reading = nil; sending = false } }
        let started = Date.now.timeIntervalSince1970
        do {
            let client = try credential(identity, profile)
            let response = try await client.send(action)
            guard reading == id, !Task.isCancelled else { return }
            let value = try JSONDecoder().decode(Board.self, from: response)
            guard value.me == profile.person else { throw FamilyIdentity.Failure.denied }
            board = value
            offset = value.now - started
            unavailable = false
            if change { status = "Family updated." }
            tick()
        } catch FamilyIdentity.Failure.denied, FamilyIdentity.Failure.expired {
            if reading == id { reset(rejected: true) }
        } catch {
            guard reading == id, !Task.isCancelled else { return }
            unavailable = true
            if change { status = "Couldn’t confirm. Refresh the family check-in before retrying." }
            tick()
        }
    }

    func loadChart(_ identity: FamilyIdentity, _ profile: FamilyIdentity.Profile) async {
        guard chart == nil else { return }
        let session = generation
        if let bytes = try? await credential(identity, profile).send(["action": "chart"]), generation == session {
            chart = try? JSONDecoder().decode(Chart.self, from: bytes)
        }
    }

    func begin(_ identity: FamilyIdentity, _ profile: FamilyIdentity.Profile, request: String? = nil) {
        guard !rejected, !locating, !sending, UIApplication.shared.applicationState == .active else { return }
        if let request {
            guard pending, board?.checkRequest?.id == request, board?.sharingUntil == nil else { return }
        }
        reading = nil
        // Read the unlocked-only Keychain item here. Do not relax its access
        // policy or save a background grant for relaunch after termination.
        do { login = try credential(identity, profile) }
        catch { status = "Unlock this device and sign in again."; return }
        let source = CLLocationManager()
        source.desiredAccuracy = kCLLocationAccuracyHundredMeters
        source.distanceFilter = kCLDistanceFilterNone
        manager = source
        once = request
        until = min(.now.addingTimeInterval(request == nil ? 3600 : 30), Date(timeIntervalSince1970: profile.expires))
        status = "Waiting for a recent position…"
        nextUpload = .distantPast
        source.delegate = self
        if source.authorizationStatus == .notDetermined { source.requestWhenInUseAuthorization() }
        timer = Task { [weak self] in
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(1)) } catch { return }
                self?.tick()
            }
        }
    }

    func locationManagerDidChangeAuthorization(_ source: CLLocationManager) {
        guard manager === source else { return }
        switch source.authorizationStatus {
        case .notDetermined: return
        case .authorizedWhenInUse, .authorizedAlways:
            if once != nil {
                source.requestLocation()
            } else {
                source.pausesLocationUpdatesAutomatically = false
                source.showsBackgroundLocationIndicator = true
                source.allowsBackgroundLocationUpdates = true
                source.startUpdatingLocation()
            }
        default:
            stop("Location access is off. Check in by text or allow access in Settings.")
        }
    }

    func locationManager(_ source: CLLocationManager, didFailWithError error: Error) {
        guard manager === source else { return }
        if (error as? CLError)?.code == .locationUnknown && once == nil {
            status = "Waiting for a fresh fix…"
        } else { stop("Location unavailable. You can check in by text.") }
    }

    func locationManager(_ source: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        tick()
        guard source === manager, !uploading, let client = login, let fix = locations.last,
              Date.now >= nextUpload else { return }
        guard (-15...1).contains(fix.timestamp.timeIntervalSinceNow),
              (0...4920).contains(fix.horizontalAccuracy) else {
            if once != nil { stop("No fresh position. Try again or reply by text.") }
            return
        }
        let coordinate = fix.coordinate
        guard (21.84...22.26).contains(coordinate.latitude), (-159.82 ... -159.27).contains(coordinate.longitude) else {
            stop("Sharing stopped. Pins are limited to the Kauaʻi area.")
            return
        }
        let position: [String: Any] = [
            "lat": (coordinate.latitude * 1000).rounded() / 1000,
            "lon": (coordinate.longitude * 1000).rounded() / 1000,
            "accuracy": Int(ceil((fix.horizontalAccuracy + 80) / 100)) * 100,
            "at": Int(fix.timestamp.timeIntervalSince1970 + offset)
        ]
        uploading = true
        nextUpload = .now.addingTimeInterval(20)
        Task { await publish(position, source: source, client: client) }
    }

    private func publish(_ position: [String: Any], source: CLLocationManager, client: Login) async {
        guard source === manager else { return }
        defer { if source === manager { uploading = false } }
        let person = client.profile.person
        do {
            var input = position
            if let once {
                guard UIApplication.shared.applicationState == .active else { stop("One-time pin cancelled."); return }
                input["action"] = "once"
                input["id"] = once
                input["as"] = person
                let result = try await client.send(input)
                guard source === manager else { return }
                let value = try JSONDecoder().decode(Board.self, from: result)
                guard value.me == person else { throw FamilyIdentity.Failure.denied }
                board = value
                stop("One pin sent. It expires in two minutes.")
                return
            }
            if grant == nil {
                let start = Date.now
                let response = try await client.send(["action": "start", "as": person])
                let issued = try JSONDecoder().decode(Grant.self, from: response)
                guard manager === source else {
                    _ = try? await client.send(["action": "stop", "token": issued.token])
                    return
                }
                grant = issued
                until = min(until ?? start, start.addingTimeInterval(issued.until - issued.now))
            }
            tick()
            guard source === manager, let grant else { return }
            input["action"] = "update"
            input["token"] = grant.token
            _ = try await client.send(input)
            guard source === manager else { return }
            status = "Last pin sent \(Date.now.formatted(date: .omitted, time: .standard))."
            if UIApplication.shared.applicationState == .active { await refresh(client.identity, client.profile) }
        } catch FamilyIdentity.Failure.denied, FamilyIdentity.Failure.expired {
            if source === manager { reset(rejected: true) }
        } catch FamilyIdentity.Failure.conflict {
            if source === manager { stop("This share or request ended. Refresh for the latest.") }
        } catch {
            guard source === manager else { return }
            if once != nil { stop("Couldn’t confirm your pin. Check the request before retrying.") }
            else { status = "Couldn’t send. Retrying with a fresh position." }
        }
    }

    func stop(_ reason: String = "Sharing stopped. The last pin expires within two minutes.") {
        // Ignore a list response captured before Stop. The next foreground
        // poll will confirm whether the server received the revocation.
        if !sending { reading = nil }
        manager?.delegate = nil
        manager?.stopUpdatingLocation()
        manager = nil
        timer?.cancel()
        timer = nil
        uploading = false
        if let grant, let login {
            board?.sharingUntil = nil
            board?.pins.removeAll { $0.person == login.profile.person }
            Task { _ = try? await login.send(["action": "stop", "token": grant.token]) }
        }
        login = nil
        grant = nil
        once = nil
        until = nil
        status = reason
    }

    func reset(rejected: Bool = false) {
        stop("")
        self.rejected = rejected
        generation = UUID()
        reading = nil
        board = nil
        chart = nil
        sending = false
        unavailable = true
        offset = 0
    }
}
#endif

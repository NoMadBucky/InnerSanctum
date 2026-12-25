#if NEST_PREVIEW
import CryptoKit
import Darwin
import Foundation
import PDFKit

/// A confirmed family snapshot. The API deliberately leaves out other members'
/// check-ins, conversation history and conditions that will go stale.
struct SavedTrip: Codable, Sendable {
    struct Plan: Codable, Identifiable, Equatable, Sendable {
        var id: Int
        var version: Int?
        var day, time, kind, title, place, confirmation, notes: String

        var booking: Bool { kind == "Reservation" || kind == "Pending" }

        func valid(in trip: SavedTrip) -> Bool { valid(on: trip.dates) }

        func valid(on days: [String]) -> Bool {
            let dayOK = day.isEmpty ? booking && time.isEmpty : days.contains(day)
            return dayOK && (time.isEmpty || time.wholeMatch(of: /(?:[01][0-9]|2[0-3]):[0-5][0-9]/) != nil)
                && (booking || ((kind == "Plan" || kind == "Meetup") && confirmation.isEmpty))
                && !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && title.utf16.count <= 100
                && place.utf16.count <= 200 && confirmation.utf16.count <= 80 && notes.utf16.count <= 1500
        }
    }
    struct Airport: Codable, Sendable {
        let city, zone: String
    }
    struct DayZone: Codable, Sendable {
        let label, zone: String
    }
    struct Flights: Codable, Sendable {
        struct Journey: Codable, Sendable {
            struct Leg: Codable, Sendable {
                let flight, from, to, departs, arrives: String
                let note: String?
            }
            let label: String
            let legs: [Leg]
        }
        let airline, confirmation: String
        let passengers: [String]
        let journeys: [Journey]
    }
    struct Passes: Codable, Sendable {
        let id: Int
        let pdf: Data
    }

    let account: UUID
    // Older snapshots can still be viewed, but have no authority to queue writes.
    let person, role, tripID, documentRevision: String?
    let expires: TimeInterval
    var syncedAt: TimeInterval
    let destination, zone, start, through: String
    let region: String?
    let dayZones: [String: DayZone]?
    let airports: [String: Airport]
    let flights: Flights
    var plans: [Plan]
    var passes: Passes?

    enum Failure: Error { case invalid, expired }

    static func decode(_ data: Data, now: Date = .now) throws -> SavedTrip {
        guard data.count <= 16 * 1024 * 1024 else { throw Failure.invalid }
        let value = try JSONDecoder().decode(Self.self, from: data)
        guard value.expires > now.timeIntervalSince1970 else { throw Failure.expired }
        let dates = value.dates
        guard value.syncedAt < value.expires, value.expires - value.syncedAt <= 12 * 3600,
              value.syncedAt <= now.timeIntervalSince1970 + 300,
              TimeZone(identifier: value.zone) != nil, !dates.isEmpty,
              (value.dayZones ?? [:]).allSatisfy({ day, clock in
                  day >= value.start && day <= value.through && TimeZone(identifier: clock.zone) != nil
              }),
              Set(value.plans.map(\.id)).count == value.plans.count else { throw Failure.invalid }
        if let id = value.tripID {
            guard UUID(uuidString: id) != nil, value.person?.isEmpty == false,
                  value.role == "member" || value.role == "admin",
                  value.plans.allSatisfy({ $0.id > 0 && ($0.version ?? 0) > 0 && $0.valid(on: dates) })
            else { throw Failure.invalid }
        }
        for journey in value.flights.journeys {
            guard !journey.legs.isEmpty else { throw Failure.invalid }
            for leg in journey.legs {
                for (code, instant) in [(leg.from, leg.departs), (leg.to, leg.arrives)] {
                    guard let airport = value.airports[code], TimeZone(identifier: airport.zone) != nil,
                          let _ = try? Date(instant, strategy: .iso8601) else { throw Failure.invalid }
                }
            }
        }
        if let passes = value.passes {
            guard value.plans.contains(where: { $0.id == passes.id && $0.kind == "Reservation" }),
                  passes.pdf.count <= 8 * 1024 * 1024, passes.pdf.starts(with: Data("%PDF-".utf8)),
                  let document = PDFDocument(data: passes.pdf), !document.isLocked,
                  document.pageCount > 0 else { throw Failure.invalid }
        }
        return value
    }

    func clock(on day: String) -> DayZone {
        dayZones?[day] ?? DayZone(label: region ?? destination, zone: zone)
    }

    var dates: [String] {
        guard let first = try? Date(start + "T00:00:00Z", strategy: .iso8601),
              let last = try? Date(through + "T00:00:00Z", strategy: .iso8601),
              (0...90 * 86400).contains(last.timeIntervalSince(first)) else { return [] }
        let format = Date.ISO8601FormatStyle(timeZone: .gmt).year().month().day()
        return (0...Int(last.timeIntervalSince(first) / 86400)).map {
            first.addingTimeInterval(Double($0 * 86400)).ISO8601Format(format)
        }
    }

    func changesPasses(from previous: SavedTrip?) -> Bool {
        guard let previous else { return false }
        if passes?.id != previous.passes?.id { return true }
        return documentRevision != previous.documentRevision && passes?.pdf != previous.passes?.pdf
    }

    struct FlightEvent {
        let journey: String
        let leg: Flights.Journey.Leg
        let isArrival: Bool
        let city: String
        let zone: TimeZone
        let time: Date
    }
    enum Entry {
        case plan(Plan)
        case flight(FlightEvent)
    }
    struct Day: Identifiable {
        let id: String
        let entries: [Entry]
        let times: [Date]
    }

    struct Next {
        let day: String
        let index: Int
        let entry: Entry
        let at: Date
    }

    static func next(in days: [Day], now: Date, excluding: Set<Int> = []) -> Next? {
        let minute = floor(now.timeIntervalSince1970 / 60) * 60
        var best: Next?
        for day in days where !day.id.isEmpty {
            for (index, entry) in day.entries.enumerated() {
                let at = day.times[index]
                guard at != .distantFuture else { continue }
                let candidate = Next(day: day.id, index: index, entry: entry, at: at)
                switch entry {
                case .plan(let plan):
                    guard !excluding.contains(plan.id), plan.kind != "Pending",
                          at.timeIntervalSince1970 >= minute, at < (best?.at ?? .distantFuture) else { continue }
                case .flight(let flight):
                    if flight.isArrival {
                        if at > now, let departure = try? Date(flight.leg.departs, strategy: .iso8601),
                           departure < now { return candidate }
                        continue
                    }
                    guard at >= now, at <= (best?.at ?? .distantFuture) else { continue }
                }
                best = candidate
            }
        }
        return best
    }

    // Follow the departure airport until touchdown, then the connection's
    // clock. A phone left on its home time zone should show the same day.
    func travelDay(_ now: Date) -> String {
        let legs = flights.journeys.flatMap(\.legs)
        var clock = zone
        if let first = legs.first, let takeoff = try? Date(first.departs, strategy: .iso8601), now < takeoff {
            clock = airports[first.from]?.zone ?? zone
        } else if let last = legs.last, let arrival = try? Date(last.arrives, strategy: .iso8601), now >= arrival {
            clock = airports[last.to]?.zone ?? zone
        } else {
            for journey in flights.journeys {
                guard let first = journey.legs.first, let start = try? Date(first.departs, strategy: .iso8601),
                      now >= start else { continue }
                if let leg = journey.legs.first(where: { (try? Date($0.arrives, strategy: .iso8601)) ?? .distantPast > now }) {
                    clock = airports[leg.from]?.zone ?? zone
                    break
                }
            }
        }
        let today = now.ISO8601Format(.init(timeZone: TimeZone(identifier: clock) ?? .gmt).year().month().day())
        return min(max(today, start), through)
    }
    var days: [Day] {
        // Group each takeoff and landing by its airport's date. Compare
        // instants within a day, since plans may use a different clock.
        let local = DateFormatter()
        local.locale = Locale(identifier: "en_US_POSIX")
        local.dateFormat = "yyyy-MM-dd'T'HH:mm"
        var items: [(day: String, time: Date, entry: Entry)] = plans.map { plan in
            local.timeZone = TimeZone(identifier: clock(on: plan.day).zone)
            let time = plan.time.isEmpty ? nil : local.date(from: "\(plan.day)T\(plan.time)")
            return (plan.day, time ?? .distantFuture, .plan(plan))
        }
        for journey in flights.journeys {
            for leg in journey.legs {
                for (code, instant, arrival) in [(leg.from, leg.departs, false), (leg.to, leg.arrives, true)] {
                    guard let airport = airports[code], let zone = TimeZone(identifier: airport.zone),
                          let time = try? Date(instant, strategy: .iso8601) else { continue }
                    let day = time.ISO8601Format(.init(timeZone: zone).year().month().day())
                    let event = FlightEvent(journey: journey.label, leg: leg, isArrival: arrival,
                                            city: airport.city, zone: zone, time: time)
                    items.append((day, time, .flight(event)))
                }
            }
        }
        let groups = Dictionary(grouping: items, by: \.day)
        return groups.keys.sorted { !$0.isEmpty && ($1.isEmpty || $0 < $1) }.map { key in
            let rows = (groups[key] ?? []).sorted { $0.time < $1.time }
            return Day(id: key, entries: rows.map(\.entry), times: rows.map(\.time))
        }
    }
}

/// The read cache is bound to a session. Pending work has its own device
/// key per verified account and trip, so expiry can lock it without losing it.
struct TripVault {
    let folder: URL
    let readKey: () throws -> Data?
    let writeKey: (Data) throws -> Void
    let removeKey: () throws -> Void
    #if os(iOS)
    static func device(_ identity: FamilyIdentity, work: String? = nil) -> Self {
        let key = "offline-trip/\(identity.keychainName)" + (work.map { "/work/\($0)" } ?? "")
        var path = work == nil ? "OfflineTrip" : "TripWork/" + SHA256.hash(data: Data(key.utf8))
            .map { String(format: "%02x", $0) }.joined()
        #if DEBUG && targetEnvironment(simulator)
        if TripRehearsal.enabled { path = "TripSamples/\(TripRehearsal.id.uuidString)/" + path }
        #endif
        return Self(folder: URL.applicationSupportDirectory.appending(path: path, directoryHint: .isDirectory),
                    readKey: { try PhoneSecrets.load(key) },
                    writeKey: { try PhoneSecrets.save($0, as: key) },
                    removeKey: { try PhoneSecrets.remove(key) })
    }

    @concurrent static func openDeviceCopy(_ identity: FamilyIdentity, token: Data) async throws -> SavedTrip? {
        try device(identity).load(token: token)
    }
    #endif

    func save(_ trip: SavedTrip, token: Data) throws {
        guard !token.isEmpty, trip.expires > Date.now.timeIntervalSince1970 else { throw SavedTrip.Failure.expired }
        try write(JSONEncoder().encode(trip), name: "trip", binding: token)
    }

    func load(token: Data, now: Date = .now) throws -> SavedTrip? {
        guard !token.isEmpty, let data = try read(name: "trip", binding: token) else { return nil }
        return try SavedTrip.decode(data, now: now)
    }

    private func file(_ name: String) -> URL { folder.appending(path: "\(name).sealed") }

    private func context(_ name: String, _ binding: Data) -> Data {
        // Preserve the original trip.sealed format. Other files also bind
        // the filename so they cannot be exchanged within the same store.
        name == "trip" ? binding : binding + Data("/\(name)".utf8)
    }

    /// The Keychain closures remain with their owner. A single file handle
    /// can perform bulk encryption and file I/O away from the main actor.
    struct ProtectedFile: Sendable {
        let url: URL
        let key: SymmetricKey
        let context: Data

        func read() throws -> Data {
            let box = try AES.GCM.SealedBox(combined: Data(contentsOf: url))
            return try AES.GCM.open(box, using: key, authenticating: context)
        }

        func write(_ data: Data) throws {
            let box = try AES.GCM.seal(data, using: key, authenticating: context)
            guard let sealed = box.combined else { throw SavedTrip.Failure.invalid }
            #if os(iOS)
            try sealed.write(to: url, options: [.atomic, .completeFileProtection])
            #else
            try sealed.write(to: url, options: .atomic)
            #endif
        }

        @concurrent func readMedia() async throws -> Data {
            do { return try read() }
            catch is CryptoKitError {
                // A damaged file needs review. Retrying it on every network
                // change would block the family’s other uploads indefinitely.
                throw CocoaError(.fileReadCorruptFile)
            }
        }
        // Finish bulk writes on the owner actor only after rechecking the
        // login. Media is already binary; no base64 or JSON copy is needed.
        @concurrent func stage<T: Encodable & Sendable>(_ value: T) async throws -> URL {
            let scratch = url.deletingLastPathComponent().appending(path: "\(UUID().uuidString).staged")
            let output = ProtectedFile(url: scratch, key: key, context: context)
            try Task.checkCancellation()
            try output.write((value as? Data) ?? JSONEncoder().encode(value))
            return scratch
        }

        func install(_ staged: URL) throws {
            guard rename(staged.path, url.path) == 0 else { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
        }
    }

    func writer(_ name: String, binding: Data) throws -> ProtectedFile {
        var directory = folder
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try directory.setResourceValues(values)
        let key: SymmetricKey
        if let bytes = try readKey() {
            key = SymmetricKey(data: bytes)
        } else {
            guard !FileManager.default.fileExists(atPath: file(name).path) else { throw SavedTrip.Failure.invalid }
            key = SymmetricKey(size: .bits256)
            try writeKey(key.withUnsafeBytes { Data($0) })
        }
        return ProtectedFile(url: file(name), key: key, context: context(name, binding))
    }

    func reader(_ name: String, binding: Data) throws -> ProtectedFile? {
        let url = file(name)
        guard FileManager.default.fileExists(atPath: url.path) else { return nil }
        guard let bytes = try readKey() else { throw SavedTrip.Failure.invalid }
        return ProtectedFile(url: url, key: SymmetricKey(data: bytes), context: context(name, binding))
    }

    func write(_ data: Data, name: String, binding: Data) throws {
        try writer(name, binding: binding).write(data)
    }

    func read(name: String, binding: Data) throws -> Data? {
        try reader(name, binding: binding)?.read()
    }

    func remove(_ name: String) throws {
        if FileManager.default.fileExists(atPath: file(name).path) { try FileManager.default.removeItem(at: file(name)) }
    }

    func clear() throws {
        try removeKey()
        if FileManager.default.fileExists(atPath: folder.path) { try FileManager.default.removeItem(at: folder) }
    }
}
#endif

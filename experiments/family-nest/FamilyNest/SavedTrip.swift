#if NEST_PREVIEW
import CryptoKit
import Foundation
import PDFKit

/// An immutable download. The API deliberately leaves out other members'
/// check-ins, conversation history and conditions that will go stale.
struct SavedTrip: Codable, Sendable {
    struct Plan: Codable, Identifiable, Sendable {
        let id: Int
        let day, time, kind, title, place, confirmation, notes: String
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
    let expires, syncedAt: TimeInterval
    let destination, zone, start, through: String
    let region: String?
    let dayZones: [String: DayZone]?
    let airports: [String: Airport]
    let flights: Flights
    let plans: [Plan]
    let passes: Passes?

    enum Failure: Error { case invalid, expired }

    static func decode(_ data: Data, now: Date = .now) throws -> SavedTrip {
        guard data.count <= 16 * 1024 * 1024 else { throw Failure.invalid }
        let value = try JSONDecoder().decode(Self.self, from: data)
        guard value.expires > now.timeIntervalSince1970 else { throw Failure.expired }
        guard value.syncedAt < value.expires, value.expires - value.syncedAt <= 12 * 3600,
              value.syncedAt <= now.timeIntervalSince1970 + 300,
              TimeZone(identifier: value.zone) != nil, value.start <= value.through,
              (value.dayZones ?? [:]).allSatisfy({ day, clock in
                  day >= value.start && day <= value.through && TimeZone(identifier: clock.zone) != nil
              }),
              Set(value.plans.map(\.id)).count == value.plans.count else { throw Failure.invalid }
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

    func removesPasses(from previous: SavedTrip?) -> Bool {
        previous?.passes != nil && passes == nil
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
        return groups.keys.sorted().map { key in
            Day(id: key, entries: (groups[key] ?? []).sorted { $0.time < $1.time }.map(\.entry))
        }
    }
}

/// Store a single consented snapshot in Application Support. The key is
/// device-only. Associated data also binds the file to this exact login.
struct TripVault {
    let folder: URL
    let readKey: () throws -> Data?
    let writeKey: (Data) throws -> Void
    let removeKey: () throws -> Void
    private var file: URL { folder.appending(path: "trip.sealed") }

    #if os(iOS)
    static func device(_ identity: FamilyIdentity) -> Self {
        let key = "offline-trip/\(identity.keychainName)"
        return Self(folder: URL.applicationSupportDirectory.appending(path: "OfflineTrip", directoryHint: .isDirectory),
                    readKey: { try PhoneSecrets.load(key) },
                    writeKey: { try PhoneSecrets.save($0, as: key) },
                    removeKey: { try PhoneSecrets.remove(key) })
    }
    #endif

    func save(_ trip: SavedTrip, token: Data) throws {
        guard !token.isEmpty, trip.expires > Date.now.timeIntervalSince1970 else { throw SavedTrip.Failure.expired }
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
            key = SymmetricKey(size: .bits256)
            try writeKey(key.withUnsafeBytes { Data($0) })
        }
        let data = try JSONEncoder().encode(trip)
        let box = try AES.GCM.seal(data, using: key, authenticating: token)
        guard let sealed = box.combined else { throw SavedTrip.Failure.invalid }
        #if os(iOS)
        try sealed.write(to: file, options: [.atomic, .completeFileProtection])
        #else
        // macOS test directories do not support iOS file protection classes.
        try sealed.write(to: file, options: .atomic)
        #endif
    }

    func load(token: Data, now: Date = .now) throws -> SavedTrip? {
        guard !token.isEmpty, let bytes = try readKey(), FileManager.default.fileExists(atPath: file.path) else { return nil }
        let box = try AES.GCM.SealedBox(combined: Data(contentsOf: file))
        let data = try AES.GCM.open(box, using: SymmetricKey(data: bytes), authenticating: token)
        return try SavedTrip.decode(data, now: now)
    }

    func clear() throws {
        try removeKey()
        if FileManager.default.fileExists(atPath: file.path) { try FileManager.default.removeItem(at: file) }
    }
}
#endif

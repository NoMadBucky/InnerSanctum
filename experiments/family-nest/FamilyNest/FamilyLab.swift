import Foundation

enum LabSeat: String, CaseIterable, Identifiable, Codable {
    case natalie, evan, alex

    var id: String { rawValue }
    var name: String { rawValue.capitalized }
    var handle: String { "\(id)blonien.lounge.fyi" }
}

struct CalendarSnapshot: Decodable {
    let events: [SharedEvent]
    let incompleteEvents: Int
}

struct SharedEvent: Decodable, Identifiable {
    let id: String
    let versions: [EventVersion]

    var needsReview: Bool { versions.count > 1 }
    var startDate: Date { versions.compactMap(\.details?.startsAt).min() ?? .distantFuture }
}

struct EventReference: Codable {
    let uri: String
    let cid: String
}

struct EventVersion: Decodable, Identifiable {
    let ref: EventReference
    let author: String
    let details: EventDetails?

    var id: String { ref.uri }
}

struct EventDetails: Codable {
    var title: String
    var startsAt: Date
    var endsAt: Date
}

struct CalendarChange: Encodable {
    let id = UUID().uuidString.lowercased()
    let eventId: String?
    let parents: [EventReference]
    let details: EventDetails?

    init(event: SharedEvent?, details: EventDetails?) {
        eventId = event?.id
        parents = event?.versions.map(\.ref) ?? []
        self.details = details
    }
}

enum FamilyLab {
    #if targetEnvironment(simulator)
    static let onPhone = ProcessInfo.processInfo.arguments.contains("-practice")
    #else
    static let onPhone = true
    #endif
    static var mode: String { onPhone ? "Practice on this iPhone" : "Simulator lab" }

    private struct ServerError: Decodable { let message: String }

    struct Failure: LocalizedError {
        let message: String
        var rejected = false
        var errorDescription: String? { message }
    }

    static func calendar(as seat: LabSeat, change: CalendarChange? = nil) async throws -> CalendarSnapshot {
        try await request("calendar", as: seat, change: change)
    }

    static func request<Result: Decodable>(_ path: String, as seat: LabSeat,
                                           change: (any Encodable)? = nil) async throws -> Result {
        #if DEBUG && targetEnvironment(simulator)
        let url = URL(string: "http://127.0.0.1:4781/\(path)?as=\(seat.rawValue)")!
        var request = URLRequest(url: url, timeoutInterval: 20)
        if let change {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            let encoder = JSONEncoder()
            encoder.dateEncodingStrategy = .iso8601
            request.httpBody = try encoder.encode(change)
        }

        let (data, response): (Data, URLResponse)
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch let error as URLError where error.code != .cancelled {
            throw Failure(message: "Start the Family Nest lab on your Mac, then try again.")
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200 else {
            let message = try? JSONDecoder().decode(ServerError.self, from: data).message
            throw Failure(message: message ?? "The lab didn't confirm the request. Try again.",
                          rejected: (400..<500).contains(status))
        }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return try decoder.decode(Result.self, from: data)
        #else
        throw Failure(message: "The family lab runs in the iPhone Simulator with a Debug build.")
        #endif
    }
}

import Foundation

// Authentication, calendar tokens and private subscription URLs must not
// follow redirects or leave credentials in a shared URLSession.
final class PrivateHTTP: NSObject, URLSessionTaskDelegate {
    static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.timeoutIntervalForResource = 40
        return URLSession(configuration: config, delegate: PrivateHTTP(), delegateQueue: nil)
    }()

    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

struct FamilyIdentity: Sendable {
    struct Profile: Decodable, Sendable {
        let account: UUID
        let person: String
        let did: String?
        let expires: TimeInterval
    }

    struct Attempt: Sendable {
        let flow: GoogleOAuth.Authorization
        fileprivate let id: String
    }

    enum Failure: Error { case expired, denied, unavailable, conflict, invalid }
    #if NEST_PREVIEW
    enum AlbumFailure: Error { case removed, tooLarge, format, full, busy }
    #endif

    let clientID: String
    private let origin: URL
    private let load: @Sendable (URLRequest) async throws -> Data
    var keychainName: String { "family-session/\(origin.absoluteString)/\(clientID)" }

    init?(clientID: String, origin: String,
          load: @escaping @Sendable (URLRequest) async throws -> Data = fetch) {
        guard GoogleOAuth.Authorization.validClientID(clientID),
              let parts = URLComponents(string: origin, encodingInvalidCharacters: false),
              let host = parts.host, !host.isEmpty, parts.user == nil, parts.password == nil,
              parts.query == nil, parts.fragment == nil, parts.path.isEmpty || parts.path == "/",
              let url = parts.url else { return nil }
        #if DEBUG && targetEnvironment(simulator)
        guard parts.scheme == "https" || origin == "http://127.0.0.1:4782" else { return nil }
        #else
        guard parts.scheme == "https" else { return nil }
        #endif
        self.clientID = clientID
        self.origin = url
        self.load = load
    }

    func begin() async throws -> Attempt {
        struct Challenge: Decodable { let attempt, nonce: String }
        let data = try await post("google/begin")
        let challenge = try JSONDecoder().decode(Challenge.self, from: data)
        guard !challenge.attempt.isEmpty, !challenge.nonce.isEmpty,
              let flow = GoogleOAuth.Authorization(clientID: clientID, purpose: .identity(nonce: challenge.nonce))
        else { throw Failure.unavailable }
        return Attempt(flow: flow, id: challenge.attempt)
    }

    func finish(_ attempt: Attempt, callback: URL) async throws -> (Profile, String) {
        struct GoogleResponse: Decodable { let id_token: String }
        struct Grant: Decodable { let token: String }
        let exchange = try attempt.flow.exchange(callback)
        let google = try JSONDecoder().decode(GoogleResponse.self, from: await load(exchange))
        // Never send Google access/refresh tokens, an email, DID or seat.
        let data = try await post("google/finish", body: ["attempt": attempt.id, "idToken": google.id_token])
        let token = try JSONDecoder().decode(Grant.self, from: data).token
        guard token.range(of: #"^[A-Za-z0-9_-]{43}$"#, options: .regularExpression) != nil else {
            throw Failure.unavailable
        }
        return (try profile(from: data), token)
    }

    func resume(_ token: String) async throws -> Profile {
        try profile(from: await post("session", token: token))
    }

    func calendar(_ token: String, zone: TimeZone = .current) async throws -> CalendarFeed.Agenda {
        let data = try await post("calendar", body: ["zone": zone.identifier], token: token)
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .secondsSince1970
        return try decoder.decode(CalendarFeed.Agenda.self, from: data)
    }

    #if NEST_PREVIEW
    func trip(_ token: String, for profile: Profile) async throws -> SavedTrip {
        let data = try await post("trip", token: token)
        let trip = try SavedTrip.decode(data)
        guard trip.account == profile.account, trip.expires == profile.expires,
              trip.person == nil || trip.person == profile.person else { throw Failure.denied }
        return trip
    }

    func plans(_ token: String, payload: Data) async throws -> Data {
        try await post("plans", token: token, payload: payload)
    }

    func chat(_ token: String, payload: Data) async throws -> Data {
        try await post("chat", token: token, payload: payload)
    }

    func locations(_ token: String, payload: Data) async throws -> Data {
        try await post("locations", token: token, payload: payload)
    }

    func album(_ token: String, payload: Data) async throws -> Data {
        try await post("album", token: token, payload: payload)
    }
    #endif

    func signOut(_ token: String) async throws {
        _ = try await post("sign-out", token: token)
    }

    private func profile(from data: Data) throws -> Profile {
        let person = try JSONDecoder().decode(Profile.self, from: data)
        guard person.expires > Date.now.timeIntervalSince1970 else { throw Failure.expired }
        return person
    }

    private func post(_ route: String, body: [String: String] = [:], token: String? = nil, payload: Data? = nil) async throws -> Data {
        var request = URLRequest(url: origin.appending(path: "v1/\(route)"))
        request.httpMethod = "POST"
        #if NEST_PREVIEW
        if route == "session" { request.timeoutInterval = 7 }
        if ["locations", "plans", "chat"].contains(route) { request.timeoutInterval = 10 }
        #endif
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        request.httpBody = try payload ?? JSONEncoder().encode(body)
        return try await load(request)
    }

    static func fetch(_ request: URLRequest) async throws -> Data {
        let (data, response) = try await PrivateHTTP.session.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode
        #if NEST_PREVIEW
        if request.url?.path == "/v1/album" {
            switch status {
            case 404: throw AlbumFailure.removed
            case 413: throw AlbumFailure.tooLarge
            case 415: throw AlbumFailure.format
            case 429: throw AlbumFailure.busy
            case 507: throw AlbumFailure.full
            default: break
            }
        }
        #endif
        switch status {
        case 200: return data
        case 400: throw Failure.invalid
        case 401: throw Failure.expired
        case 403: throw Failure.denied
        case 409: throw Failure.conflict
        default: throw Failure.unavailable
        }
    }
}

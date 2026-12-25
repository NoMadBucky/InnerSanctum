import CryptoKit
import Foundation

struct AgendaEvent: Identifiable, Codable, Sendable {
    let id: String
    let title: String
    let start: Date
    let end: Date
    let allDay: Bool

    var timing: String { timing(in: .current) }

    func timing(in zone: TimeZone) -> String {
        var calendar = Calendar.current
        calendar.timeZone = zone
        let date = Date.FormatStyle(date: .abbreviated, time: .omitted, timeZone: zone)
        let time = Date.FormatStyle(date: .omitted, time: .shortened, timeZone: zone)
        if allDay {
            let last = calendar.date(byAdding: .day, value: -1, to: end) ?? start
            if last <= start { return "All day" }
            return "All day · through \(last.formatted(date))"
        }
        let finish = calendar.isDate(start, inSameDayAs: end) ? time :
            Date.FormatStyle(date: .abbreviated, time: .shortened, timeZone: zone)
        return start.formatted(time) + " – " + end.formatted(finish)
    }
}

// Share PKCE and browser validation, never the grants. Only an identity
// request carries a server nonce, and only the calendar gets calendar access.
enum GoogleOAuth {
    struct Authorization {
        enum Purpose {
            case identity(nonce: String)
            case calendar
        }

        let clientID: String
        let scheme: String
        private let purpose: Purpose
        private let state = UUID().uuidString
        private let verifier = SymmetricKey(size: .bits256).withUnsafeBytes { Data($0).base64URL }
        private var redirect: String { "\(scheme):/oauth2redirect/google" }

        static func validClientID(_ value: String) -> Bool {
            value.range(of: #"^[a-zA-Z0-9-]+\.apps\.googleusercontent\.com$"#, options: .regularExpression) != nil
        }

        init?(clientID: String, purpose: Purpose) {
            guard Self.validClientID(clientID) else { return nil }
            self.clientID = clientID
            self.purpose = purpose
            scheme = clientID.split(separator: ".").reversed().joined(separator: ".")
        }

        var signIn: URL {
            var url = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
            url.queryItems = [
                .init(name: "client_id", value: clientID), .init(name: "redirect_uri", value: redirect),
                .init(name: "response_type", value: "code"),
                .init(name: "state", value: state), .init(name: "code_challenge_method", value: "S256"),
                .init(name: "code_challenge", value: Data(SHA256.hash(data: Data(verifier.utf8))).base64URL),
            ]
            switch purpose {
            case .identity(let nonce):
                url.queryItems! += [.init(name: "scope", value: "openid email"),
                                    .init(name: "nonce", value: nonce),
                                    .init(name: "prompt", value: "select_account")]
            case .calendar:
                url.queryItems!.append(.init(name: "scope", value: GoogleCalendar.scope))
            }
            return url.url!
        }

        func exchange(_ callback: URL) throws -> URLRequest {
            guard let url = URLComponents(url: callback, resolvingAgainstBaseURL: false),
                  url.scheme == scheme, url.host == nil, url.path == "/oauth2redirect/google",
                  url.fragment == nil, let items = url.queryItems,
                  !items.contains(where: { $0.name == "error" }),
                  items.filter({ $0.name == "state" }).map(\.value) == [state],
                  items.filter({ $0.name == "code" }).count == 1,
                  let code = items.first(where: { $0.name == "code" })?.value, !code.isEmpty else {
                throw GoogleCalendar.Problem.authorization
            }
            var body = URLComponents()
            body.queryItems = [
                .init(name: "code", value: code), .init(name: "client_id", value: clientID),
                .init(name: "code_verifier", value: verifier), .init(name: "redirect_uri", value: redirect),
                .init(name: "grant_type", value: "authorization_code"),
            ]
            var request = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
            request.httpMethod = "POST"
            request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
            request.httpBody = body.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B").data(using: .utf8)
            return request
        }
    }
}

enum GoogleCalendar {
    static let scope = "https://www.googleapis.com/auth/calendar.events.readonly"

    enum Problem: Error {
        case authorization, calendar, invalidResponse
    }

    static func accessToken(_ request: URLRequest) async throws -> String {
        struct Token: Decodable {
            let access_token: String
            let scope: String
        }
        let token = try JSONDecoder().decode(Token.self, from: await fetch(request))
        guard token.scope == scope, !token.access_token.isEmpty else { throw Problem.authorization }
        return token.access_token
    }

    private struct Page: Decodable {
        let nextPageToken: String?
        let items: [Item]

        struct Item: Decodable {
            let id: String
            let status: String?
            let summary: String?
            let start: Moment?
            let end: Moment?

            func event() throws -> AgendaEvent? {
                if status == "cancelled" { return nil }
                guard let start, let end, let first = start.value, let last = end.value, last > first,
                      (start.date != nil) == (end.date != nil) else { throw Problem.invalidResponse }
                let name = summary?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                return AgendaEvent(id: id, title: name.isEmpty ? "Busy" : name, start: first, end: last,
                                   allDay: start.date != nil)
            }
        }

        struct Moment: Decodable {
            let date: String?
            let dateTime: String?

            var value: Date? {
                if let dateTime {
                    return (try? Date(dateTime, strategy: .iso8601)) ??
                        (try? Date(dateTime, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
                }
                guard let date else { return nil }
                // All-day values are local Gregorian dates; parsing them as UTC shifts the day.
                return try? Date(date, strategy: Date.ISO8601FormatStyle(timeZone: .current).year().month().day())
            }
        }
    }

    static func events(calendarID: String, token: String, now: Date = .now,
                       load: @Sendable (URLRequest) async throws -> Data = fetch) async throws -> [AgendaEvent] {
        guard !calendarID.isEmpty, calendarID != ".", calendarID != "..",
              let id = calendarID.addingPercentEncoding(withAllowedCharacters: .alphanumerics) else {
            throw Problem.calendar
        }
        let today = Calendar.current.startOfDay(for: now)
        let limit = Calendar.current.date(byAdding: .day, value: 30, to: today)!
        var events: [AgendaEvent] = []
        var cursor: String?
        var seen = Set<String>()
        repeat {
            var url = URLComponents(string: "https://www.googleapis.com/calendar/v3/calendars/\(id)/events")!
            url.queryItems = [
                .init(name: "timeMin", value: today.ISO8601Format()), .init(name: "timeMax", value: limit.ISO8601Format()),
                .init(name: "singleEvents", value: "true"), .init(name: "orderBy", value: "startTime"),
                .init(name: "fields", value: "nextPageToken,items(id,status,summary,start,end)"),
            ]
            if let cursor {
                guard seen.insert(cursor).inserted else { throw Problem.invalidResponse }
                url.queryItems?.append(.init(name: "pageToken", value: cursor))
            }
            var request = URLRequest(url: url.url!)
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            let page = try JSONDecoder().decode(Page.self, from: await load(request))
            events += try page.items.compactMap { try $0.event() }
            cursor = page.nextPageToken
        } while cursor != nil
        return events.sorted { $0.start < $1.start }
    }

    private static func fetch(_ request: URLRequest) async throws -> Data {
        let (data, response) = try await PrivateHTTP.session.data(for: request)
        switch (response as? HTTPURLResponse)?.statusCode {
        case 200: return data
        case 401: throw Problem.authorization
        default: throw Problem.calendar
        }
    }
}

private extension Data {
    var base64URL: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

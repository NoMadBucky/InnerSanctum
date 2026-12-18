import CryptoKit
import Foundation

// A standalone macOS exercise of the phone's wire formats and privacy boundaries.
@main
enum Offline {
    static func main() async throws {
        try await identity()
        try await calendar()
        try subscription()
        try recovery()
        try checkIn()
    }

    static func subscription() throws {
        let example = "https://calendar.google.com/calendar/ical/demo%40example.test/private-" +
            String(repeating: "a", count: 32) + "/basic.ics"
        precondition(CalendarFeed(example) != nil)
        for invalid in [example + "?data=other", example + "#fragment",
                        example.replacingOccurrences(of: "https:", with: "http:"),
                        example.replacingOccurrences(of: ".com/", with: ".com@elsewhere.test/"),
                        example.replacingOccurrences(of: "%40", with: "%2F"),
                        example.replacingOccurrences(of: "private-", with: "public-")] {
            precondition(CalendarFeed(invalid) == nil)
        }
        let feed = """
        BEGIN:VCALENDAR
        VERSION:2.0
        BEGIN:VEVENT
        UID:series
        RECURRENCE-ID;TZID=America/Chicago:20260315T090000
        DTSTART:20260315T180000Z
        DTEND:20260315T190000Z
        SUMMARY:Rescheduled
        END:VEVENT
        BEGIN:VEVENT
        UID:series
        DTSTART;TZID=America/Chicago:20260222T090000
        DTEND;TZID=America/Chicago:20260222T100000
        RRULE:FREQ=WEEKLY;BYDAY=SU;WKST=MO;UNTIL=20260329T140000Z
        EXDATE;TZID=America/Chicago:20260322T090000
        SUMMARY:Coffee\\\\shop\\, and a wal
         k
        BEGIN:VALARM
        SUMMARY:Ignore this alarm
        END:VALARM
        END:VEVENT
        BEGIN:VEVENT
        UID:series
        RECURRENCE-ID:20260329T140000Z
        STATUS:CANCELLED
        END:VEVENT
        BEGIN:VEVENT
        UID:days
        DTSTART;VALUE=DATE:20260307
        DTEND;VALUE=DATE:20260309
        SUMMARY:Weekend
        END:VEVENT
        BEGIN:VEVENT
        UID:outside
        DTSTART;VALUE=DATE:20260331
        SUMMARY:Outside window
        END:VEVENT
        END:VCALENDAR
        """.replacingOccurrences(of: "\n", with: "\r\n")
        let now = try Date("2026-03-01T12:00:00Z", strategy: .iso8601)
        let agenda = try CalendarFeed.parse(Data(feed.utf8), now: now)
        precondition(!agenda.incomplete)
        let timed = agenda.events.filter { !$0.allDay }
        precondition(timed.map { $0.start.ISO8601Format() } ==
                     ["2026-03-01T15:00:00Z", "2026-03-08T14:00:00Z", "2026-03-15T18:00:00Z"])
        precondition(timed.first?.title == "Coffee\\shop, and a walk" && timed.last?.title == "Rescheduled")
        let days = agenda.events.filter(\.allDay)
        precondition(days.count == 1 && days[0].title == "Weekend")
        precondition(Calendar.current.dateComponents([.day], from: days[0].start, to: days[0].end).day == 2)
        let shared = agenda.forFamily()
        precondition(shared.events.map(\.start) == agenda.events.map(\.start))
        let encoded = try JSONEncoder().encode(shared)
        precondition(!String(decoding: encoded, as: UTF8.self).contains("series"))
        rejects(try CalendarFeed.parse(Data("<html>Sign in</html>".utf8)))
        print("Private iCal URL, recurrence across DST, exceptions, unfolding and 30-day window verified.")
    }

    static func rejects<T>(_ attempt: @autoclosure () throws -> T) {
        do {
            _ = try attempt()
            preconditionFailure("An invalid operation succeeded")
        } catch {}
    }

    static func identity() async throws {
        let client = "123-demo.apps.googleusercontent.com"
        precondition(FamilyIdentity(clientID: "", origin: "https://family.example") == nil)
        for origin in ["http://family.example", "https://user@family.example", "https://family.example/app",
                       "https://family.example?token=test", "https://family.example/#fragment"] {
            precondition(FamilyIdentity(clientID: client, origin: origin) == nil)
        }
        let session = String(repeating: "s", count: 43)
        let id = UUID()
        let profile = """
        "person":"alex","account":"\(id)","did":"did:plc:aaaaaaaaaaaaaaaaaaaaaaaa","expires":\(Int(Date.now.timeIntervalSince1970) + 3600)
        """
        let identity = FamilyIdentity(clientID: client, origin: "https://family.example") { request in
            precondition(request.httpMethod == "POST" && request.url?.query == nil)
            let body = request.httpBody!
            switch request.url!.absoluteString {
            case "https://family.example/v1/google/begin":
                precondition(request.value(forHTTPHeaderField: "Authorization") == nil)
                return Data(#"{"attempt":"attempt-one","nonce":"nonce-one"}"#.utf8)
            case "https://oauth2.googleapis.com/token":
                precondition(String(decoding: body, as: UTF8.self).contains("code_verifier="))
                return Data(#"{"access_token":"private","id_token":"signed-proof","refresh_token":"private"}"#.utf8)
            case "https://family.example/v1/google/finish":
                let sent = try JSONDecoder().decode([String: String].self, from: body)
                precondition(sent == ["attempt": "attempt-one", "idToken": "signed-proof"])
                return Data("{\(profile),\"token\":\"\(session)\"}".utf8)
            case "https://family.example/v1/session", "https://family.example/v1/sign-out":
                precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer \(session)")
                return Data("{\(profile)}".utf8)
            case "https://family.example/v1/calendar":
                precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer \(session)")
                let query = try JSONDecoder().decode([String: String].self, from: body)
                precondition(query == ["zone": TimeZone.current.identifier])
                return Data(#"{"events":[{"id":"0","title":"Tea","start":1800000000,"end":1800000900,"allDay":false}],"incomplete":false}"#.utf8)
            default: preconditionFailure("Unexpected sign-in destination")
            }
        }!
        let attempt = try await identity.begin()
        let items = URLComponents(url: attempt.flow.signIn, resolvingAgainstBaseURL: false)!.queryItems!
        precondition(items.filter { $0.name == "scope" }.map(\.value) == ["openid email"])
        precondition(items.contains(.init(name: "nonce", value: "nonce-one")))
        precondition(items.contains(.init(name: "code_challenge_method", value: "S256")))
        let state = items.first { $0.name == "state" }!.value!
        let callback = "\(attempt.flow.scheme):/oauth2redirect/google?code=sample&state=\(state)"
        rejects(try attempt.flow.exchange(URL(string: callback + "&state=other")!))
        rejects(try attempt.flow.exchange(URL(string: callback + "&error=denied")!))
        let (signedIn, token) = try await identity.finish(attempt, callback: URL(string: callback)!)
        let resumed = try await identity.resume(token)
        let agenda = try await identity.calendar(token)
        precondition(agenda.events.first?.start.timeIntervalSince1970 == 1800000000)
        precondition(token == session && signedIn.account == id && resumed.account == id && resumed.did == signedIn.did)
        try await identity.signOut(token)
        print("Google identity scopes, challenge, callback, credential isolation and returning profile verified.")
    }

    static func calendar() async throws {
        let flow = GoogleOAuth.Authorization(clientID: "123-demo.apps.googleusercontent.com", purpose: .calendar)!
        let query = URLComponents(url: flow.signIn, resolvingAgainstBaseURL: false)!.queryItems!
        let state = query.first { $0.name == "state" }!.value!
        precondition(query.filter { $0.name == "scope" }.map(\.value) == ["https://www.googleapis.com/auth/calendar.events.readonly"])
        let callback = "\(flow.scheme):/oauth2redirect/google?code=test%2Bcode&state="
        rejects(try flow.exchange(URL(string: callback + "invalid")!))
        rejects(try flow.exchange(URL(string: callback + state + "&code=other")!))
        let exchange = try flow.exchange(URL(string: callback + state)!)
        precondition(String(decoding: exchange.httpBody!, as: UTF8.self).contains("code=test%2Bcode"))
        let events = try await GoogleCalendar.events(calendarID: "family+demo@example.test", token: "test") { request in
            precondition(request.httpMethod == "GET")
            precondition(request.url!.path.hasSuffix("/family+demo@example.test/events"))
            precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer test")
            let items = URLComponents(url: request.url!, resolvingAgainstBaseURL: false)!.queryItems!
            if items.contains(.init(name: "pageToken", value: "next")) {
                return Data("""
                {"items":[{"id":"2","start":{"dateTime":"2026-03-08T10:30:00.123-05:00"},
                "end":{"dateTime":"2026-03-08T11:30:00-05:00"}}]}
                """.utf8)
            }
            return Data("""
            {"items":[{"id":"ignore","status":"cancelled"},{"id":"1","summary":"Break",
            "start":{"date":"2026-03-08"},"end":{"date":"2026-03-09"}}],"nextPageToken":"next"}
            """.utf8)
        }
        precondition(events.count == 2 && events[0].allDay && events[0].timing == "All day")
        precondition(Calendar.current.component(.day, from: events[0].start) == 8)
        precondition(Calendar.current.component(.hour, from: events[0].start) == 0)
        precondition(events[1].title == "Busy" && !events[1].allDay)
        print("Read-only Google request, OAuth state, pagination, DST, all-day and canceled events verified.")
    }

    static func recovery() throws {
        let first = ApprovalSession.Key(), second = ApprovalSession.Key()
        let trusted = ["first": first.publicKey, "second": second.publicKey]
        func ceremony() throws -> ApprovalSession {
            try ApprovalSession(action: "replace-phone", group: "family", subject: "owner",
                                binding: Data([1, 2]), eligible: trusted, threshold: 2)
        }
        let session = try ceremony()
        let signature = try first.signature(for: session.challenge)
        rejects(try session.accept(member: "owner", signature: signature))
        rejects(try session.accept(member: "second", signature: signature))
        rejects(try ceremony().accept(member: "first", signature: signature))
        rejects(try session.accept(member: "first", signature: signature, now: session.expires))
        let partial = try session.accept(member: "first", signature: signature)
        precondition(!partial)
        rejects(try session.accept(member: "first", signature: signature))
        let proof = try second.signature(for: session.challenge)
        let complete = try session.accept(member: "second", signature: proof)
        precondition(complete)
        rejects(try session.accept(member: "second", signature: proof))

        let original = Data("Fictional document".utf8)
        let (note, sealed) = try FamilyMessage.attachment(from: .alex, name: "test.txt", isPhoto: false, bytes: original)
        let opened = try note.decryptFile(sealed)
        precondition(opened == original)
        var corrupt = sealed
        corrupt[0] ^= 1
        rejects(try note.decryptFile(corrupt))
        let text = FamilyMessage(id: "text", from: .alex, sent: .now, text: "Family dinner", file: nil)
        let backup = try HistoryBackup(messages: [note, text], group: "family", owner: "alex")
        let restored = try HistoryBackup.open(backup.encrypted, code: backup.code, group: "family", owner: "alex")
        precondition(restored.map(\.text) == [text.text])
        rejects(try HistoryBackup.open(backup.encrypted, code: backup.code, group: "family", owner: "evan"))
        rejects(try HistoryBackup.open(backup.encrypted, code: backup.code, group: "other", owner: "alex"))
        rejects(try HistoryBackup.open(backup.encrypted, code: Data(count: 32).base64EncodedString(), group: "family", owner: "alex"))
        print("Distinct approvals, replay rejection, file integrity and owner-bound text-only recovery verified.")
    }

    static func checkIn() throws {
        let now = Date.now, key = CheckIn.Key()
        let pin = CheckInPin(latitude: 37.7694, longitude: -122.4862, captured: now, approximate: true)
        func request(_ cid: String, _ box: Data? = nil) -> CheckIn {
            CheckIn(id: "example", cid: cid, from: .evan, to: .alex, expiresAt: now.addingTimeInterval(900),
                    publicKey: key.publicKey.rawRepresentation, status: box == nil ? nil : .shared, box: box)
        }
        let box = try request("original").share(pin).box!
        let reply = request("original", box)
        let opened = try reply.open(with: key)
        precondition(opened.latitude == 37.77 && opened.longitude == -122.49)
        rejects(try reply.open(with: CheckIn.Key()))
        rejects(try request("different", box).open(with: key))
        rejects(try reply.open(with: key, now: reply.expiresAt))
        rejects(try request("original").share(pin, now: now.addingTimeInterval(70)))

        var local = PracticeCheckIns()
        let ask = CheckIn.Change(action: "request", id: "test", to: .alex, publicKey: key.publicKey.rawRepresentation)
        let pending = try local.update(as: .evan, change: ask, now: now)[0]
        let hidden = try local.update(as: .natalie, change: nil, now: now)
        precondition(hidden.isEmpty)
        let send = try pending.share(pin, now: now)
        rejects(try local.update(as: .evan, change: send, now: now))
        _ = try local.update(as: .alex, change: send, now: now)
        rejects(try local.update(as: .alex, change: send, now: now))
        let checkin = try local.update(as: .evan, change: nil, now: now)[0].open(with: key, now: now)
        precondition(checkin.latitude == pin.latitude)
        let expired = try local.update(as: .evan, change: nil, now: pending.expiresAt)
        precondition(expired.isEmpty)
        print("Rounded one-shot pin, recipient, request binding, stale-fix rejection and expiry verified.")
    }
}

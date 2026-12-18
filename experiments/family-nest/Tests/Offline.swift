import CryptoKit
import Foundation

// A standalone macOS exercise of the phone's wire formats and privacy boundaries.
@main
enum Offline {
    static func main() async throws {
        try await calendar()
        try recovery()
        try checkIn()
    }

    static func rejects<T>(_ attempt: @autoclosure () throws -> T) {
        do {
            _ = try attempt()
            preconditionFailure("An invalid operation succeeded")
        } catch {}
    }

    static func calendar() async throws {
        let flow = GoogleCalendar.Authorization(clientID: "123-demo.apps.googleusercontent.com")!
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
        print("Rounded one-shot pin, recipient, request binding, stale-fix rejection and expiry verified.")
    }
}

import Foundation
import PDFKit

// Run on macOS with -D NEST_PREVIEW. Fictional data, a temporary directory
// and a memory-only key stand in for an iPhone and its Keychain.
@main
enum SavedTripTests {
    static func main() async throws {
        let now = floor(Date.now.timeIntervalSince1970)
        let account = UUID()
        let login = String(repeating: "T", count: 43)
        let token = Data(login.utf8)
        let pdf = PDFDocument()
        for i in 0..<5 { pdf.insert(PDFPage(), at: i) }
        let ticket = pdf.dataRepresentation()!
        let data = Data("""
        {
          "account":"\(account)", "syncedAt":\(now), "expires":\(now + 3600),
          "destination":"Island", "zone":"Pacific/Honolulu", "start":"2031-02-01", "through":"2031-02-03",
          "dayZones":{"2031-02-03":{"label":"Home","zone":"America/Chicago"}},
          "airports":{"AAA":{"city":"Island","zone":"Pacific/Honolulu"},"BBB":{"city":"Home","zone":"America/Chicago"}},
          "flights":{"airline":"Sample","confirmation":"EXAMPLE","passengers":["Traveler"],
            "journeys":[{"label":"Return","legs":[{"flight":"AA1","from":"AAA","to":"BBB",
              "departs":"2031-02-02T22:00:00-10:00","arrives":"2031-02-03T11:15:00-06:00"}]}]},
          "plans":[
            {"id":1,"day":"2031-02-02","time":"11:30","title":"Shuttle","kind":"Reservation",
             "place":"Stop","confirmation":"DEMO","notes":"Bring passes."},
            {"id":2,"day":"2031-02-03","time":"12:30","title":"Pick up car","kind":"Plan",
             "place":"","confirmation":"","notes":""}],
          "passes":{"id":1,"pdf":"\(ticket.base64EncodedString())"}
        }
        """.utf8)
        let identity = FamilyIdentity(clientID: "123-test.apps.googleusercontent.com", origin: "https://example.test") { request in
            precondition(request.url?.absoluteString == "https://example.test/v1/trip")
            precondition(request.httpMethod == "POST" && request.httpBody == Data("{}".utf8))
            precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer \(login)")
            precondition(request.value(forHTTPHeaderField: "Cookie") == nil)
            return data
        }!
        let profile = FamilyIdentity.Profile(account: account, person: "demo", did: nil, expires: now + 3600)
        let trip = try await identity.trip(login, for: profile)
        for (id, expires) in [(UUID(), profile.expires), (account, profile.expires + 1)] {
            do {
                _ = try await identity.trip(login, for: .init(account: id, person: "demo", did: nil, expires: expires))
                preconditionFailure("Wrong account or session accepted")
            } catch FamilyIdentity.Failure.denied {}
        }
        precondition(trip.days.map(\.id) == ["2031-02-02", "2031-02-03"])
        guard case .plan(let first) = trip.days[0].entries[0], case .journey = trip.days[0].entries[1] else {
            preconditionFailure("Missing or misordered departure")
        }
        precondition(first.id == 1 && trip.clock(on: first.day).label == "Island")
        precondition(trip.clock(on: trip.days[1].id).label == "Home")
        let object = try JSONSerialization.jsonObject(with: data) as! [String: Any]
        for change: [String: Any] in [
            ["passes": ["id": 2, "pdf": ticket.base64EncodedString()]],
            ["passes": ["id": 1, "pdf": Data("incomplete".utf8).base64EncodedString()]],
            ["expires": now + 13 * 3600], ["zone": "Unknown/Zone"],
        ] {
            let broken = try JSONSerialization.data(withJSONObject: object.merging(change) { _, new in new })
            do {
                _ = try SavedTrip.decode(broken)
                preconditionFailure("Accepted an invalid download")
            } catch SavedTrip.Failure.invalid {}
        }
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        defer { try? FileManager.default.removeItem(at: folder) }
        var key: Data?
        let vault = TripVault(folder: folder, readKey: { key }, writeKey: { key = $0 }, removeKey: { key = nil })
        let before = try vault.load(token: token)
        precondition(before == nil && key == nil)
        try vault.save(trip, token: token)
        let state = try folder.resourceValues(forKeys: [.isExcludedFromBackupKey])
        precondition(state.isExcludedFromBackup == true)
        let file = folder.appending(path: "trip.sealed")
        let bytes = try Data(contentsOf: file)
        precondition(bytes.range(of: Data("EXAMPLE".utf8)) == nil && bytes.range(of: Data("%PDF".utf8)) == nil)
        let copy = try vault.load(token: token)
        precondition(copy?.passes?.pdf == ticket && PDFDocument(data: copy!.passes!.pdf)?.pageCount == 5)
        do {
            _ = try vault.load(token: token, now: Date(timeIntervalSince1970: profile.expires))
            preconditionFailure("Expired copy reopened")
        } catch SavedTrip.Failure.expired {}
        do {
            _ = try vault.load(token: Data("new session".utf8))
            preconditionFailure("Another login reopened this copy")
        } catch {}
        try bytes.dropLast().write(to: file)
        do {
            _ = try vault.load(token: token)
            preconditionFailure("Damaged copy reopened")
        } catch {}
        try vault.save(trip, token: token)
        try vault.clear()
        let after = try vault.load(token: token)
        precondition(after == nil && key == nil && !FileManager.default.fileExists(atPath: file.path))
        print("Trip identity, clocks, protected save, five pages, expiry, rejection and removal verified.")
    }
}

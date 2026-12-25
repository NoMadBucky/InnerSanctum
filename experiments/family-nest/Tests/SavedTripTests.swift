import CoreImage.CIFilterBuiltins
import Foundation
import PDFKit

// Run on macOS with -D NEST_PREVIEW. Fictional data, a temporary directory
// and a memory-only key stand in for an iPhone and its Keychain.
@main
enum SavedTripTests {
    private static func samplePasses(_ messages: [String]) -> Data {
        let data = NSMutableData()
        var bounds = CGRect(x: 0, y: 0, width: 600, height: 800)
        let pdf = CGContext(consumer: CGDataConsumer(data: data)!, mediaBox: &bounds, nil)!
        let context = CIContext(options: [.useSoftwareRenderer: true])
        let generator = CIFilter.qrCodeGenerator()
        for message in messages {
            generator.message = Data(message.utf8)
            let code = generator.outputImage!
            pdf.beginPDFPage(nil)
            pdf.interpolationQuality = .none
            pdf.draw(context.createCGImage(code, from: code.extent)!,
                     in: CGRect(x: 150, y: 250, width: 300, height: 300))
            pdf.endPDFPage()
        }
        pdf.closePDF()
        return data as Data
    }

    private static func verifyPasses(_ document: PDFDocument, messages: [String]) {
        let detector = CIDetector(ofType: CIDetectorTypeQRCode, context: nil,
                                  options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])!
        for (index, expected) in messages.enumerated() {
            let page = document.page(at: index)!
            let bounds = page.bounds(for: .mediaBox)
            // Render the whole saved page at native size and at phone width (1 pixel per point).
            for width in [Int(bounds.width), 390] {
                let scale = CGFloat(width) / bounds.width
                let bitmap = CGContext(data: nil, width: width, height: Int(ceil(bounds.height * scale)),
                                       bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceGray(),
                                       bitmapInfo: CGImageAlphaInfo.none.rawValue)!
                bitmap.scaleBy(x: scale, y: scale)
                bitmap.setFillColor(gray: 1, alpha: 1)
                bitmap.fill(bounds)
                page.draw(with: .mediaBox, to: bitmap)
                let rendered = CIImage(cgImage: bitmap.makeImage()!)
                let codes = detector.features(in: rendered) as! [CIQRCodeFeature]
                precondition(codes.map(\.messageString) == [expected],
                             "Expected \(expected) on saved page \(index + 1) at \(width) px")
            }
        }
    }

    static func main() async throws {
        let now = floor(Date.now.timeIntervalSince1970)
        let account = UUID()
        let login = String(repeating: "T", count: 43)
        let token = Data(login.utf8)
        let messages = (1...5).map { "NEST-SAMPLE-\($0)" }
        let ticket = samplePasses(messages)
        let data = Data("""
        {
          "account":"\(account)", "syncedAt":\(now), "expires":\(now + 3600),
          "destination":"Island", "zone":"Pacific/Honolulu", "start":"2031-02-01", "through":"2031-02-03",
          "dayZones":{"2031-02-03":{"label":"Home","zone":"America/Chicago"}},
          "airports":{"AAA":{"city":"Island","zone":"Pacific/Honolulu"},"BBB":{"city":"Home","zone":"America/Chicago"},
            "CCC":{"city":"Connection","zone":"America/Los_Angeles"}},
          "flights":{"airline":"Sample","confirmation":"EXAMPLE","passengers":["Traveler"],
            "journeys":[{"label":"Return","legs":[
              {"flight":"AA1","from":"AAA","to":"CCC","note":"Terminal 1",
               "departs":"2031-02-01T22:00:00-10:00","arrives":"2031-02-02T05:10:00-08:00"},
              {"flight":"AA2","from":"CCC","to":"BBB","note":"Terminal 2",
               "departs":"2031-02-02T23:00:00-08:00","arrives":"2031-02-03T05:15:00-06:00"}]}]},
          "plans":[
            {"id":1,"day":"2031-02-01","time":"11:30","title":"Shuttle","kind":"Reservation",
             "place":"Stop","confirmation":"DEMO","notes":"Bring passes."},
            {"id":2,"day":"2031-02-03","time":"12:30","title":"Pick up car","kind":"Plan",
             "place":"","confirmation":"","notes":""},
            {"id":3,"day":"2031-02-02","time":"04:00","title":"Island call","kind":"Plan",
             "place":"","confirmation":"","notes":""},
            {"id":4,"day":"2031-02-02","time":"","title":"Lunch","kind":"Plan",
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
        let days = trip.days
        precondition(days.map(\.id) == ["2031-02-01", "2031-02-02", "2031-02-03"])
        precondition(days.map { $0.entries.count } == [2, 4, 2])
        // 04:00 in Honolulu follows the 05:10 landing in Los Angeles.
        guard case .plan(let first) = days[0].entries[0], case .flight(let departure) = days[0].entries[1],
              case .flight(let landing) = days[1].entries[0], case .plan(let call) = days[1].entries[1],
              case .flight(let connection) = days[1].entries[2], case .plan(let untimed) = days[1].entries[3],
              case .flight(let arrival) = days[2].entries[0], case .plan(let pickup) = days[2].entries[1] else {
            preconditionFailure("Missing or misordered flight or plan")
        }
        precondition(first.id == 1 && trip.clock(on: first.day).label == "Island")
        precondition(call.id == 3 && untimed.time.isEmpty && pickup.id == 2 && trip.clock(on: pickup.day).label == "Home")
        let events = [departure, landing, connection, arrival]
        precondition(events.map(\.isArrival) == [false, true, false, true])
        precondition(events.map(\.leg.flight) == ["AA1", "AA1", "AA2", "AA2"])
        precondition(events.allSatisfy { $0.journey == "Return" })
        precondition(landing.leg.note == "Terminal 1" && connection.leg.note == "Terminal 2")
        precondition(events.map(\.zone.identifier) == [
            "Pacific/Honolulu", "America/Los_Angeles", "America/Los_Angeles", "America/Chicago"
        ])
        precondition(events.map { $0.time.ISO8601Format() } == [
            "2031-02-02T08:00:00Z", "2031-02-02T13:10:00Z", "2031-02-03T07:00:00Z", "2031-02-03T11:15:00Z"
        ])
        func instant(_ date: String) -> Date { try! Date(date, strategy: .iso8601) }
        func next(_ date: String, excluding: Set<Int> = []) -> String? {
            guard let value = SavedTrip.next(in: days, now: instant(date), excluding: excluding) else { return nil }
            switch value.entry {
            case .plan(let plan): return plan.title
            case .flight(let event): return event.leg.flight + (event.isArrival ? " arrival" : " departure")
            }
        }
        precondition(next("2031-02-01T21:30:45Z") == "Shuttle")
        precondition(next("2031-02-01T21:30:45Z", excluding: [1]) == "AA1 departure")
        precondition(next("2031-02-02T08:00:00Z") == "AA1 departure")
        precondition(next("2031-02-02T08:01:00Z") == "AA1 arrival")
        precondition(next("2031-02-02T13:15:00Z") == "Island call")
        precondition(next("2031-02-02T14:05:00Z") == "AA2 departure")
        precondition(next("2031-02-03T07:01:00Z") == "AA2 arrival")
        precondition(next("2031-02-03T11:15:00Z") == "Pick up car")
        precondition(next("2031-02-03T18:31:00Z") == nil)
        precondition(trip.travelDay(instant("2031-01-30T19:00:00Z")) == "2031-02-01")
        precondition(trip.travelDay(instant("2031-02-02T08:15:00Z")) == "2031-02-01")
        precondition(trip.travelDay(instant("2031-02-03T06:59:00Z")) == "2031-02-02")
        precondition(trip.travelDay(instant("2031-02-03T11:15:00Z")) == "2031-02-03")
        precondition(trip.travelDay(instant("2031-02-06T08:00:00Z")) == "2031-02-03")
        var long = trip
        long.plans[0].notes = Array(repeating: "Long travel note. ", count: 78).joined() + "Last line"
        long.plans[1].place = String(repeating: "P", count: 200)
        long.plans.append(.init(id: 5, version: 1, day: "", time: "", kind: "Pending", title: "Rental",
                                place: "Terminal", confirmation: "CODE123", notes: "Delivery pending"))
        let pdf = try TripPDF.itinerary(long)
        guard let itinerary = PDFDocument(data: pdf), let text = itinerary.string else {
            preconditionFailure("Cannot read the exported itinerary")
        }
        precondition(itinerary.pageCount > 1 && itinerary.pageCount <= 5)
        for word in ["EXAMPLE", "Traveler", "Shuttle", "Last line", "Terminal 1", "Terminal 2",
                     "Arrive Home", "Pick up car", "Other bookings", "CODE123", "Delivery pending"] {
            precondition(text.contains(word), "Missing itinerary text: \(word)")
        }
        precondition(text.components(separatedBy: "Long").count == 79)
        precondition(text.components(separatedBy: "note.").count == 79)
        precondition(!text.contains(login) && !text.contains(account.uuidString))
        precondition(itinerary.page(at: 0)?.bounds(for: .mediaBox).size == CGSize(width: 540, height: 720))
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
        // Changing a booking can legitimately detach the PDF. Removing the
        // other plans must leave both the connection and final arrival days.
        var edited = object
        var booking = (object["plans"] as! [[String: Any]])[0]
        booking["confirmation"] = "UPDATED"
        edited["plans"] = [booking]
        edited["passes"] = nil
        let updated = try SavedTrip.decode(JSONSerialization.data(withJSONObject: edited))
        let updatedDays = updated.days
        precondition(updatedDays.map(\.id) == days.map(\.id))
        precondition(updatedDays.map { $0.entries.count } == [2, 2, 1])
        precondition(updated.changesPasses(from: trip) && trip.changesPasses(from: updated))
        precondition(!updated.changesPasses(from: nil) && !updated.changesPasses(from: updated))
        precondition(!trip.changesPasses(from: nil) && !trip.changesPasses(from: trip))
        var revision = object
        revision["documentRevision"] = "new-schedule"
        let schedule = try SavedTrip.decode(JSONSerialization.data(withJSONObject: revision))
        precondition(!schedule.changesPasses(from: trip))
        revision["passes"] = ["id": 1, "pdf": samplePasses(["REPLACEMENT"]).base64EncodedString()]
        let revised = try SavedTrip.decode(JSONSerialization.data(withJSONObject: revision))
        precondition(revised.changesPasses(from: trip))

        let temporary = ProcessInfo.processInfo.environment["TMPDIR"].map {
            URL(filePath: $0, directoryHint: .isDirectory)
        } ?? FileManager.default.temporaryDirectory
        let folder = temporary.appending(path: UUID().uuidString, directoryHint: .isDirectory)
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
        guard let saved = copy?.passes?.pdf, let document = PDFDocument(data: saved) else {
            preconditionFailure("Missing or unreadable saved passes")
        }
        precondition(saved == ticket && document.pageCount == 5)
        verifyPasses(document, messages: messages)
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
        try vault.save(updated, token: token)
        let refreshed = try vault.load(token: token)
        precondition(refreshed?.plans.first?.confirmation == "UPDATED" && refreshed?.passes == nil)
        precondition(refreshed?.days.map(\.id) == days.map(\.id) && refreshed?.expires == trip.expires)
        try vault.clear()
        let after = try vault.load(token: token)
        precondition(after == nil && key == nil && !FileManager.default.fileExists(atPath: file.path))
        print("Trip identity, overnight connections, clocks, protected save, five QR pages in order at full and phone width, pass removal, expiry and clearing verified.")
    }
}

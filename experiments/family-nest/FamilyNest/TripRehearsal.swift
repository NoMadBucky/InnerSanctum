#if NEST_PREVIEW && DEBUG && targetEnvironment(simulator)
import CoreImage.CIFilterBuiltins
import SwiftUI

// Simulator-only fictional room for Xcode Run and UI tests. Requests are
// answered in memory, even if a real client ID was passed at build time.
enum TripRehearsal {
    static let enabled = ProcessInfo.processInfo.arguments.contains("-sample-trip")
    static let id = UUID(uuidString: ProcessInfo.processInfo.environment["NEST_SAMPLE_ID"] ?? "")
        ?? UUID(uuidString: "00000000-0000-4000-8000-000000000001")!
    static let offline = ProcessInfo.processInfo.arguments.contains("-sample-offline")
    static let camera = enabled && ProcessInfo.processInfo.arguments.contains("-sample-camera")
    static let service = SampleRoom()
    static let identity = FamilyIdentity(clientID: "sample-\(id.uuidString).apps.googleusercontent.com",
                                         origin: "https://sample.invalid", load: { try await service.send($0) })!

    static func prepare() {
        guard enabled else { return }
        try? PhoneSecrets.save(Data(String(repeating: "S", count: 43).utf8), as: identity.keychainName)
    }

    @concurrent static func rawPhoto() async -> AlbumSelection? {
        await AlbumSelection.cameraPair(dng: SampleDNG.data(), jpeg: nil, location: SampleDNG.tag)
    }
}

// The Simulator has no camera. Exercise real Core Location authorization
// and fixes, with only the shutter image replaced by a fixture.
struct SampleCamera: View {
    let tagLocation: Bool
    let finish: (AlbumSelection?) -> Void
    @State private var location = CameraLocation()
    @State private var busy = false
    @Environment(\.scenePhase) private var phase

    var body: some View {
        VStack(spacing: 20) {
            Text("Simulated camera").font(.headline)
            Image("ParentBirds").resizable().scaledToFit().frame(maxHeight: 260)
            if tagLocation {
                Text(location.denied ? "Location access off" : location.photo(nil) == nil ? "Waiting for location" : "Location ready")
            } else { Text("Photo location off.") }
            Button("Take sample photo") {
                busy = true
                let tag = location.photo(nil)
                location.stop()
                Task { finish(await AlbumSelection.captured(UIImage(named: "ParentBirds")!, location: tag)) }
            }
            Button("Cancel") { finish(nil) }
        }
        .disabled(busy)
        .onChange(of: phase, initial: true) {
            if phase == .active && tagLocation && !busy { location.start() }
            if phase == .background { location.stop() }
        }
        .onDisappear { location.stop() }
    }
}

struct RehearsalControls: View {
    let store: TripStore
    @State private var offline = TripRehearsal.offline

    var body: some View {
        HStack {
            Text("Sample trip · Simulator")
            Spacer()
            Button(offline ? "Reconnect" : "Go offline") {
                offline.toggle()
                Task {
                    await TripRehearsal.service.setOffline(offline)
                    store.connection(!offline)
                }
            }.accessibilityIdentifier("sample-connection")
        }
        .font(.footnote.bold()).padding(.horizontal).padding(.vertical, 6)
        .background(Color.nest.opacity(0.1))
    }
}

actor SampleRoom {
    private(set) var offline = TripRehearsal.offline
    private let id = TripRehearsal.id.uuidString
    private let expires = (Date.now.timeIntervalSince1970 / 43200).rounded(.up) * 43200
    private var plans = [[String: Any]]()
    private var messages = [[String: Any]]()
    private var album = [[String: Any]]()
    private var items = [String: Data]()
    private var edits = Set<String>()
    private var competingEdit = ProcessInfo.processInfo.arguments.contains("-sample-conflict")
    private var tripUnavailable = ProcessInfo.processInfo.arguments.contains("-sample-trip-unavailable")
    private var revised = false
    private var revision: String { revised ? "new" : "original" }
    private var next = 3
    private var now: Double { floor(Date.now.timeIntervalSince1970) }

    private func day(_ shift: Int) -> String {
        Date.now.addingTimeInterval(Double(shift * 86400)).ISO8601Format(
            .init(timeZone: TimeZone(identifier: "Pacific/Honolulu")!).year().month().day())
    }

    func setOffline(_ value: Bool) {
        if offline && !value {
            tripUnavailable = false
            let args = ProcessInfo.processInfo.arguments
            if args.contains("-sample-pass-update") || args.contains("-sample-pass-interrupted") { revised = true }
            if args.contains("-sample-remove-parent"), !messages.isEmpty { messages[0]["text"] = "" }
        }
        offline = value
    }

    private func passes() -> String {
        let renderer = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 390, height: 560))
        let context = CIContext()
        return renderer.pdfData { page in
            for number in 1...5 {
                page.beginPage()
                let code = CIFilter.qrCodeGenerator()
                code.message = Data((revised ? "UPDATED-\(number)" : "NEST-SAMPLE-\(number)").utf8)
                let image = code.outputImage!.transformed(by: .init(scaleX: 16, y: 16))
                page.cgContext.interpolationQuality = .none
                page.cgContext.draw(context.createCGImage(image, from: image.extent)!,
                                    in: CGRect(x: 65, y: 100, width: 260, height: 260))
                ("Sample pass \(number) · Not valid for entry" as NSString)
                    .draw(at: CGPoint(x: 90, y: 420), withAttributes: [.font: UIFont.systemFont(ofSize: 14)])
            }
        }.base64EncodedString()
    }

    func send(_ request: URLRequest) throws -> Data {
        guard !offline, request.url?.host == "sample.invalid" else { throw URLError(.notConnectedToInternet) }
        let input = try JSONSerialization.jsonObject(with: request.httpBody!) as! [String: Any]
        func json(_ values: [String: Any]) throws -> Data { try JSONSerialization.data(withJSONObject: values) }
        let profile: [String: Any] = ["account": id, "person": "sam", "expires": expires]
        if next == 3 && plans.isEmpty {
            plans = [
                ["id": 1, "version": 1, "kind": "Reservation", "title": "Garden shuttle", "day": day(0),
                 "time": "15:30", "place": "Visitor center", "confirmation": "SAMPLE", "notes": "Meet by the fountain."],
                ["id": 2, "version": 1, "kind": "Plan", "title": "Dinner by the water", "day": day(0),
                 "time": "18:00", "place": "Harbor", "confirmation": "", "notes": ""],
            ]
            if ProcessInfo.processInfo.arguments.contains("-sample-flight-next") {
                for index in plans.indices { plans[index]["time"] = "" }
            }
            messages = [["id": 1, "person": "river", "text": "I’ll meet you at the fountain.", "sent": now - 300, "reactions": []]]
            if let sample = UIImage(named: "ParentBirds")?.jpegData(compressionQuality: 0.7) {
                items["birds"] = sample
                album = [["id": "birds", "kind": "photo", "sent": now - 120, "seq": 1,
                          "thumbnail": sample.base64EncodedString(), "person": "river", "removable": true]]
            }
        }
        var passesAttached: Bool {
            plans.contains { $0["id"] as? Int == 1 && $0["kind"] as? String == "Reservation"
                && $0["day"] as? String == day(0) && $0["confirmation"] as? String == "SAMPLE" }
        }
        switch request.url?.lastPathComponent {
        case "session":
            if ProcessInfo.processInfo.arguments.contains("-sample-rejected") { throw FamilyIdentity.Failure.expired }
            return try json(profile)
        case "sign-out": return try json([:])
        case "calendar":
            return try json(["events": [["id": "one", "title": "Sample picnic", "start": now + 1800,
                                         "end": now + 5400, "allDay": false]], "incomplete": false])
        case "locations":
            return try json(["me": "sam", "people": ["sam", "river"], "now": now, "pins": [], "checkins": []])
        case "trip":
            if tripUnavailable { throw FamilyIdentity.Failure.unavailable }
            if revised && ProcessInfo.processInfo.arguments.contains("-sample-pass-interrupted") {
                throw FamilyIdentity.Failure.unavailable
            }
            var value = profile
            value.merge(["tripID": id, "documentRevision": revision, "role": "admin", "syncedAt": now, "plans": plans,
                         "destination": "Kauaʻi", "region": "Hawaiʻi", "zone": "Pacific/Honolulu",
                         "start": day(-1), "through": day(3)]) { _, new in new }
            value["airports"] = ["AAA": ["city": "Island", "zone": "Pacific/Honolulu"],
                                  "BBB": ["city": "Home", "zone": "America/Chicago"]]
            let leg = ["flight": "FN21", "from": "AAA", "to": "BBB", "departs": "\(day(2))T21:30:00-10:00",
                       "arrives": "\(day(3))T08:00:00-06:00"]
            value["flights"] = ["airline": "Sample Air", "passengers": ["Sam", "River"], "confirmation": "EXAMPLE",
                                "journeys": [["label": "Homeward", "legs": [leg]]]]
            if passesAttached { value["passes"] = ["id": 1, "pdf": passes()] }
            return try json(value)
        case "plans":
            var result: [String: Any] = ["tripID": id, "documentRevision": revision, "syncedAt": now]
            if let nonce = input["nonce"] as? String {
                result["nonce"] = nonce
                if competingEdit, let row = input["plan"] as? [String: Any],
                   row["id"] as? Int == 1, let index = plans.firstIndex(where: { $0["id"] as? Int == 1 }) {
                    competingEdit = false
                    plans[index]["title"] = "Family changed the pickup"
                    plans[index]["version"] = 2
                    throw FamilyIdentity.Failure.conflict
                }
                if edits.insert(nonce).inserted {
                    if var row = input["plan"] as? [String: Any] {
                        let number = row["id"] as! Int
                        if number == 0 { row["id"] = next; next += 1 }
                        row["version"] = (row["version"] as! Int) + 1
                        plans.removeAll { $0["id"] as? Int == number }
                        plans.append(row)
                    } else if let row = input["delete"] as? [String: Int] {
                        plans.removeAll { $0["id"] as? Int == row["id"] }
                    }
                }
            }
            result["plans"] = plans
            if passesAttached { result["passPlanId"] = 1 }
            return try json(result)
        case "chat":
            if let nonce = input["nonce"] as? String {
                if let existing = messages.first(where: { $0["nonce"] as? String == nonce }) {
                    return try json(["id": existing["id"]!])
                }
                var row: [String: Any] = ["id": messages.count + 1, "person": "sam", "text": input["text"]!,
                                          "sent": now, "nonce": nonce, "reactions": []]
                if let parent = input["parent"] as? Int, messages.indices.contains(parent - 1) {
                    if messages[parent - 1]["text"] as? String == "" { throw FamilyIdentity.Failure.conflict }
                    row["parent"] = parent
                    row["originalAuthor"] = messages[parent - 1]["person"]
                    row["originalText"] = messages[parent - 1]["text"]
                }
                messages.append(row)
                return try json(["id": messages.count])
            }
            if let id = input["id"] as? Int, messages.indices.contains(id - 1),
               let symbol = input["reaction"] as? String, let active = input["active"] as? Bool {
                var reactions = messages[id - 1]["reactions"] as? [[String: String]] ?? []
                reactions.removeAll { $0["symbol"] == symbol && $0["person"] == "sam" }
                if active { reactions.append(["symbol": symbol, "person": "sam"]) }
                messages[id - 1]["reactions"] = reactions
                return try json([:])
            }
            if let index = input["remove"] as? Int, messages.indices.contains(index - 1) {
                messages[index - 1]["text"] = ""
                messages[index - 1]["reactions"] = []
            }
            return try json(["messages": messages, "older": false, "unread": 0])
        case "album":
            guard let key = input["id"] as? String else { return try json(["items": album, "more": false]) }
            switch input["action"] as? String {
            case "resume": return try json(["next": items[key]?.count ?? 0])
            case "part":
                if album.contains(where: { $0["id"] as? String == key }) { return try json(["next": input["size"]!]) }
                if input["offset"] as? Int == 0 { items[key] = Data() }
                items[key]?.append(Data(base64Encoded: input["data"] as! String)!)
                let length = items[key]?.count ?? 0
                if length == input["size"] as? Int {
                    if let metadata = input["cameraGPS"], let data = items[key] {
                        let location = try JSONDecoder().decode(PhotoLocation.self, from: JSONSerialization.data(withJSONObject: metadata))
                        items[key] = try PhotoLocation.jpeg(data, location: location)
                    }
                    let thumb = UIImage(named: "ParentBirds")!.jpegData(compressionQuality: 0.5)!
                    album.insert(["id": key, "kind": input["kind"]!, "sent": now, "seq": album.count + 1,
                                  "thumbnail": thumb.base64EncodedString(), "person": "sam", "removable": true], at: 0)
                }
                return try json(["next": length])
            case "get": if let bytes = items[key] { return bytes }
            case "remove":
                items[key] = nil
                album.removeAll { $0["id"] as? String == key }
                return try json([:])
            default: break
            }
            throw FamilyIdentity.AlbumFailure.removed
        default: throw FamilyIdentity.Failure.unavailable
        }
    }
}
#endif

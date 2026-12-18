import CryptoKit
import Foundation

struct CheckInPin: Codable {
    let latitude: Double
    let longitude: Double
    let captured: Date
    let approximate: Bool

    init(latitude: Double, longitude: Double, captured: Date, approximate: Bool) {
        self.latitude = approximate ? (latitude * 100).rounded() / 100 : latitude
        self.longitude = approximate ? (longitude * 100).rounded() / 100 : longitude
        self.captured = captured
        self.approximate = approximate
    }
}

/// A private in-memory counterpart to the Docker check-in store for testing
/// the request, one-use response and expiry on one physical phone.
struct PracticeCheckIns {
    private var requests: [CheckIn] = []

    mutating func expire(_ now: Date) {
        if requests.contains(where: { $0.expiresAt <= now }) { requests.removeAll { $0.expiresAt <= now } }
    }

    mutating func update(as viewer: LabSeat, change: CheckIn.Change?, now: Date = .now) throws -> [CheckIn] {
        expire(now)
        if let change {
            let invalid = FamilyLab.Failure(message: "This request isn’t available. Try a fresh check-in.")
            if change.action == "request" {
                guard let to = change.to, to != viewer, let key = change.publicKey, key.count == 32,
                      !requests.contains(where: { $0.id == change.id || ($0.from == viewer && $0.to == to && $0.status == nil) })
                else { throw invalid }
                requests.append(.init(id: change.id, cid: UUID().uuidString, from: viewer, to: to,
                                      expiresAt: now.addingTimeInterval(900), publicKey: key, status: nil, box: nil))
            } else {
                guard let i = requests.firstIndex(where: { $0.id == change.id && $0.cid == change.cid }),
                      requests[i].to == viewer, requests[i].status == nil,
                      (change.action == "decline" && change.box == nil) || (change.action == "share" && change.box != nil)
                else { throw invalid }
                let item = requests[i]
                requests[i] = .init(id: item.id, cid: item.cid, from: item.from, to: item.to, expiresAt: item.expiresAt,
                                    publicKey: item.publicKey, status: change.box == nil ? .declined : .shared, box: change.box)
            }
        }
        return requests.filter { $0.from == viewer || $0.to == viewer }
    }
}

struct CheckIn: Identifiable, Decodable {
    typealias Key = Curve25519.KeyAgreement.PrivateKey

    let id: String
    let cid: String
    let from: LabSeat
    let to: LabSeat
    let expiresAt: Date
    let publicKey: Data
    let status: Status?
    let box: Data?

    enum Status: String, Decodable { case declined, shared }

    struct Change: Encodable {
        let action: String
        let id: String
        var to: LabSeat?
        var publicKey: Data?
        var cid: String?
        var box: Data?
    }

    // Bind the sealed pin to the verified request and the two parties. A new
    // request uses a new key. Only the requesting app instance can open it.
    private var context: Data {
        Data("family-nest/checkin/v1/\(id)/\(cid)/\(from.id)/\(to.id)".utf8)
    }

    func share(_ pin: CheckInPin, now: Date = .now) throws -> Change {
        guard status == nil, now < expiresAt, (0...60).contains(now.timeIntervalSince(pin.captured)) else {
            throw FamilyLab.Failure(message: "The request or pin expired. Try a fresh check-in.")
        }
        let recipient = try Curve25519.KeyAgreement.PublicKey(rawRepresentation: publicKey)
        var sender = try HPKE.Sender(recipientKey: recipient, ciphersuite: .Curve25519_SHA256_ChachaPoly, info: context)
        let encrypted = try sender.seal(JSONEncoder().encode(pin))
        return Change(action: "share", id: id, cid: cid, box: sender.encapsulatedKey + encrypted)
    }

    func open(with key: Key, now: Date = .now) throws -> CheckInPin {
        guard status == .shared, let box, box.count > 48, now < expiresAt,
              key.publicKey.rawRepresentation == publicKey else { throw CocoaError(.fileReadCorruptFile) }
        var recipient = try HPKE.Recipient(privateKey: key, ciphersuite: .Curve25519_SHA256_ChachaPoly,
                                           info: context, encapsulatedKey: box.prefix(32))
        let pin = try JSONDecoder().decode(CheckInPin.self, from: recipient.open(box.dropFirst(32)))
        guard (-90...90).contains(pin.latitude), (-180...180).contains(pin.longitude),
              pin.captured >= expiresAt.addingTimeInterval(-960), pin.captured <= now.addingTimeInterval(5) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        return pin
    }
}

#if DEBUG
import CryptoKit
import FamilySignal
import Foundation
import Observation

@MainActor @Observable
final class Conversation {
    // Three independent practice identities. Their Signal stores never cross
    // the bridge, and are discarded on relaunch.
    private struct Phone {
        let signal: LabDevice
        let approval = ApprovalSession.Key()

        init() throws { signal = try LabDevice() }
    }

    private struct Inbox: Decodable {
        let group: String
        let dids: [String: String]
        let messages: [Received]

        struct Received: Decodable {
            let id: String
            let from: LabSeat
            let sender: String
            let receiver: String
            let preKey: Bool
            let ciphertext: Data
        }
    }

    private struct Delivery: Encodable {
        let id: String
        let sender: String
        let group: String
        let envelopes: [Envelope]
        let file: Data?

        struct Envelope: Encodable {
            let to: LabSeat
            let receiver: String
            let preKey: Bool
            let ciphertext: Data
        }
    }

    private var group = ""
    private var dids: [String: String] = [:]
    private var phones: [LabSeat: Phone] = [:]
    private var history: [LabSeat: [FamilyMessage]] = [:]
    private var practiceMail: [LabSeat: [Inbox.Received]] = [:]
    private var practiceBlobs: [String: Data] = [:]
    private var replacement: (subject: LabSeat, phone: Phone, ceremony: ApprovalSession)?
    private(set) var busy = false
    private(set) var problem: String?

    var connected: Bool { !phones.isEmpty }

    func messages(for seat: LabSeat) -> [FamilyMessage] {
        history[seat, default: []].sorted { $0.sent < $1.sent }
    }

    func refresh(_ seat: LabSeat) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do {
            let inbox = try await mailbox(for: seat)
            try receive(inbox, as: seat)
        } catch {
            if !Task.isCancelled { problem = error.localizedDescription }
        }
    }

    private func mailbox(for seat: LabSeat, sending delivery: Delivery? = nil) async throws -> Inbox {
        guard FamilyLab.onPhone else {
            return try await FamilyLab.request("mail", as: seat, change: delivery)
        }
        // No network or PDS credentials for a single-iPhone rehearsal. Deliver
        // ciphertext through the same decryption path as the Spaces lab.
        if let delivery {
            for item in delivery.envelopes {
                practiceMail[item.to, default: []].append(.init(
                    id: delivery.id, from: seat, sender: delivery.sender, receiver: item.receiver,
                    preKey: item.preKey, ciphertext: item.ciphertext))
            }
            practiceBlobs[delivery.id] = delivery.file
        }
        let members = Dictionary(uniqueKeysWithValues: LabSeat.allCases.map { ($0.id, "practice:\($0.id)") })
        return Inbox(group: "practice:family", dids: members, messages: practiceMail.removeValue(forKey: seat) ?? [])
    }

    private func receive(_ inbox: Inbox, as seat: LabSeat) throws {
        if !connected {
            guard Set(inbox.dids.keys) == Set(LabSeat.allCases.map(\.id)),
                  Set(inbox.dids.values).count == LabSeat.allCases.count else { throw ApprovalSession.Failure.invalid }
            let devices = try Dictionary(uniqueKeysWithValues: LabSeat.allCases.map { ($0, try Phone()) })
            for (owner, phone) in devices {
                for (other, peer) in devices where owner != other { try phone.signal.trust(peer.signal) }
            }
            phones = devices
            group = inbox.group
            dids = inbox.dids
        }
        guard inbox.group == group, inbox.dids == dids, let receiver = phones[seat]?.signal else {
            throw FamilyLab.Failure(message: "The group identity changed. Reopen the lab to check the new group.")
        }
        problem = nil
        for delivery in inbox.messages where delivery.receiver == receiver.id {
            guard let sender = phones[delivery.from]?.signal, sender.id == delivery.sender,
                  !history[seat, default: []].contains(where: { $0.id == delivery.id }) else { continue }
            do {
                let data = try receiver.decrypt(delivery.ciphertext, preKey: delivery.preKey, from: sender)
                let message = try JSONDecoder().decode(FamilyMessage.self, from: data)
                guard message.id == delivery.id, message.from == delivery.from else { throw ApprovalSession.Failure.invalid }
                history[seat, default: []].append(message)
            } catch {
                problem = "A delivery could not be verified."
            }
        }
    }

    func send(_ message: FamilyMessage, file: Data? = nil) async throws {
        let seat = message.from
        guard !busy, let sender = phones[seat]?.signal else { throw FamilyLab.Failure(message: "Refresh first.") }
        busy = true
        defer { busy = false }
        let data = try JSONEncoder().encode(message)
        let envelopes = try phones.filter { $0.key != seat }.map { to, peer in
            let sealed = try sender.encrypt(data, for: peer.signal)
            return Delivery.Envelope(to: to, receiver: peer.signal.id, preKey: sealed.preKey, ciphertext: sealed.ciphertext)
        }
        let delivery = Delivery(id: message.id, sender: sender.id, group: group, envelopes: envelopes, file: file)
        let inbox = try await mailbox(for: seat, sending: delivery)
        try receive(inbox, as: seat)
        history[seat, default: []].append(message)
    }

    func download(_ message: FamilyMessage, as seat: LabSeat) async throws -> Data {
        struct Blob: Decodable { let file: Data }
        guard let uuid = UUID(uuidString: message.id) else { throw CocoaError(.fileReadCorruptFile) }
        if FamilyLab.onPhone {
            guard let bytes = practiceBlobs[message.id] else { throw CocoaError(.fileNoSuchFile) }
            return try message.decryptFile(bytes)
        }
        let path = "blob/\(message.from.id)/\(uuid.uuidString.lowercased())"
        let blob: Blob = try await FamilyLab.request(path, as: seat)
        return try message.decryptFile(blob.file)
    }

    func backup(_ seat: LabSeat) throws -> HistoryBackup {
        guard let owner = dids[seat.id] else { throw ApprovalSession.Failure.invalid }
        return try HistoryBackup(messages: messages(for: seat), group: group, owner: owner)
    }

    func restore(_ encrypted: Data, code: String, as seat: LabSeat) throws {
        guard let owner = dids[seat.id] else { throw ApprovalSession.Failure.invalid }
        let archive = try HistoryBackup.open(encrypted, code: code, group: group, owner: owner)
        var ids = Set(messages(for: seat).map(\.id))
        history[seat, default: []].append(contentsOf: archive.filter { ids.insert($0.id).inserted })
    }

    func requestReplacement(_ seat: LabSeat) throws -> ApprovalSession {
        guard !busy, let subject = dids[seat.id], let old = phones[seat] else { throw ApprovalSession.Failure.invalid }
        let phone = try Phone()
        let binding = try JSONEncoder().encode([Data(old.signal.id.utf8), Data(phone.signal.id.utf8),
                                                phone.signal.identity(), phone.approval.publicKey.rawRepresentation])
        let voters = Dictionary(uniqueKeysWithValues: phones.map { (dids[$0.key.id]!, $0.value.approval.publicKey) })
        let session = try ApprovalSession(action: "replace-phone", group: group, subject: subject, binding: binding,
                                          eligible: voters, threshold: 1)
        replacement = (seat, phone, session)
        return session
    }

    func cancelReplacement() { replacement = nil }

    func simulateTap(_ session: ApprovalSession, witnessedBy witness: LabSeat) throws {
        guard !busy, let pending = replacement, pending.ceremony === session, let voter = phones[witness],
              let did = dids[witness.id] else { throw ApprovalSession.Failure.invalid }
        let proof = try voter.approval.signature(for: session.challenge)
        guard try session.accept(member: did, signature: proof) else { return }
        replacement = nil
        for (other, peer) in phones where other != pending.subject {
            try pending.phone.signal.trust(peer.signal)
            try peer.signal.trust(pending.phone.signal)
        }
        phones[pending.subject] = pending.phone
        history[pending.subject] = []
    }
}
#endif

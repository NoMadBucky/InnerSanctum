import CryptoKit
import Foundation

/// The encrypted export contains text history only, never Signal sessions, signing
/// keys, file keys, location history or a login. A separate random code opens it.
struct HistoryBackup {
    let encrypted: Data
    let code: String

    private static func context(group: String, owner: String) -> Data {
        Data("family-nest/text-history/v1/\(group)/\(owner)".utf8)
    }

    init(messages: [FamilyMessage], group: String, owner: String) throws {
        let key = SymmetricKey(size: .bits256)
        let bytes = try JSONEncoder().encode(messages.filter { $0.file == nil })
        let sealed = try AES.GCM.seal(bytes, using: key, authenticating: Self.context(group: group, owner: owner))
        guard let combined = sealed.combined else { throw CocoaError(.fileWriteUnknown) }
        encrypted = combined
        code = key.withUnsafeBytes { Data($0).base64EncodedString() }
    }

    static func open(_ encrypted: Data, code: String, group: String, owner: String) throws -> [FamilyMessage] {
        guard let bytes = Data(base64Encoded: code.trimmingCharacters(in: .whitespacesAndNewlines)),
              bytes.count == 32 else { throw CocoaError(.fileReadCorruptFile) }
        let plain = try AES.GCM.open(.init(combined: encrypted), using: SymmetricKey(data: bytes),
                                     authenticating: context(group: group, owner: owner))
        return try JSONDecoder().decode([FamilyMessage].self, from: plain).filter { $0.file == nil }
    }
}

/// The coordinator pins the eligible, distinct member DIDs and their enrolled
/// keys before a ceremony starts. A proximity gesture alone never grants access.
final class ApprovalSession {
    typealias Key = Curve25519.Signing.PrivateKey
    private let trusted: [String: Curve25519.Signing.PublicKey]
    private let threshold: Int
    private var accepted = Set<String>()
    let expires: Date
    let challenge: Data

    enum Failure: Error { case invalid, closed }

    init(action: String, group: String, subject: String, binding: Data, eligible: [String: Curve25519.Signing.PublicKey],
         threshold: Int, now: Date = .now) throws {
        let voters = eligible.filter { $0.key != subject }
        guard threshold > 0, threshold <= voters.count,
              Set(voters.values.map(\.rawRepresentation)).count == voters.count else { throw Failure.invalid }
        self.threshold = threshold
        trusted = voters
        expires = now.addingTimeInterval(90)
        // A fixed-order transcript covers the action, new keys, electorate, nonce and deadline.
        let fields = ["family-nest/approval/v1", action, group, subject, binding.base64EncodedString(),
                      UUID().uuidString, String(expires.timeIntervalSince1970), String(threshold)]
        let electorate = voters.keys.sorted().flatMap { [$0, voters[$0]!.rawRepresentation.base64EncodedString()] }
        challenge = try JSONEncoder().encode(fields + electorate)
    }

    var code: String {
        let value = SHA256.hash(data: challenge).prefix(4).reduce(UInt64(0)) { ($0 << 8) | UInt64($1) }
        return String(format: "%06llu", value % 1_000_000)
    }

    func accept(member: String, signature: Data, now: Date = .now) throws -> Bool {
        guard now < expires, accepted.count < threshold else { throw Failure.closed }
        guard let key = trusted[member], !accepted.contains(member),
              key.isValidSignature(signature, for: challenge) else { throw Failure.invalid }
        accepted.insert(member)
        return accepted.count == threshold
    }
}

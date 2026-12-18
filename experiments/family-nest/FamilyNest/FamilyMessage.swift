import CryptoKit
import Foundation

struct FamilyMessage: Codable, Identifiable {
    let id: String
    let from: LabSeat
    let sent: Date
    let text: String
    let file: FileKey?

    struct FileKey: Codable {
        let name: String
        let isPhoto: Bool
        let key: Data
    }

    static func attachment(from: LabSeat, name: String, isPhoto: Bool, bytes: Data) throws -> (FamilyMessage, Data) {
        guard (1...1_000_000).contains(bytes.count) else {
            throw FamilyLab.Failure(message: "Choose a file up to 1 MB.")
        }
        let id = UUID().uuidString.lowercased()
        let key = SymmetricKey(size: .bits256)
        let sealed = try AES.GCM.seal(bytes, using: key, authenticating: Data(id.utf8))
        guard let encrypted = sealed.combined else { throw CocoaError(.fileWriteUnknown) }
        let file = FileKey(name: name, isPhoto: isPhoto, key: key.withUnsafeBytes { Data($0) })
        return (FamilyMessage(id: id, from: from, sent: .now, text: "", file: file), encrypted)
    }

    func decryptFile(_ encrypted: Data) throws -> Data {
        guard let file, file.key.count == 32 else { throw CocoaError(.fileReadCorruptFile) }
        return try AES.GCM.open(.init(combined: encrypted), using: SymmetricKey(data: file.key),
                                authenticating: Data(id.utf8))
    }
}

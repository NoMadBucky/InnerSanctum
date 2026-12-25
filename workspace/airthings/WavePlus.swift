import CryptoKit
import Foundation

// Airthings' manufacturer data contains a little-endian serial number.
// The installer shows it only in the local confirmation dialog. Bind later
// reads to both the serial and this Mac's CoreBluetooth peripheral ID.
struct WavePlus {
    let serial: UInt32
    let binding: String

    init?(_ data: Data, identifier: UUID) {
        let bytes = Array(data.prefix(6))
        guard bytes.count == 6, bytes[0] == 0x34, bytes[1] == 0x03 else { return nil }
        let number = bytes.dropFirst(2).reversed().reduce(UInt32(0)) { ($0 << 8) | UInt32($1) }
        guard number / 1_000_000 == 2930 else { return nil }
        serial = number
        let digest = SHA256.hash(data: Data("\(identifier.uuidString):\(number)".utf8))
        binding = digest.map { String(format: "%02x", $0) }.joined()
    }
}

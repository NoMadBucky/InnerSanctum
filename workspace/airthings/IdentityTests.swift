import Foundation

@main
struct IdentityTests {
    static func main() {
        let id = UUID()
        func record(_ number: UInt32) -> Data {
            var bytes = number.littleEndian
            return Data([0x34, 0x03]) + withUnsafeBytes(of: &bytes) { Data($0) } + Data([9, 0])
        }
        let data = record(2_930_123_456)
        let monitor = WavePlus(data, identifier: id)!
        precondition(monitor.serial == 2_930_123_456)
        precondition(monitor.binding.count == 64)
        precondition(WavePlus(data.prefix(6), identifier: id)?.binding == monitor.binding)
        precondition(WavePlus(data, identifier: UUID())?.binding != monitor.binding)
        precondition(WavePlus(record(2_930_123_457), identifier: id)?.binding != monitor.binding)
        precondition(WavePlus(data.prefix(5), identifier: id) == nil)
        precondition(WavePlus(Data([0, 1]) + data.dropFirst(2), identifier: id) == nil)
        for model: UInt32 in [0, 2900, 2920, 2950, 2960] {
            precondition(WavePlus(record(model * 1_000_000), identifier: id) == nil)
        }
    }
}

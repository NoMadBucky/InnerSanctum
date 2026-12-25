#if (NEST_PREVIEW && DEBUG && targetEnvironment(simulator)) || NEST_LARGE_MEDIA_TEST
import Foundation

// A synthetic, uncompressed, 16-bit RGGB sensor chart with a fictional
// location. ImageIO can open this DNG on a simulator without a camera.
// Generate samples at test time instead of shipping a large fixture.
enum SampleDNG {
    static let tag = PhotoLocation(latitude: 21 + 59 / 60.0 + 15.6 / 3600,
                                   longitude: -(159 + 27 / 60.0 + 24 / 3600.0), altitude: 12.25)!

    private static func short(_ values: UInt16...) -> Data {
        values.map(\.littleEndian).withUnsafeBytes { Data($0) }
    }

    private static func long(_ values: Int...) -> Data {
        values.map { UInt32(truncatingIfNeeded: $0).littleEndian }.withUnsafeBytes { Data($0) }
    }

    private typealias Field = (key: UInt16, type: UInt16, bytes: Data)
    private static func directory(_ fields: [Field], at offset: Int) -> Data {
        var table = short(UInt16(fields.count)), extra = Data()
        let start = offset + 6 + 12 * fields.count
        for (key, type, bytes) in fields {
            let width = type == 3 ? 2 : type == 4 ? 4 : type == 5 || type == 10 ? 8 : 1
            table += short(key, type) + long(bytes.count / width)
            if bytes.count > 4 {
                table += long(start + extra.count)
                extra += bytes
                if extra.count.isMultiple(of: 2) == false { extra.append(0) }
            } else {
                table += bytes + Data(count: 4 - bytes.count)
            }
        }
        return table + long(0) + extra
    }

    static func data(width: Int = 1024) -> Data {
        let height = width * 3 / 4, length = width * height * 2
        let gps: [Field] = [
            (0, 1, Data([2, 3, 0, 0])), (1, 2, Data("N\0".utf8)), (2, 5, long(21, 1, 59, 1, 156, 10)),
            (3, 2, Data("W\0".utf8)), (4, 5, long(159, 1, 27, 1, 24, 1)),
            (5, 1, Data([0])), (6, 5, long(1225, 100)),
        ]
        func root(gps: Int, pixels: Int) -> Data {
            let matrix = long(32404, 10000, -15371, 10000, -4985, 10000, -9693, 10000, 18760, 10000,
                              415, 10000, 556, 10000, -2040, 10000, 10572, 10000)
            return directory([
                (254, 4, long(0)), (256, 4, long(width)), (257, 4, long(height)),
                (258, 3, short(16)), (259, 3, short(1)), (262, 3, short(32803)),
                (271, 2, Data("Family Nest\0".utf8)), (272, 2, Data("Sample sensor\0".utf8)),
                (273, 4, long(pixels)), (274, 3, short(1)), (277, 3, short(1)), (278, 4, long(height)),
                (279, 4, long(length)), (284, 3, short(1)), (33421, 3, short(2, 2)),
                (33422, 1, Data([0, 1, 1, 2])), (34853, 4, long(gps)), (50706, 1, Data([1, 4, 0, 0])),
                (50707, 1, Data([1, 1, 0, 0])), (50708, 2, Data("Nest Test CFA\0".utf8)),
                (50710, 1, Data([0, 1, 2])), (50711, 3, short(1)), (50714, 3, short(0)),
                (50717, 4, long(65535)), (50721, 10, matrix), (50728, 5, long(1, 1, 1, 1, 1, 1)),
                (50778, 3, short(21)),
            ], at: 8)
        }
        let start = 8 + root(gps: 0, pixels: 0).count
        let position = directory(gps, at: start)
        var result = Data([73, 73, 42, 0]) + long(8) + root(gps: start, pixels: start + position.count) + position
        result.reserveCapacity(result.count + length)
        let colors = [11000, 40000, 40000, 32500]
        for y in 0..<height {
            let row = (0..<width).map { x in
                let index = 2 * (y % 2) + (x % 2)
                let level = (x * 16 / width) * (y * 12 / height)
                return UInt16(colors[index] + level * 120).littleEndian
            }
            row.withUnsafeBytes { result.append(contentsOf: $0) }
        }
        return result
    }
}
#endif

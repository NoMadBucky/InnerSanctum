import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

// One bounded stdin image, one JSON line and one freshly encoded JPEG on stdout.
let inputLimit = 32 * 1024 * 1024
let edge = 2048

func readInput() throws -> Data {
    var data = Data()
    while let chunk = try FileHandle.standardInput.read(upToCount: min(262144, inputLimit + 1 - data.count)),
          !chunk.isEmpty {
        guard chunk.count <= inputLimit - data.count else { exit(1) }
        data.append(chunk)
    }
    return data
}

// Restrict ImageIO itself before opening the bytes. Its other readers can render documents.
let raster = ["public.jpeg", "public.png", "public.heic", "public.heif", "public.tiff",
              "public.avif", "public.jpeg-xl", "org.webmproject.webp", "com.microsoft.bmp", "com.compuserve.gif"]
guard #available(macOS 14.2, *), let installed = CGImageSourceCopyTypeIdentifiers() as? [String] else { exit(1) }
let allowed = installed.filter { raster.contains($0) || UTType($0)?.conforms(to: .rawImage) == true }
let uncached = [kCGImageSourceShouldCache: false] as CFDictionary
// Without a URL, ImageIO can open an NEF or ARW as a plain TIFF and report
// only the embedded thumbnail. Do not silently accept that fallback.
var hints: [CFString: Any] = [kCGImageSourceShouldCache: false]
if let ext = CommandLine.arguments.dropFirst().first {
    guard let kind = UTType(filenameExtension: ext, conformingTo: .rawImage) else { exit(1) }
    hints[kCGImageSourceTypeIdentifierHint] = kind.identifier
}
guard CGImageSourceSetAllowableTypes(allowed as CFArray) == 0,
      let data = try? readInput(), !data.isEmpty,
      let source = CGImageSourceCreateWithData(data as CFData, hints as CFDictionary),
      let type = CGImageSourceGetType(source) as String?, allowed.contains(type),
      hints[kCGImageSourceTypeIdentifierHint] == nil || UTType(type)?.conforms(to: .rawImage) == true,
      CGImageSourceGetStatus(source) == .statusComplete else { exit(1) }

let index = CGImageSourceGetPrimaryImageIndex(source)
guard index < CGImageSourceGetCount(source),
      let properties = CGImageSourceCopyPropertiesAtIndex(source, index, uncached) as? [CFString: Any],
      let width = properties[kCGImagePropertyPixelWidth] as? Int, (1...32768).contains(width),
      let height = properties[kCGImagePropertyPixelHeight] as? Int, (1...32768).contains(height),
      width * height <= 100_000_000 else { exit(1) }

let options: [CFString: Any] = [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceThumbnailMaxPixelSize: edge,
    kCGImageSourceShouldCacheImmediately: true,
]
guard let image = CGImageSourceCreateThumbnailAtIndex(source, index, options as CFDictionary),
      (1...edge).contains(image.width), (1...edge).contains(image.height),
      let space = CGColorSpace(name: CGColorSpace.sRGB),
      let canvas = CGContext(data: nil, width: image.width, height: image.height, bitsPerComponent: 8,
                             bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
else { exit(1) }

// Only pixels cross into the destination. Flatten alpha and replace any source color profile.
let bounds = CGRect(x: 0, y: 0, width: image.width, height: image.height)
canvas.setFillColor(gray: 1, alpha: 1)
canvas.fill(bounds)
canvas.draw(image, in: bounds)
guard CGImageSourceGetStatusAtIndex(source, index) == .statusComplete,
      let pixels = canvas.makeImage() else { exit(1) }

func encode(_ quality: Double) -> Data? {
    let output = NSMutableData()
    guard let destination = CGImageDestinationCreateWithData(output, "public.jpeg" as CFString, 1, nil)
    else { return nil }
    let settings = [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary
    CGImageDestinationAddImage(destination, pixels, settings)
    guard CGImageDestinationFinalize(destination), output.length <= 4 * 1024 * 1024 else { return nil }
    return output as Data
}

func text(_ value: Any?) -> String? {
    guard let string = value as? String, string.utf8.count <= 255 else { return nil }
    return string
}

let tiff = properties[kCGImagePropertyTIFFDictionary] as? [CFString: Any]
let exif = properties[kCGImagePropertyExifDictionary] as? [CFString: Any]
let fields: [String: Any?] = [
    "width": width, "height": height, "orientation": properties[kCGImagePropertyOrientation] as? Int,
    "make": text(tiff?[kCGImagePropertyTIFFMake]), "model": text(tiff?[kCGImagePropertyTIFFModel]),
    "lens": text(exif?[kCGImagePropertyExifLensModel]),
    "original": text(exif?[kCGImagePropertyExifDateTimeOriginal]),
    "offset": text(exif?[kCGImagePropertyExifOffsetTimeOriginal]),
]
guard let header = try? JSONSerialization.data(withJSONObject: fields.compactMapValues { $0 }),
      header.count <= 4096, let jpeg = encode(0.84) ?? encode(0.65) else { exit(1) }
FileHandle.standardOutput.write(header)
FileHandle.standardOutput.write(Data([10]))
FileHandle.standardOutput.write(jpeg)

#if NEST_PREVIEW && os(iOS)
import CoreTransferable
import ImageIO
import UIKit
import UniformTypeIdentifiers

// PhotosPicker grants access to just the user's selection. Check the size
// of the provider's temporary file before reading a potentially large movie.
struct AlbumSelection: Transferable {
    static let limit = TripStore.mediaLimit
    let bytes: Data
    let video: Bool
    var location: PhotoLocation?
    var raw: Data?
    var oversizedMovie: RecordedMovie?
    var capturedAt: Date?
    // Keep compressed originals for storage and export. Review and zoom
    // share one orientation-correct display image, decoded off the UI thread.
    var preview: UIImage?

    private static func read(_ url: URL, video: Bool) throws -> Self {
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        let length = try file.seekToEnd()
        guard length <= limit else { throw CocoaError(.fileReadTooLarge) }
        try file.seek(toOffset: 0)
        guard let data = try file.read(upToCount: limit + 1), !data.isEmpty, data.count == length else {
            throw CocoaError(.fileReadCorruptFile)
        }
        if video { return Self(bytes: data, video: true) }
        // Export the display image, including orientation, without the
        // original HEIC container, location tags or Live Photo companion.
        guard let preview = image(data, pixels: 2560, forDisplay: true),
              let jpeg = preview.jpegData(compressionQuality: 0.9) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        return Self(bytes: jpeg, video: false, preview: preview)
    }

    private static func image(_ data: Data, pixels: Int, embedded: Bool = false, forDisplay: Bool = false) -> UIImage? {
        var options: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: !embedded,
                                       kCGImageSourceCreateThumbnailFromImageIfAbsent: embedded,
                                       kCGImageSourceCreateThumbnailWithTransform: true,
                                       kCGImageSourceThumbnailMaxPixelSize: pixels]
        // Avoid a full-size decoded copy alongside the thumbnail.
        let sourceOptions = [kCGImageSourceShouldCache: false] as CFDictionary
        if forDisplay { options[kCGImageSourceShouldCacheImmediately] = true }
        guard !data.isEmpty, !Task.isCancelled,
              let source = CGImageSourceCreateWithData(data as CFData, sourceOptions),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        return UIImage(cgImage: image)
    }

    static func thumbnail(_ data: Data) -> UIImage? { image(data, pixels: 186, forDisplay: true) }

    @concurrent static func sharedPreview(_ data: Data) async -> UIImage? {
        image(data, pixels: 320, forDisplay: true)
    }

    @concurrent static func reopened(_ bytes: Data, item: TripWork.Media) async -> Self {
        Self(bytes: bytes, video: item.video, location: item.location, capturedAt: item.capturedAt,
             preview: item.video ? nil : image(bytes, pixels: 4096, forDisplay: true))
    }

    @concurrent static func captured(_ image: UIImage, location: PhotoLocation? = nil, at date: Date = .now) async -> Self {
        // Start with pixels and orientation alone. Keep the tag separately
        // so sharing without location never uploads the original metadata.
        let clean = image.cgImage.map { UIImage(cgImage: $0, scale: image.scale, orientation: image.imageOrientation) }
        var jpeg = (clean ?? image).jpegData(compressionQuality: 0.9) ?? Data()
        if jpeg.count > limit { jpeg = Self.image(jpeg, pixels: 4096)?.jpegData(compressionQuality: 0.9) ?? jpeg }
        return Self(bytes: jpeg, video: false, location: location, capturedAt: date,
                    preview: Self.image(jpeg, pixels: 4096, forDisplay: true))
    }

    // AVFoundation delivers the two resources separately, in either order.
    // Only the processed, orientation-correct JPEG can be shared. Even when
    // processing fails, allow the family to recover a valid RAW original.
    @concurrent static func cameraPair(dng: Data?, jpeg: Data?, location: PhotoLocation?, at date: Date = .now) async -> Self? {
        let raw = dng.flatMap { $0.isEmpty ? nil : $0 }
        let preview = jpeg.flatMap { image($0, pixels: 2560, forDisplay: true) }
            ?? raw.flatMap { image($0, pixels: 2560, embedded: true, forDisplay: true) }
        let bytes = preview?.jpegData(compressionQuality: 0.9) ?? Data()
        guard raw != nil || !bytes.isEmpty else { return nil }
        return Self(bytes: bytes, video: false, location: location, raw: raw, capturedAt: date, preview: preview)
    }

    @concurrent static func received(_ bytes: Data, video: Bool) async throws -> Self {
        if video { return Self(bytes: bytes, video: true) }
        guard let source = CGImageSourceCreateWithData(bytes as CFData, nil),
              let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as NSDictionary? else {
            throw CocoaError(.fileReadCorruptFile)
        }
        let gps = properties[kCGImagePropertyGPSDictionary] as? NSDictionary
        // A downloaded photo can be kept and shared again. A prior sender's
        // choice must never silently carry through to that new share.
        let clean = gps == nil ? bytes : try PhotoLocation.jpeg(bytes, location: nil)
        guard let preview = image(clean, pixels: 4096, forDisplay: true) else { throw CocoaError(.fileReadCorruptFile) }
        return Self(bytes: clean, video: false, location: PhotoLocation(gps: gps), preview: preview)
    }

    @concurrent func forPhotos() async throws -> Data {
        guard let location, !video else { return bytes }
        return try PhotoLocation.jpeg(bytes, location: location)
    }

    @concurrent static func captured(_ movie: URL) async throws -> Self {
        do {
            let result = try read(movie, video: true)
            try? FileManager.default.removeItem(at: movie)
            return result
        } catch CocoaError.fileReadTooLarge {
            return Self(bytes: Data(), video: true, oversizedMovie: try RecordedMovie(movie))
        }
    }

    @concurrent static func imported(_ url: URL) async throws -> Self {
        let type = try url.resourceValues(forKeys: [.contentTypeKey]).contentType
        return try read(url, video: type?.conforms(to: .movie) == true)
    }

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(importedContentType: .movie) { try read($0.file, video: true) }
        FileRepresentation(importedContentType: .image) { try read($0.file, video: false) }
    }
}

// A long scroll must not decrypt a full-size photo for every visible
// row at once. Each login gets a small, evictable cache of display pixels.
actor LocalPreviews {
    private let cache = NSCache<NSUUID, UIImage>()

    init() { cache.countLimit = 32 }

    func thumbnail(_ file: TripVault.ProtectedFile, id: UUID) -> UIImage? {
        guard !Task.isCancelled else { return nil }
        if let known = cache.object(forKey: id as NSUUID) { return known }
        return autoreleasepool {
            guard let bytes = try? file.read(), bytes.count <= AlbumSelection.limit,
                  let image = AlbumSelection.thumbnail(bytes) else { return nil }
            cache.setObject(image, forKey: id as NSUUID)
            return image
        }
    }
}

// A new recording can exceed the transfer limit even within 60 seconds.
// Keep the only copy available for direct Photos export without loading it
// into memory. The normal playback cleanup also catches an interrupted run.
final class RecordedMovie: Sendable {
    let url: URL

    init(_ source: URL) throws {
        url = AlbumPlayback.movieURL()
        try FileManager.default.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: source.path)
        try FileManager.default.moveItem(at: source, to: url)
    }

    deinit { try? FileManager.default.removeItem(at: url) }
}

// AVPlayer needs a file URL. Only its short-lived, protected copy belongs
// here. Clear leftovers after a crash before restoring any signed-in view.
enum AlbumPlayback {
    static func movieURL() -> URL {
        FileManager.default.temporaryDirectory
            .appendingPathComponent("nest-album-\(UUID().uuidString).mov")
    }

    @concurrent static func temporaryMovie(_ data: Data) async throws -> URL {
        let url = movieURL()
        try Task.checkCancellation()
        try data.write(to: url, options: [.atomic, .completeFileProtection])
        return url
    }

    static func clean() {
        let files = FileManager.default
        guard let entries = try? files.contentsOfDirectory(at: files.temporaryDirectory,
                                                           includingPropertiesForKeys: nil) else { return }
        for url in entries where url.lastPathComponent.hasPrefix("nest-album-") && url.pathExtension == "mov" {
            let id = url.deletingPathExtension().lastPathComponent.dropFirst("nest-album-".count)
            if UUID(uuidString: String(id)) != nil { try? files.removeItem(at: url) }
        }
    }
}
#endif

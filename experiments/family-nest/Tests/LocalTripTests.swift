import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers
#if os(iOS)
import CoreLocation
import UIKit
#endif

private struct Login: Decodable {
    let token, person: String
    let account: UUID
    let expires: TimeInterval
    var profile: FamilyIdentity.Profile { .init(account: account, person: person, did: nil, expires: expires) }
    var bytes: Data { Data(token.utf8) }
}

private struct Fixture: Decodable {
    let dir: String
    let port: Int
    let member, admin: Login
}

// Exercise the actual HTTP client, including status translation, with a
// disconnected transport and a lost reply after each kind of server commit.
private actor Wire {
    let port: Int
    var available = true
    var lost: Set<String> = []
    var parts = 0
    var resumes = 0
    var unchanged = 0
    var sameChat = 0
    var loseNextPart = false
    var tags: [PhotoLocation] = []
    private var hold: (route: String, arrived: AsyncStream<Void>.Continuation, resume: AsyncStream<Void>)?

    init(_ port: Int) { self.port = port }
    func connect(_ value: Bool) { available = value }
    func interrupt() { lost = ["plans", "chat", "album"] }
    func interruptMedia(final: Bool) {
        if final { lost.insert("album") }
        else { loseNextPart = true }
    }

    // Return a deterministic gate so a second request or sign-out can run
    // while the first response is in flight. No sleeps or live network.
    func holdReply(_ route: String) -> (AsyncStream<Void>, AsyncStream<Void>.Continuation) {
        let (start, arrived) = AsyncStream.makeStream(of: Void.self)
        let (resume, release) = AsyncStream.makeStream(of: Void.self)
        hold = (route, arrived, resume)
        return (start, release)
    }

    func send(_ request: URLRequest) async throws -> Data {
        guard available else { throw URLError(.notConnectedToInternet) }
        let url = request.url!
        precondition(url.host == "trip.invalid" && request.httpMethod == "POST")
        precondition(request.value(forHTTPHeaderField: "Cookie") == nil)
        var local = request
        local.url = URL(string: "http://127.0.0.1:\(port)\(url.path)")!
        let data = try await FamilyIdentity.fetch(local)
        let body = try JSONSerialization.jsonObject(with: request.httpBody!) as! [String: Any]
        if let gate = hold, gate.route == url.lastPathComponent ||
            (gate.route == "chat-send" && url.lastPathComponent == "chat" && body["nonce"] != nil) {
            hold = nil
            gate.arrived.finish()
            for await _ in gate.resume { break }
        }
        var commit = body["nonce"] != nil
        if url.lastPathComponent == "chat", body["known"] != nil,
           let reply = try JSONSerialization.jsonObject(with: data) as? [String: Any], reply["unchanged"] as? Bool == true {
            precondition(reply["messages"] == nil)
            sameChat += 1
        }
        if body["action"] as? String == "resume" { resumes += 1 }
        if body["action"] as? String == "list", body["known"] != nil,
           let reply = try JSONSerialization.jsonObject(with: data) as? [String: Any], reply["unchanged"] as? Bool == true {
            precondition(reply["items"] == nil)
            unchanged += 1
        }
        if body["action"] as? String == "part" {
            parts += 1
            precondition(body["capturedAt"] == nil)
            let bytes = Data(base64Encoded: body["data"] as! String)!
            precondition(bytes.range(of: Data("Nest Test CFA".utf8)) == nil)
            precondition(bytes.range(of: Data("Exif\0\0".utf8)) == nil)
            if let gps = body["cameraGPS"] {
                precondition(body["kind"] as? String == "photo" && (body["offset"] as! Int) + bytes.count == body["size"] as! Int)
                tags.append(try JSONDecoder().decode(PhotoLocation.self, from: JSONSerialization.data(withJSONObject: gps)))
            }
            let reply = try JSONSerialization.jsonObject(with: data) as! [String: Any]
            commit = reply["next"] as? Int == body["size"] as? Int
            if !commit && loseNextPart {
                loseNextPart = false
                throw URLError(.networkConnectionLost)
            }
        }
        if commit && lost.remove(url.lastPathComponent) != nil { throw URLError(.networkConnectionLost) }
        return data
    }
}

private final class Device {
    let root: URL
    var keys: [String: Data] = [:]
    var token: Data?
    var storageLocked = false
    var workLocked = false
    let identity: FamilyIdentity

    init(_ dir: String, _ wire: Wire) {
        root = URL(fileURLWithPath: dir)
        identity = FamilyIdentity(clientID: "123-test.apps.googleusercontent.com", origin: "https://trip.invalid",
                                  load: { try await wire.send($0) })!
    }

    func vault(_ name: String) -> TripVault {
        TripVault(folder: root.appending(path: name, directoryHint: .isDirectory),
                  readKey: {
                      if self.storageLocked || (self.workLocked && name != "cache") { throw CocoaError(.fileReadNoPermission) }
                      return self.keys[name]
                  }, writeKey: { self.keys[name] = $0 }, removeKey: { self.keys[name] = nil })
    }

    @MainActor func open(_ login: Login) throws -> TripStore {
        token = login.bytes
        let cache = vault("cache")
        return TripStore(identity: identity, profile: login.profile, token: login.bytes, cache: cache,
                         currentToken: { self.token }, vaultForWork: vault, saved: try cache.load(token: login.bytes))
    }
}

@main
enum LocalTripTests {
    private static func properties(_ data: Data) -> NSDictionary {
        let source = CGImageSourceCreateWithData(data as CFData, nil)!
        return CGImageSourceCopyPropertiesAtIndex(source, 0, nil)! as NSDictionary
    }

    private static func verifyGPS(_ data: Data, _ tag: PhotoLocation) {
        let gps = properties(data)[kCGImagePropertyGPSDictionary] as! NSDictionary
        let latitude = gps[kCGImagePropertyGPSLatitude] as! Double
        let longitude = gps[kCGImagePropertyGPSLongitude] as! Double
        precondition(abs(latitude - abs(tag.latitude)) < 0.000001 && abs(longitude - abs(tag.longitude)) < 0.000001)
        precondition(gps[kCGImagePropertyGPSLatitudeRef] as? String == (tag.latitude < 0 ? "S" : "N"))
        precondition(gps[kCGImagePropertyGPSLongitudeRef] as? String == (tag.longitude < 0 ? "W" : "E"))
        if let height = tag.altitude {
            precondition(abs((gps[kCGImagePropertyGPSAltitude] as! Double) - abs(height)) < 0.01)
            precondition(gps[kCGImagePropertyGPSAltitudeRef] as? Int == (height < 0 ? 1 : 0))
        } else { precondition(gps[kCGImagePropertyGPSAltitude] == nil) }
    }

    #if os(iOS)
    private static func verifyCamera(_ original: Data) async throws {
        let tag = PhotoLocation(latitude: -33.456789, longitude: 120.125, altitude: -2.25)!
        let untagged = try PhotoLocation.jpeg(original, location: nil)
        for position in [tag, PhotoLocation(latitude: 21.987654, longitude: -159.456789, altitude: 123.45)!,
                         PhotoLocation(latitude: 0, longitude: 0)!] {
            let withGPS = try PhotoLocation.jpeg(untagged, location: position)
            verifyGPS(withGPS, position)
            precondition(properties(withGPS)[kCGImagePropertyOrientation] as? Int == 6)
            let separated = try await AlbumSelection.received(withGPS, video: false)
            precondition(properties(separated.bytes)[kCGImagePropertyOrientation] as? Int == 6)
            precondition(properties(separated.bytes)[kCGImagePropertyGPSDictionary] == nil && separated.capturedAt == nil)
            precondition(separated.preview?.size == CGSize(width: 2400, height: 3200))
            precondition(separated.preview?.imageOrientation == .up)
            verifyGPS(try await separated.forPhotos(), position)
            let settings = position.cameraMetadata as NSDictionary
            precondition(PhotoLocation(gps: settings[kCGImagePropertyGPSDictionary] as? NSDictionary) == position)
            let asset = position.assetLocation
            precondition(asset.coordinate.longitude == position.longitude && asset.coordinate.latitude == position.latitude)
            precondition(asset.horizontalAccuracy >= 0 && (asset.verticalAccuracy >= 0) == (position.altitude != nil))
            precondition(CameraLocation.position(settings, samples: [], precise: true) == position)
            precondition(CameraLocation.position(settings, samples: [], precise: false) == nil)
        }
        let capture = await AlbumSelection.captured(UIImage(data: original)!, location: tag)
        precondition(capture.location == tag && properties(capture.bytes)[kCGImagePropertyGPSDictionary] == nil)
        precondition(capture.bytes.range(of: Data("SampleOriginalOnly".utf8)) == nil)
        precondition(properties(capture.bytes)[kCGImagePropertyOrientation] as? Int == 6)
        precondition(capture.preview?.size == CGSize(width: 2400, height: 3200))
        precondition(capture.preview?.imageOrientation == .up)
        verifyGPS(try await capture.forPhotos(), tag)

        let shutter = try Date("2031-03-01T22:30:00Z", strategy: .iso8601)
        let metadata = [kCGImagePropertyExifDictionary: [
            kCGImagePropertyExifDateTimeOriginal: "2031:03:01 12:30:00", kCGImagePropertyExifOffsetTimeOriginal: "-10:00",
        ]] as NSDictionary
        func fix(_ offset: Double, accuracy: Double = 3) -> CLLocation {
            CLLocation(coordinate: .init(latitude: 21.75, longitude: -159.125 + offset / 1000), altitude: 4.5,
                       horizontalAccuracy: accuracy, verticalAccuracy: 1, timestamp: shutter.addingTimeInterval(offset))
        }
        let fixes = [fix(-16), fix(-1), fix(0, accuracy: -1), fix(0, accuracy: 6000), fix(2), fix(90)]
        let review = shutter.addingTimeInterval(90)
        precondition(CameraLocation.shutterTime(metadata, now: review) == shutter)
        precondition(CameraLocation.shutterTime(nil, now: review) == review)
        let off = await AlbumSelection.captured(UIImage(data: original)!, at: shutter)
        precondition(off.capturedAt == shutter && off.location == nil)
        precondition(properties(off.bytes)[kCGImagePropertyGPSDictionary] == nil)
        let expected = PhotoLocation(latitude: 21.75, longitude: -159.126, altitude: 4.5)!
        precondition(CameraLocation.position(metadata, samples: fixes, precise: true, now: review) == expected)
        let approximate = CameraLocation.position(metadata, samples: fixes, precise: false, now: review)
        precondition(approximate?.altitude == nil && approximate?.latitude == expected.latitude)
        precondition(CameraLocation.position(nil, samples: [fix(3), fix(-16)], precise: true, now: shutter) == nil)
        precondition(CameraLocation.position(metadata, samples: [fix(90)], precise: true, now: review) == nil)
        let jpegOnly = await AlbumSelection.cameraPair(dng: nil, jpeg: original, location: tag, at: shutter)
        precondition(jpegOnly?.raw == nil && jpegOnly?.bytes.isEmpty == false && jpegOnly?.capturedAt == shutter)
        precondition(jpegOnly?.preview?.size == CGSize(width: 1920, height: 2560))
        let shared = await AlbumSelection.sharedPreview(original)
        precondition(shared?.size == CGSize(width: 240, height: 320))
        let failed = await AlbumSelection.cameraPair(dng: nil, jpeg: nil, location: tag)
        precondition(failed == nil)
        #if NEST_LARGE_MEDIA_TEST
        let dng = SampleDNG.data()
        verifyGPS(dng, SampleDNG.tag)
        let pair = await AlbumSelection.cameraPair(dng: dng, jpeg: original, location: SampleDNG.tag)!
        precondition(pair.raw == dng && pair.bytes.starts(with: [255, 216]))
        precondition(properties(pair.bytes)[kCGImagePropertyGPSDictionary] == nil)
        precondition(properties(pair.bytes)[kCGImagePropertyPixelHeight] as? Int == 2560)
        verifyGPS(try await pair.forPhotos(), SampleDNG.tag)
        let fallback = await AlbumSelection.cameraPair(dng: dng, jpeg: nil, location: SampleDNG.tag)!
        precondition(fallback.raw == dng && fallback.bytes.starts(with: [255, 216]))
        precondition(properties(fallback.bytes)[kCGImagePropertyGPSDictionary] == nil)
        precondition(fallback.preview != nil)
        // A full-resolution camera JPEG is retained for export even when
        // the app uses a smaller image to bound display memory.
        let canvas = CGContext(data: nil, width: 5120, height: 3840, bitsPerComponent: 8, bytesPerRow: 0,
                               space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        let large = await AlbumSelection.captured(UIImage(cgImage: canvas.makeImage()!), at: shutter)
        precondition(properties(large.bytes)[kCGImagePropertyPixelWidth] as? Int == 5120)
        precondition(large.preview?.size == CGSize(width: 4096, height: 3072))
        let item = TripWork.Media(video: false, created: .now, state: .saved, capturedAt: shutter)
        let reopened = await AlbumSelection.reopened(large.bytes, item: item)
        precondition(reopened.preview?.size == large.preview?.size && reopened.capturedAt == shutter)
        precondition(reopened.bytes == large.bytes && reopened.raw == nil)
        #endif
    }

    private static func verifyImports(_ dir: String) async throws {
        let root = URL(fileURLWithPath: dir, isDirectory: true)
        let canvas = CGContext(data: nil, width: 3200, height: 2400, bitsPerComponent: 8, bytesPerRow: 0,
                               space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        canvas.setFillColor(red: 0.1, green: 0.3, blue: 0.5, alpha: 1)
        canvas.fill(CGRect(x: 0, y: 0, width: 3200, height: 2400))
        let properties: [CFString: Any] = [
            kCGImagePropertyOrientation: 6,
            kCGImagePropertyGPSDictionary: [
                kCGImagePropertyGPSLatitude: 42.0, kCGImagePropertyGPSLatitudeRef: "N",
                kCGImagePropertyGPSLongitude: 101.0, kCGImagePropertyGPSLongitudeRef: "E",
            ],
            kCGImagePropertyTIFFDictionary: [kCGImagePropertyTIFFArtist: "SampleOriginalOnly"],
        ]
        for type in [UTType.heic, .jpeg] {
            let url = root.appending(path: "rotated." + type.preferredFilenameExtension!)
            let output = CGImageDestinationCreateWithURL(url as CFURL, type.identifier as CFString, 1, nil)!
            CGImageDestinationAddImage(output, canvas.makeImage()!, properties as CFDictionary)
            precondition(CGImageDestinationFinalize(output))
            let original = CGImageSourceCreateWithURL(url as CFURL, nil)!
            let before = CGImageSourceCopyPropertiesAtIndex(original, 0, nil) as! [CFString: Any]
            precondition(before[kCGImagePropertyGPSDictionary] != nil && before[kCGImagePropertyOrientation] as? Int == 6)
            if type == .jpeg { try await verifyCamera(Data(contentsOf: url)) }
            let selected = try await AlbumSelection.imported(url)
            precondition(!selected.video && selected.location == nil && selected.raw == nil && selected.bytes.starts(with: [255, 216]))
            let image = CGImageSourceCreateWithData(selected.bytes as CFData, nil)!
            let after = CGImageSourceCopyPropertiesAtIndex(image, 0, nil) as! [CFString: Any]
            precondition(after[kCGImagePropertyGPSDictionary] == nil)
            precondition(selected.bytes.range(of: Data("SampleOriginalOnly".utf8)) == nil)
            precondition(after[kCGImagePropertyPixelHeight] as? Int == 2560 && after[kCGImagePropertyPixelWidth] as? Int == 1920)
            precondition(selected.preview?.cgImage?.height == 2560 && selected.preview?.cgImage?.width == 1920)
            let preview = AlbumSelection.thumbnail(selected.bytes)
            precondition(preview?.cgImage?.height == 186)
        }
        let url = root.appending(path: "clip.mov")
        let movie = try await AlbumSelection.imported(url)
        let original = try Data(contentsOf: url)
        precondition(movie.video && movie.bytes == original)
        let capture = root.appending(path: "capture.mov")
        try original.write(to: capture)
        let recorded = try await AlbumSelection.captured(capture)
        precondition(recorded.video && recorded.bytes == original && !FileManager.default.fileExists(atPath: capture.path))
        let huge = root.appending(path: "large.mov")
        try Data().write(to: huge)
        let file = try FileHandle(forWritingTo: huge)
        try file.truncate(atOffset: UInt64(TripStore.mediaLimit) + 1)
        try file.close()
        do { _ = try await AlbumSelection.imported(huge); preconditionFailure() } catch CocoaError.fileReadTooLarge {}
        var recovery: AlbumSelection? = try await AlbumSelection.captured(huge)
        let retained = recovery!.oversizedMovie!.url
        precondition(recovery!.video && recovery!.bytes.isEmpty && !FileManager.default.fileExists(atPath: huge.path))
        let count = try retained.resourceValues(forKeys: [.fileSizeKey]).fileSize
        precondition(count == TripStore.mediaLimit + 1)
        recovery = nil
        precondition(!FileManager.default.fileExists(atPath: retained.path))
        try Data().write(to: capture)
        do { _ = try await AlbumSelection.captured(capture); preconditionFailure() } catch CocoaError.fileReadCorruptFile {}
        precondition(FileManager.default.fileExists(atPath: capture.path))
        let broken = root.appending(path: "broken.jpg")
        try Data("not an image".utf8).write(to: broken)
        do { _ = try await AlbumSelection.imported(broken); preconditionFailure() } catch CocoaError.fileReadCorruptFile {}
    }
    #endif

    private static func verifySealed(_ root: URL, excluding content: [Data]) throws {
        for case let file as URL in FileManager.default.enumerator(at: root, includingPropertiesForKeys: nil)!
        where file.pathExtension == "sealed" {
            let data = try Data(contentsOf: file)
            for value in content { precondition(data.range(of: value) == nil) }
        }
    }

    @MainActor private static func verifyCameraDelivery(_ device: Device, login: Login, alternate: Login, other: TripStore,
                                                        wire: Wire, jpeg: Data) async throws {
        let tag = PhotoLocation(latitude: -32.123456, longitude: 142.987654, altitude: -0.75)!
        precondition(PhotoLocation(latitude: .nan, longitude: 1) == nil)
        precondition(PhotoLocation(latitude: 60, longitude: -181) == nil)
        precondition(PhotoLocation(latitude: 0, longitude: 0, altitude: .infinity)?.altitude == nil)
        var store = try device.open(login)
        await store.synchronize()
        let scope = "\(login.account.uuidString)/\(store.trip!.tripID!)"
        let vault = device.vault(scope)
        do { try await store.keep(jpeg, video: true, share: true, location: tag); preconditionFailure() }
        catch FamilyIdentity.Failure.invalid {}
        do { try await store.keep(jpeg, video: false, share: true, includeLocation: true); preconditionFailure() }
        catch FamilyIdentity.Failure.invalid {}
        let privateID = try await store.keep(jpeg, video: false, share: true, location: tag)
        try store.pauseShare(privateID)
        do { try store.share(privateID, includeLocation: true); preconditionFailure() } catch FamilyIdentity.Failure.conflict {}
        try store.share(privateID)
        await store.uploadQueued()
        precondition(store.work.media.first?.state == .shared && store.work.media.first?.location == tag)
        await other.refreshAlbum()
        let privateShare = other.album.items[0]
        let privateDownload = try await other.download(privateShare)
        precondition(properties(privateDownload)[kCGImagePropertyGPSDictionary] == nil)
        let initialTags = await wire.tags
        precondition(initialTags.isEmpty)
        try await other.removeShared(privateShare)
        try store.removeLocal(privateID)
        #if NEST_LARGE_MEDIA_TEST
        // Larger than a full album transfer, with actual 16-bit samples.
        let original = SampleDNG.data(width: 5120)
        precondition(original.count > TripStore.mediaLimit)
        let source = CGImageSourceCreateWithData(original as CFData, nil)!
        precondition(CGImageSourceGetType(source) as String? == UTType(filenameExtension: "dng")!.identifier)
        verifyGPS(original, SampleDNG.tag)
        let rawOnly = try await store.keep(Data(), video: false, share: false, location: SampleDNG.tag, raw: original)
        do { try store.share(rawOnly); preconditionFailure() } catch FamilyIdentity.Failure.conflict {}
        let onlyCopy = try await store.rawPhoto(rawOnly)
        precondition(onlyCopy == original)
        try store.removeLocal(rawOnly)
        do { try await store.keep(Data(), video: false, share: true, raw: original); preconditionFailure() }
        catch FamilyIdentity.Failure.invalid {}
        do { try await store.keep(jpeg, video: true, share: false, raw: original); preconditionFailure() }
        catch FamilyIdentity.Failure.invalid {}
        let raw: Data? = original
        let position = SampleDNG.tag
        #else
        let raw: Data? = nil
        let position = tag
        #endif
        let start = ContinuousClock.now
        let id = try await store.keep(jpeg, video: false, share: false, location: position, raw: raw)
        if let raw {
            let timing = "\(raw.count)-byte DNG and JPEG protected save: \(ContinuousClock.now - start).\n"
            FileHandle.standardError.write(Data(timing.utf8))
        }
        try store.share(id, includeLocation: true)
        await wire.interruptMedia(final: false)
        await store.uploadQueued()
        precondition(store.work.media.first?.finalAttempted == false)
        try store.pauseShare(id)
        store = try device.open(login)
        let row = store.work.media.first!
        precondition(row.state == .paused && row.location == position && row.includeLocation == true)
        precondition(row.rawByteCount == raw?.count && row.byteCount == jpeg.count)
        try verifySealed(device.root, excluding: [Data("latitude".utf8), Data("Nest Test CFA".utf8), jpeg.prefix(128)])
        try store.share(id)
        await wire.interruptMedia(final: true)
        await store.uploadQueued()
        precondition(store.work.media.first?.finalAttempted == true && store.work.queued == 1)
        store = try device.open(login)
        await store.uploadQueued()
        let sentTags = await wire.tags
        precondition(sentTags == [position] && store.work.media.first?.state == .shared)
        await other.refreshAlbum()
        let shared = other.album.items[0]
        precondition(shared.id == id.uuidString.lowercased() && shared.kind == "photo")
        precondition(properties(shared.thumbnail)[kCGImagePropertyGPSDictionary] == nil)
        let bytes = try await other.download(shared)
        precondition(bytes.starts(with: [255, 216]) && bytes.count < jpeg.count)
        verifyGPS(bytes, position)
        #if os(iOS)
        let separated = try await AlbumSelection.received(bytes, video: false)
        precondition(separated.location != nil && properties(separated.bytes)[kCGImagePropertyGPSDictionary] == nil)
        verifyGPS(try await separated.forPhotos(), position)
        #endif
        try await other.removeShared(shared)
        await store.refreshAlbum()
        precondition(store.work.media.first?.state == .removed)
        if let raw {
            let again = try await store.rawPhoto(id)
            precondition(again == raw)
            // JPEG damage must not prevent recovery of the DNG.
            try vault.remove(row.filename)
            let recovered = try await store.rawPhoto(id)
            precondition(recovered == raw)
            let url = vault.folder.appending(path: row.rawFilename + ".sealed")
            try Data([0, 1]).write(to: url)
            do { _ = try await store.rawPhoto(id); preconditionFailure() } catch CocoaError.fileReadCorruptFile {}
        }
        try store.removeLocal(id)
        for name in row.files {
            precondition(!FileManager.default.fileExists(atPath: vault.folder.appending(path: name + ".sealed").path))
        }
        // Expire the session on this actor before its already-authorized
        // camera write can start. Neither the old session nor a different
        // member can see the shot, and it must never enter the upload queue.
        try store.saveDraft(.init(text: "Keep my draft too"))
        let shutter = Date(timeIntervalSince1970: 1757416920)
        let save = try store.saveCapture(jpeg, video: false, location: position, raw: raw, capturedAt: shutter)
        try store.close(discardWork: false)
        device.token = nil
        let rescued = try await save.value
        precondition(store.work.empty && store.trip == nil)
        do { _ = try await store.localMedia(rescued); preconditionFailure() } catch is CancellationError {}
        try verifySealed(device.root, excluding: [Data("latitude".utf8), Data("Nest Test CFA".utf8), jpeg.prefix(128)])
        let stranger = try device.open(alternate)
        await stranger.synchronize()
        precondition(stranger.work.empty)
        try stranger.close(discardWork: true)
        store = try device.open(login)
        precondition(store.work.empty)
        await store.synchronize()
        let recovered = store.work.media.first!
        precondition(recovered.id == rescued && recovered.location == position && recovered.state == .saved)
        precondition(recovered.includeLocation == false && recovered.capturedAt == shutter)
        precondition(store.work.queued == 0 && store.work.media.count == 1)
        precondition(store.work.draft?.text == "Keep my draft too")
        let recoveredPhoto = try await store.localMedia(rescued)
        precondition(recoveredPhoto == jpeg)
        #if os(iOS)
        let preview = await store.localThumbnail(rescued)
        precondition(preview?.cgImage?.width == 186)
        device.workLocked = true
        let protectedPreview = await store.localThumbnail(rescued)
        precondition(protectedPreview == nil)
        device.workLocked = false
        #endif
        if let raw {
            let recoveredRAW = try await store.rawPhoto(rescued)
            precondition(recoveredRAW == raw)
        }
        let receipt = vault.folder.appending(path: recovered.captureReceipt + ".sealed")
        precondition(!FileManager.default.fileExists(atPath: receipt.path))

        // A crash after the index write can leave a duplicate receipt.
        // Bad receipts are isolated: preserve the inaccessible original,
        // refuse sharing state, and keep ordinary edits and chat writable.
        let binding = Data(scope.utf8)
        let encoded = try JSONEncoder().encode(recovered)
        try vault.write(encoded, name: recovered.captureReceipt, binding: binding)
        var unsafe = recovered
        unsafe.id = UUID()
        unsafe.state = .queued
        unsafe.includeLocation = true
        try vault.write(try JSONEncoder().encode(unsafe), name: unsafe.captureReceipt, binding: binding)
        var damaged = recovered
        damaged.id = UUID()
        try vault.write(jpeg, name: damaged.filename, binding: binding)
        try vault.write(Data([1]), name: damaged.captureReceipt, binding: binding)
        store = try device.open(login)
        precondition(store.writable && store.storageIssue != nil)
        precondition(store.work.media.map(\.id) == [rescued] && store.work.queued == 0)
        precondition(!FileManager.default.fileExists(atPath: receipt.path))
        let protected = try vault.read(name: damaged.filename, binding: binding)
        precondition(protected == jpeg)
        try store.saveDraft(.init(text: "Editing during recovery"))
        precondition(store.storageIssue != nil)
        try vault.remove(unsafe.captureReceipt)
        if let raw { try vault.write(raw, name: damaged.rawFilename, binding: binding) }
        try vault.write(try JSONEncoder().encode(damaged), name: damaged.captureReceipt, binding: binding)
        await store.synchronize()
        precondition(store.storageIssue == nil && store.work.media.map(\.id) == [rescued, damaged.id])
        precondition(store.work.draft?.text == "Editing during recovery" && store.work.queued == 0)
        try store.removeLocal(damaged.id)
        try vault.write(encoded, name: recovered.captureReceipt, binding: binding)
        try store.removeLocal(rescued)
        #if os(iOS)
        let deletedPreview = await store.localThumbnail(rescued)
        precondition(deletedPreview == nil)
        #endif
        store = try device.open(login)
        precondition(store.work.media.isEmpty)

        // Reopening with the same verified account can race the previous
        // worker. The new session must never clean up its staged files.
        let returning = store.trip!
        let pending = try store.saveCapture(jpeg, video: false, location: position, raw: raw)
        try store.close(discardWork: false)
        try device.vault("cache").save(returning, token: login.bytes)
        store = try device.open(login)
        try store.saveDraft(.init(text: "New session"))
        let finished = try await pending.value
        await store.synchronize()
        precondition(store.work.media.map(\.id) == [finished] && store.work.queued == 0)
        precondition(store.work.draft?.text == "New session")
        let returnedPhoto = try await store.localMedia(finished)
        precondition(returnedPhoto == jpeg)
        try store.removeLocal(finished)

        // A deliberate sign-out wins even when the capture hasn't finished.
        let discard = try store.saveCapture(jpeg, video: false, location: position, raw: raw)
        try store.close(discardWork: false)
        try device.vault("cache").save(returning, token: login.bytes)
        store = try device.open(login)
        try store.close(discardWork: true)
        do { _ = try await discard.value; preconditionFailure() } catch is CancellationError {}
        precondition(!FileManager.default.fileExists(atPath: vault.folder.path) && device.keys.isEmpty)
    }

    @MainActor private static func verifyTravelUpdates(_ device: Device, login: Login, wire: Wire) async throws {
        func ticket(pages: Int) -> Data {
            let bytes = NSMutableData()
            var rect = CGRect(x: 0, y: 0, width: 200, height: 300)
            let pdf = CGContext(consumer: CGDataConsumer(data: bytes)!, mediaBox: &rect, nil)!
            for _ in 0..<pages {
                pdf.beginPDFPage(nil)
                pdf.fill(CGRect(x: 24, y: 100, width: 100, height: 100))
                pdf.endPDFPage()
            }
            pdf.closePDF()
            return bytes as Data
        }
        var store = try device.open(login)
        await store.synchronize()
        var booking = store.trip!.plans[0]
        booking.kind = "Reservation"
        booking.confirmation = "TICKET"
        try store.save(booking)
        await store.synchronize()
        precondition(store.work.empty && store.trip!.passes == nil)
        let original = ticket(pages: 1), revised = ticket(pages: 2)
        func register(_ data: Data, unavailable: Bool = false, flight: String = "FN12") throws {
            let command: [String: Any] = [
                "planId": booking.id, "day": booking.day, "confirmation": booking.confirmation,
                "pdf": data.base64EncodedString(), "unavailable": unavailable, "flight": flight,
            ]
            FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: command) + Data([10]))
            precondition(readLine() == "true")
        }
        try register(original)
        store.retry()
        await store.synchronize()
        let initial = store.trip!
        precondition(initial.passes?.pdf == original && initial.passes?.id == booking.id && store.passesChanged)
        store.passesChanged = false
        // The same booking now has a different approved file, but a failed
        // read returns 503. The previous copy must stay usable and labeled.
        try register(revised, unavailable: true)
        store.retry()
        try store.send("The passes are still updating")
        await store.synchronize()
        precondition(!store.offline && store.work.sends.isEmpty && store.chat.messages.last?.text == "The passes are still updating")
        precondition(store.documentsPending && store.cached && !store.passesChanged)
        precondition(store.trip?.documentRevision == initial.documentRevision && store.trip?.passes?.pdf == original)
        await wire.connect(false)
        store = try device.open(login)
        await store.synchronize()
        precondition(store.offline && store.documentsPending && store.trip?.passes?.pdf == original)
        await wire.connect(true)
        try register(revised)
        // Hold the full /trip reply open and send *after* the download
        // starts. The message must reach the service before we release it.
        let (downloading, finishPDF) = await wire.holdReply("trip")
        store.resume()
        store.connection(true)
        for await _ in downloading {}
        let (received, acknowledge) = await wire.holdReply("chat-send")
        try store.send("While the new PDF downloads")
        for await _ in received {}
        precondition(store.documentsPending && store.trip?.passes?.pdf == original)
        acknowledge.finish()
        finishPDF.finish()
        await store.refresh()
        store.pause()
        precondition(store.chat.messages.last?.text == "While the new PDF downloads")
        precondition(!store.offline && !store.documentsPending && store.passesChanged)
        precondition(store.trip?.documentRevision != initial.documentRevision)
        precondition(store.trip?.passes?.id == booking.id && store.trip?.passes?.pdf == revised)
        store = try device.open(login)
        precondition(store.cached && !store.documentsPending && store.trip?.passes?.pdf == revised)
        try register(revised, flight: "FN24")
        await store.synchronize()
        precondition(!store.passesChanged && store.trip?.flights.journeys.first?.legs.first?.flight == "FN24")
        let reopened = try device.open(login)
        precondition(reopened.trip?.flights.journeys.first?.legs.first?.flight == "FN24")
        precondition(reopened.trip?.passes?.pdf == revised && !reopened.documentsPending)
    }

    @MainActor static func main() async throws {
        let fixture = try JSONDecoder().decode(Fixture.self, from: Data(readLine()!.utf8))
        #if os(iOS)
        try await verifyImports(fixture.dir)
        #endif
        let wire = Wire(fixture.port)
        let phone = Device(fixture.dir + "/one", wire)
        let second = Device(fixture.dir + "/two", wire)
        let other = try second.open(fixture.admin)
        await other.synchronize()
        var store = try phone.open(fixture.member)
        await store.synchronize()
        precondition(store.cached && store.writable && !store.admin && other.admin)
        precondition(store.trip?.dates.last == "2031-03-04")
        let calendar = try await store.calendar()
        precondition(calendar.agenda.events.first?.title == "Test picnic")
        precondition(calendar.zone == TimeZone.current)
        let original = store.trip!.plans[0]
        phone.storageLocked = true
        do { try store.send("Never saved"); preconditionFailure() } catch is CocoaError {}
        precondition(store.work.empty && store.storageIssue != nil)
        phone.storageLocked = false
        var new = original
        new.id = 0
        new.version = 0
        new.title = "Private sample lunch"
        new.day = "2031-03-04"
        var invalid = new
        invalid.day = "2031-03-05"
        do { try store.save(invalid); preconditionFailure() } catch FamilyIdentity.Failure.invalid {}
        do { try store.save(original, deleting: true); preconditionFailure() } catch FamilyIdentity.Failure.invalid {}
        do { try store.send(" \n"); preconditionFailure() } catch FamilyIdentity.Failure.invalid {}
        do { try store.send(String(repeating: "😀", count: 1001)); preconditionFailure() } catch FamilyIdentity.Failure.invalid {}
        await wire.connect(false)
        store.resume()
        store.connection(false)
        try store.save(new)
        new.time = "12:45"
        try store.save(new, replacing: store.work.edits[0].id)
        try store.saveDraft(.init(text: "Sample note to family"))
        precondition(store.work.draft?.text == "Sample note to family" && store.work.queued == 1)
        phone.workLocked = true
        do { try store.send("Sample note to family"); preconditionFailure() } catch is CocoaError {}
        precondition(store.work.draft != nil && store.work.sends.isEmpty)
        phone.workLocked = false
        try store.send("Sample note to family")
        precondition(store.work.draft == nil)
        let photo = try Data(contentsOf: URL(fileURLWithPath: fixture.dir + "/photo.jpg"))
        let shared = try await store.keep(photo, video: false, share: true)
        let local = try await store.keep(photo, video: false, share: false)
        try store.pauseShare(shared)
        precondition(store.work.queued == 2)
        try store.share(shared)
        precondition(store.work.queued == 3 && store.work.edits[0].attempted == false && store.storageIssue == nil)
        store.pause()
        // A readable itinerary with an inaccessible journal must never
        // initialize an empty queue over the member's existing work.
        phone.workLocked = true
        store = try phone.open(fixture.member)
        precondition(store.cached && !store.writable && store.storageIssue != nil)
        do { try store.send("Cannot replace the queue"); preconditionFailure() } catch SavedTrip.Failure.invalid {}
        phone.workLocked = false
        await store.synchronize()
        precondition(store.writable && store.storageIssue == nil && store.work.queued == 3)
        // No network operation is required to display or persist new work.
        store = try phone.open(fixture.member)
        precondition(store.work.edits[0].plan == new && store.work.sends.count == 1)
        precondition(store.savedCalendar()?.agenda.events.first?.title == "Test picnic")
        precondition(store.savedCalendar()?.zone == calendar.zone)
        precondition(store.days.last?.entries.count == 2)
        let reopened = try await store.localMedia(local)
        precondition(reopened == photo && store.work.media.count == 2)
        try verifySealed(phone.root, excluding: [
            Data(new.title.utf8), Data("Sample note".utf8), Data("Test picnic".utf8), photo.prefix(128), fixture.member.bytes,
        ])
        await store.synchronize()
        await store.uploadQueued()
        precondition(store.offline && store.work.queued == 3)
        await wire.connect(true)
        await wire.interrupt()
        await store.synchronize()
        await store.uploadQueued()
        precondition(store.work.queued == 3 && store.work.media.first?.finalAttempted == true)
        store = try phone.open(fixture.member)
        await store.synchronize()
        await store.uploadQueued()
        precondition(store.work.queued == 0 && store.work.media.map(\.id) == [local])
        precondition(store.trip?.plans.count == 2 && store.chat.messages.count == 1)
        store.openChat()
        await store.synchronize()
        let cachedPolls = await wire.sameChat
        precondition(cachedPolls > 0 && store.chat.messages.first?.text == "Sample note to family")
        let parts = await wire.parts, resumes = await wire.resumes
        precondition(parts == 2 && resumes == 2) // Never resend bytes after a lost final reply.
        await other.synchronize(full: true)
        await other.refreshAlbum()
        await other.refreshAlbum()
        let unchanged = await wire.unchanged
        precondition(unchanged >= 1)
        precondition(other.trip?.plans.count == 2 && other.album.items.count == 1)
        // A read receipt racing a slow poll must not restore a stale badge.
        precondition(other.chat.unread == 1)
        other.resume()
        other.openChat()
        let (polling, finishPoll) = await wire.holdReply("chat")
        let poll = Task { await other.synchronize() }
        for await _ in polling {}
        await other.markSeen(other.chat.messages.last!.id)
        precondition(other.chat.unread == 0)
        finishPoll.finish()
        await poll.value
        precondition(other.chat.unread == 0)
        other.pause()
        let received = other.chat.messages[0]
        try await other.changeMessage(received, reaction: "✅")
        await other.synchronize()
        precondition(other.chat.messages[0].reactions == [.init(person: fixture.admin.person, symbol: "✅")])
        try await other.changeMessage(other.chat.messages[0], reaction: "✅")
        await other.synchronize()
        precondition(other.chat.messages[0].reactions.isEmpty)
        let image = try await other.download(other.album.items[0])
        precondition(image.starts(with: [255, 216]) && image.count < photo.count)
        // Interrupt a two-part upload after byte 524288, then reopen the
        // phone. The server still has that part, so only the tail is sent.
        let partial = try await store.keep(photo, video: false, share: false)
        try store.share(partial)
        await wire.interruptMedia(final: false)
        await store.uploadQueued()
        precondition(store.work.media.last?.state == .queued && store.work.media.last?.finalAttempted == false)
        store = try phone.open(fixture.member)
        await store.uploadQueued()
        let sentParts = await wire.parts
        precondition(sentParts == 4 && store.work.media.last?.state == .shared)
        let kept = try await store.localMedia(partial)
        precondition(kept == photo)
        await other.refreshAlbum()
        precondition(other.album.items.count == 2)
        try await other.removeShared(other.album.items[0])
        await store.refreshAlbum()
        precondition(store.work.media.last?.state == .removed)
        let stillKept = try await store.localMedia(partial)
        precondition(stillKept == photo)
        try store.removeLocal(partial)
        // Deletion on a second device wins over a retry whose original
        // acknowledgement was lost. The phone still owns its private bytes.
        let retired = try await store.keep(photo, video: false, share: true)
        await wire.interruptMedia(final: true)
        await store.uploadQueued()
        await other.refreshAlbum()
        precondition(other.album.items.first?.id == retired.uuidString.lowercased())
        try await other.removeShared(other.album.items[0])
        await store.uploadQueued()
        precondition(store.work.media.last?.state == .removed && store.work.queued == 0)
        let retained = try await store.localMedia(retired)
        precondition(retained == photo)
        try store.removeLocal(retired)
        await other.refreshAlbum()
        precondition(other.album.items.count == 1)
        let page = try await other.messages(before: 0)
        precondition(page.messages.count == 1 && page.messages[0].person == fixture.member.person)
        try other.send("See you there", parent: page.messages[0].id)
        var theirs = original
        theirs.title = "Family change"
        try other.save(theirs)
        await other.synchronize()
        try await other.removeShared(other.album.items[0])
        precondition(other.album.items.isEmpty)
        var mine = original
        mine.notes = "My offline change"
        try store.save(mine)
        await store.synchronize()
        precondition(store.work.edits[0].review && store.work.edits[0].plan == mine)
        precondition(store.trip?.plans[0].title == theirs.title)
        let conflict = try phone.open(fixture.member)
        precondition(conflict.work.attention == 1)
        var merge = conflict.trip!.plans[0]
        merge.notes = mine.notes
        try conflict.save(merge, replacing: conflict.work.edits[0].id)
        await conflict.synchronize()
        precondition(conflict.work.attention == 0 && conflict.trip?.plans[0].version == 3)
        precondition(conflict.chat.messages.last?.originalText == "Sample note to family")
        // A video response can be slow. An independent conversation must
        // still reach the second phone without waiting for the movie.
        let clip = try Data(contentsOf: URL(fileURLWithPath: fixture.dir + "/clip.mov"))
        let movie = try await conflict.keep(clip, video: true, share: true, keepAfterSharing: true)
        let (waiting, release) = await wire.holdReply("album")
        let upload = Task { await conflict.uploadQueued() }
        for await _ in waiting {}
        precondition(conflict.uploading == movie)
        try conflict.send("While uploading")
        await conflict.synchronize()
        let during = try await other.messages(before: 0)
        precondition(during.messages.last?.text == "While uploading" && conflict.uploading == movie)
        release.finish()
        await upload.value
        precondition(conflict.work.media.last?.state == .shared)
        await other.refreshAlbum()
        let sharedMovie = other.album.items[0]
        precondition(sharedMovie.kind == "video" && sharedMovie.id == movie.uuidString.lowercased())
        let movieData = try await other.download(sharedMovie)
        precondition(movieData[4..<8] == Data("ftyp".utf8))
        precondition(movieData.range(of: Data("sample-original-only".utf8)) == nil)
        try await conflict.removeShared(sharedMovie)
        precondition(conflict.work.media.last?.state == .removed)
        let originalMovie = try await conflict.localMedia(movie)
        precondition(originalMovie == clip)
        try conflict.removeLocal(movie)
        let tag = PhotoLocation(latitude: -33.25, longitude: 149.12345, altitude: -0.75)!
        let privatePhoto = try await conflict.keep(photo, video: false, share: false, location: tag)
        try conflict.share(privatePhoto, includeLocation: true)
        try conflict.pauseShare(privatePhoto)
        try conflict.send("Keep until login")
        let unsent = TripWork.Draft(text: "A private draft", parent: during.messages.last!.id)
        try conflict.saveDraft(unsent)
        try verifySealed(phone.root, excluding: [Data(unsent.text.utf8)])
        FileHandle.standardOutput.write(Data("renew\n".utf8))
        let replacement = try JSONDecoder().decode(Login.self, from: Data(readLine()!.utf8))
        await conflict.synchronize(full: true)
        precondition(conflict.rejected)
        try conflict.close(discardWork: false)
        let different = try phone.open(fixture.admin)
        await different.synchronize()
        precondition(different.work.empty && different.savedCalendar() == nil)
        try different.close(discardWork: true)
        let renewed = try phone.open(replacement)
        precondition(renewed.trip == nil && renewed.work.empty && renewed.savedCalendar() == nil)
        await renewed.synchronize()
        precondition(renewed.chat.messages.last?.text == "Keep until login" && renewed.work.queued == 0)
        precondition(renewed.work.draft == unsent)
        let paused = renewed.work.media.last!
        precondition(paused.id == privatePhoto && paused.location == tag && paused.includeLocation == true && paused.state == .paused)
        let visible = try await other.messages(before: 0)
        precondition(!visible.messages.contains { $0.text == unsent.text })
        try renewed.saveDraft(.init())
        precondition(renewed.work.draft == nil)
        let restored = try await renewed.localMedia(local)
        precondition(restored == photo)
        try renewed.saveDraft(.init(text: "Discard on explicit sign-out"))
        phone.token = fixture.admin.bytes
        do { try renewed.send("Wrong phone"); preconditionFailure() } catch is CancellationError {}
        do { _ = try await renewed.localMedia(local); preconditionFailure() } catch is CancellationError {}
        await renewed.synchronize()
        precondition(renewed.work.sends.isEmpty && renewed.work.draft?.text == "Discard on explicit sign-out")
        phone.token = replacement.bytes
        let (inFlight, deliver) = await wire.holdReply("trip")
        let oldRequest = Task { await renewed.synchronize(full: true) }
        for await _ in inFlight {}
        // Prevent a real send from racing sign-out. The PDF response is
        // already in flight, and the outgoing queue remains on this device.
        await wire.connect(false)
        try renewed.send("Discard on explicit sign-out")
        precondition(renewed.work.sends.count == 1)
        try renewed.close(discardWork: true)
        deliver.finish()
        await oldRequest.value
        await wire.connect(true)
        precondition(renewed.trip == nil && renewed.work.empty && phone.keys.isEmpty)
        let last = try phone.open(replacement)
        await last.synchronize()
        precondition(last.work.empty && last.chat.messages.count == 4)
        // Exercise a complete page plus history on the real API, including
        // a reply whose original disappears before the phone reconnects.
        let parent = last.chat.messages.last!
        try other.send("Reply from a disconnected phone", parent: parent.id)
        try await last.changeMessage(parent)
        await other.synchronize()
        precondition(other.work.attention == 1 && other.work.queued == 0)
        let rejected = other.work.sends[0]
        try other.saveDraft(.init(text: "Do not replace"))
        do { try other.reopen(rejected); preconditionFailure() } catch FamilyIdentity.Failure.conflict {}
        try other.saveDraft(.init())
        try other.reopen(rejected)
        precondition(other.work.attention == 0 && other.work.draft == .init(text: rejected.text))
        let recovered = try second.open(fixture.admin)
        precondition(recovered.work.draft == other.work.draft && recovered.work.sends.isEmpty)
        try recovered.saveDraft(.init())
        for index in 1...41 { try last.send("Sample message \(index)") }
        await last.synchronize()
        precondition(last.work.empty && last.chat.messages.count == 40 && last.chat.older)
        let earlier = try await last.messages(before: last.chat.messages[0].id)
        precondition(!earlier.older && earlier.messages.count == 5 && earlier.messages[3].text.isEmpty)
        precondition(earlier.messages.last?.text == "Sample message 1")
        let reread = try phone.open(replacement)
        precondition(reread.chat.messages.count == 40 && reread.chat.messages.last?.text == "Sample message 41")
        // A competing browser edit needs review before deletion. If the
        // administrator already removed it elsewhere, drop the queued delete.
        await recovered.synchronize(full: true)
        var removal = recovered.trip!.plans[0]
        try recovered.save(removal, deleting: true)
        let reviewing = try Device(fixture.dir + "/reviewing", wire).open(fixture.admin)
        await reviewing.synchronize()
        try reviewing.save(removal, deleting: true)
        removal.title = "New meeting place"
        try last.save(removal)
        await last.synchronize()
        await recovered.synchronize()
        await reviewing.synchronize()
        precondition(recovered.work.edits.first?.review == true && recovered.work.edits.first?.deleting == true)
        precondition(reviewing.work.attention == 1)
        let changed = recovered.trip!.plans[0]
        precondition(changed.title == removal.title && changed.version != removal.version)
        try recovered.save(changed, deleting: true, replacing: recovered.work.edits[0].id)
        let adminElsewhere = try Device(fixture.dir + "/three", wire).open(fixture.admin)
        await adminElsewhere.synchronize()
        try adminElsewhere.save(changed, deleting: true)
        await adminElsewhere.synchronize()
        precondition(adminElsewhere.work.empty && adminElsewhere.trip?.plans.count == 1)
        await recovered.synchronize()
        precondition(recovered.work.empty && recovered.trip?.plans.count == 1)
        await reviewing.synchronize(full: true)
        precondition(reviewing.work.empty && reviewing.trip?.plans.count == 1)
        // A missing or damaged payload should leave an actionable entry
        // and allow the following uploads to complete.
        let missing = try await recovered.keep(photo, video: false, share: true)
        do { try recovered.removeLocal(missing); preconditionFailure() } catch FamilyIdentity.Failure.conflict {}
        let key = "\(fixture.admin.account.uuidString)/\(recovered.trip!.tripID!)"
        try second.vault(key).remove(recovered.work.media[0].filename)
        let damaged = try await recovered.keep(photo, video: false, share: true)
        let url = second.vault(key).folder.appending(path: recovered.work.media[1].filename + ".sealed")
        let sealed = try Data(contentsOf: url)
        try sealed.dropLast().write(to: url)
        do { _ = try await recovered.localMedia(damaged); preconditionFailure() } catch CocoaError.fileReadCorruptFile {}
        _ = try await recovered.keep(photo, video: false, share: true)
        await recovered.uploadQueued()
        precondition(recovered.work.media.map(\.state) == [.failed, .failed] && recovered.work.queued == 0)
        precondition(recovered.work.media.map(\.id) == [missing, damaged] && recovered.album.items.count == 1)
        precondition(FileManager.default.fileExists(atPath: url.path))
        try recovered.removeLocal(missing)
        try recovered.removeLocal(damaged)
        precondition(!FileManager.default.fileExists(atPath: url.path))
        try await recovered.removeShared(recovered.album.items[0])
        precondition(recovered.work.empty && recovered.album.items.isEmpty)
        // A protected file can be temporarily inaccessible without being
        // damaged. Leave it queued so unlocking the device can resume it.
        let locked = try await recovered.keep(photo, video: false, share: true)
        second.workLocked = true
        await recovered.uploadQueued()
        precondition(recovered.work.media.first?.id == locked && recovered.work.media.first?.state == .queued)
        second.workLocked = false
        await recovered.uploadQueued()
        precondition(recovered.work.empty && recovered.album.items.first?.id == locked.uuidString.lowercased())
        try await recovered.removeShared(recovered.album.items[0])
        try await verifyCameraDelivery(Device(fixture.dir + "/camera", wire), login: replacement, alternate: fixture.admin,
                                       other: recovered, wire: wire, jpeg: photo)
        #if NEST_LARGE_MEDIA_TEST
        // Exercise a full 64-part upload on loopback. The synthetic JPEG
        // has trailing padding, keeping the decoded image small.
        var large = photo
        large.count = TripStore.mediaLimit
        let start = ContinuousClock.now
        let largeID = try await recovered.keep(large, video: false, share: true)
        let stored = ContinuousClock.now
        let restoredLarge = try await recovered.localMedia(largeID)
        precondition(restoredLarge == large)
        large.append(0)
        do { try await recovered.keep(large, video: false, share: false); preconditionFailure() }
        catch FamilyIdentity.Failure.invalid {}
        let before = await wire.parts
        await recovered.uploadQueued()
        let after = await wire.parts
        precondition(after - before == 64 && recovered.work.empty)
        precondition(recovered.album.items.map(\.id) == [largeID.uuidString.lowercased()])
        let timing = "32 MiB protected save: \(stored - start). With reopen and 64 loopback parts: \(ContinuousClock.now - start).\n"
        FileHandle.standardError.write(Data(timing.utf8))
        try await recovered.removeShared(recovered.album.items[0])
        #endif
        try recovered.saveDraft(.init(text: "Clear this draft"))
        try recovered.close(discardWork: true)
        precondition(second.keys.isEmpty)
        try await verifyTravelUpdates(phone, login: replacement, wire: wire)
        try last.close(discardWork: true)
        precondition(phone.keys.isEmpty)
    }
}

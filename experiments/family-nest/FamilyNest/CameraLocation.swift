#if NEST_PREVIEW && os(iOS)
import CoreLocation
import ImageIO
import Observation
import UniformTypeIdentifiers

extension PhotoLocation {
    init?(gps: NSDictionary?) {
        guard let gps,
              let lat = gps[kCGImagePropertyGPSLatitude] as? Double, lat >= 0,
              let lon = gps[kCGImagePropertyGPSLongitude] as? Double, lon >= 0,
              let ns = gps[kCGImagePropertyGPSLatitudeRef] as? String, ns == "N" || ns == "S",
              let ew = gps[kCGImagePropertyGPSLongitudeRef] as? String, ew == "E" || ew == "W" else { return nil }
        var altitude: Double?
        if let height = gps[kCGImagePropertyGPSAltitude] as? Double, height >= 0,
           let ref = gps[kCGImagePropertyGPSAltitudeRef] as? Int, ref == 0 || ref == 1 {
            altitude = ref == 1 ? -height : height
        }
        self.init(latitude: ns == "S" ? -lat : lat, longitude: ew == "W" ? -lon : lon, altitude: altitude)
    }

    // Mirror the tag in the Photos library as well as in the original JPEG.
    var assetLocation: CLLocation {
        // A negative horizontal accuracy marks the whole coordinate invalid.
        // Use CLLocation's coordinate-only default when EXIF has no accuracy.
        CLLocation(coordinate: .init(latitude: latitude, longitude: longitude),
                   altitude: altitude ?? 0, horizontalAccuracy: 0,
                   verticalAccuracy: altitude == nil ? -1 : 0, timestamp: .now)
    }

    // AVFoundation writes these tags directly into the original DNG at
    // capture time. Never flatten a RAW image to change its metadata.
    var cameraMetadata: [String: Any] {
        var gps: [String: Any] = [
            kCGImagePropertyGPSLatitude as String: abs(latitude),
            kCGImagePropertyGPSLatitudeRef as String: latitude < 0 ? "S" : "N",
            kCGImagePropertyGPSLongitude as String: abs(longitude),
            kCGImagePropertyGPSLongitudeRef as String: longitude < 0 ? "W" : "E",
        ]
        if let altitude {
            gps[kCGImagePropertyGPSAltitude as String] = abs(altitude)
            gps[kCGImagePropertyGPSAltitudeRef as String] = altitude < 0 ? 1 : 0
        }
        return [kCGImagePropertyGPSDictionary as String: gps]
    }

    // Edit metadata without recompressing pixels. Merge an empty directory
    // when stripping GPS so ImageIO keeps the original orientation.
    static func jpeg(_ data: Data, location: PhotoLocation?) throws -> Data {
        let metadata = CGImageMetadataCreateMutable()
        if let location {
            func set(_ key: CFString, _ value: Any) throws {
                guard CGImageMetadataSetValueMatchingImageProperty(metadata, kCGImagePropertyGPSDictionary,
                                                                  key, value as CFTypeRef) else {
                    throw CocoaError(.fileWriteUnknown)
                }
            }
            // ImageIO derives N/S and E/W from signed decimal degrees.
            try set(kCGImagePropertyGPSLatitude, location.latitude)
            try set(kCGImagePropertyGPSLongitude, location.longitude)
            if let height = location.altitude {
                try set(kCGImagePropertyGPSAltitude, "\(Int((abs(height) * 100).rounded()))/100")
                try set(kCGImagePropertyGPSAltitudeRef, height < 0 ? "1" : "0")
            }
        }
        let options: [CFString: Any] = [
            kCGImageDestinationMetadata: metadata, kCGImageDestinationMergeMetadata: true,
            kCGImageMetadataShouldExcludeXMP: true, kCGImageMetadataShouldExcludeGPS: location == nil,
        ]
        let output = NSMutableData()
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let destination = CGImageDestinationCreateWithData(output, UTType.jpeg.identifier as CFString, 1, nil),
              CGImageDestinationCopyImageSource(destination, source, options as CFDictionary, nil)
        else { throw CocoaError(.fileWriteUnknown) }
        return output as Data
    }
}

// A short-lived, foreground-only source for the open still camera. It owns
// no network client, map grant or persistent history. A denied permission
// or missed fix must never prevent taking the picture.
@MainActor @Observable
final class CameraLocation: NSObject, @preconcurrency CLLocationManagerDelegate {
    private var source: CLLocationManager?
    private var fixes: [CLLocation] = []
    private var precise = false
    private(set) var denied = false

    func start() {
        guard source == nil else { return }
        let manager = CLLocationManager()
        source = manager
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        manager.delegate = self
        if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() }
    }

    func stop() {
        source?.stopUpdatingLocation()
        source?.delegate = nil
        source = nil
        fixes.removeAll()
        denied = false
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard source === manager else { return }
        fixes.removeAll()
        precise = manager.accuracyAuthorization == .fullAccuracy
        switch manager.authorizationStatus {
        case .notDetermined: break
        case .authorizedWhenInUse, .authorizedAlways:
            denied = false
            manager.startUpdatingLocation()
        default:
            denied = true
            manager.stopUpdatingLocation()
        }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        if source === manager, (error as? CLError)?.code == .denied {
            denied = true
            fixes.removeAll()
            manager.stopUpdatingLocation()
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard source === manager, !denied else { return }
        fixes.append(contentsOf: locations)
        if fixes.count > 180 { fixes.removeFirst(fixes.count - 180) }
    }

    func photo(_ metadata: NSDictionary?) -> PhotoLocation? {
        guard let source, !denied,
              source.authorizationStatus == .authorizedWhenInUse || source.authorizationStatus == .authorizedAlways
        else { return nil }
        return Self.position(metadata, samples: fixes, precise: precise && source.accuracyAuthorization == .fullAccuracy)
    }

    // A camera review can stay open for minutes. The original photo time
    // also belongs to an untagged photo when it is later saved to Photos.
    nonisolated static func shutterTime(_ metadata: NSDictionary?, now: Date = .now) -> Date {
        guard let exif = metadata?[kCGImagePropertyExifDictionary] as? NSDictionary,
              let date = exif[kCGImagePropertyExifDateTimeOriginal] as? String else { return now }
        let offset = exif[kCGImagePropertyExifOffsetTimeOriginal] as? String ?? ""
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = "yyyy:MM:dd HH:mm:ss" + (offset.isEmpty ? "" : "XXX")
        guard let time = format.date(from: date + offset), time.timeIntervalSince(now) <= 1 else { return now }
        return time
    }

    // The picker can spend some time in review. Prefer its shutter metadata
    // and the fix nearest the shot over a later position at “Use Photo”.
    nonisolated static func position(_ metadata: NSDictionary?, samples: [CLLocation],
                                     precise: Bool, now: Date = .now) -> PhotoLocation? {
        if precise, let tag = PhotoLocation(gps: metadata?[kCGImagePropertyGPSDictionary] as? NSDictionary) {
            return tag
        }
        let shutter = shutterTime(metadata, now: now)
        let candidates = samples.filter {
            (0...5000).contains($0.horizontalAccuracy) && $0.timestamp.timeIntervalSince(now) <= 1 &&
                (-15...5).contains($0.timestamp.timeIntervalSince(shutter)) && CLLocationCoordinate2DIsValid($0.coordinate)
        }
        guard let fix = candidates.min(by: {
            abs($0.timestamp.timeIntervalSince(shutter)) < abs($1.timestamp.timeIntervalSince(shutter))
        }) else { return nil }
        return PhotoLocation(latitude: fix.coordinate.latitude, longitude: fix.coordinate.longitude,
                             altitude: precise && fix.verticalAccuracy >= 0 ? fix.altitude : nil)
    }
}
#endif

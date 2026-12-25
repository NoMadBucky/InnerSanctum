#if NEST_PREVIEW && os(iOS)
import AVFoundation
import SwiftUI
import UniformTypeIdentifiers

// AVFoundation exposes the same session to its preview layer and capture
// output. Only the serial capture actor configures, starts or stops it.
private final class RawPreviewSource: @unchecked Sendable {
    let session = AVCaptureSession()
    @MainActor private var rotation: AVCaptureDevice.RotationCoordinator?
    @MainActor private var observation: NSKeyValueObservation?
    @MainActor var angle: CGFloat { rotation?.videoRotationAngleForHorizonLevelCapture ?? 90 }

    init() {}

    @MainActor func attach(_ layer: AVCaptureVideoPreviewLayer) {
        guard let camera = (session.inputs.first as? AVCaptureDeviceInput)?.device else { return }
        layer.videoGravity = .resizeAspect
        layer.session = session
        let rotation = AVCaptureDevice.RotationCoordinator(device: camera, previewLayer: layer)
        self.rotation = rotation
        observation = rotation.observe(\.videoRotationAngleForHorizonLevelPreview, options: [.initial, .new]) {
            [weak self] _, change in
            guard let angle = change.newValue else { return }
            // RotationCoordinator delivers these observations on the main queue.
            MainActor.assumeIsolated {
                guard let layer = self?.rotation?.previewLayer as? AVCaptureVideoPreviewLayer,
                      let connection = layer.connection, connection.isVideoRotationAngleSupported(angle) else { return }
                connection.videoRotationAngle = angle
            }
        }
    }
}

private struct RawPreview: UIViewRepresentable {
    let source: RawPreviewSource
    final class Viewfinder: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
    }

    func makeUIView(context: Context) -> Viewfinder {
        let view = Viewfinder()
        if let layer = view.layer as? AVCaptureVideoPreviewLayer { source.attach(layer) }
        return view
    }
    func updateUIView(_ view: Viewfinder, context: Context) {}
}

// A distinct delegate per shutter press. AVFoundation serializes these
// callbacks on its own queue and guarantees didFinishCapture comes last.
private final class RawPhotoDelegate: NSObject, AVCapturePhotoCaptureDelegate {
    struct Pair: Sendable { var dng, jpeg: Data? }
    private var images = Pair()
    private let reply: CheckedContinuation<Pair, Never>

    init(reply: CheckedContinuation<Pair, Never>) { self.reply = reply }

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        guard error == nil, let data = photo.fileDataRepresentation() else { return }
        if photo.isRawPhoto { images.dng = data }
        else { images.jpeg = data }
    }

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishCaptureFor resolvedSettings: AVCaptureResolvedPhotoSettings,
                     error: Error?) {
        // Preserve either successful resource even if the other failed.
        reply.resume(returning: images)
    }
}

private actor RawSession {
    enum Failure: Error { case unsupported, unavailable }
    private nonisolated let queue = DispatchSerialQueue(label: "fyi.lounge.nest.raw-camera")
    nonisolated var unownedExecutor: UnownedSerialExecutor { queue.asUnownedSerialExecutor() }
    nonisolated let source = RawPreviewSource()
    private let output = AVCapturePhotoOutput()
    private var activeShot: RawPhotoDelegate?
    private var device: AVCaptureDevice?

    private func configure() throws {
        let session = source.session
        guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
        else { throw Failure.unsupported }
        let input = try AVCaptureDeviceInput(device: camera)
        session.beginConfiguration()
        defer { session.commitConfiguration() }
        guard session.canSetSessionPreset(.photo), session.canAddInput(input) else { throw Failure.unavailable }
        session.sessionPreset = .photo
        session.addInput(input)
        guard session.canAddOutput(output) else {
            session.removeInput(input)
            throw Failure.unavailable
        }
        session.addOutput(output)
        if session.isMultitaskingCameraAccessSupported { session.isMultitaskingCameraAccessEnabled = true }
        if output.isAppleProRAWSupported { output.isAppleProRAWEnabled = true }
        device = camera
    }

    private func format() throws -> OSType {
        guard output.availableRawPhotoFileTypes.contains(.dng), output.availablePhotoFileTypes.contains(.jpg),
              output.availablePhotoCodecTypes.contains(.jpeg),
              output.supportedPhotoCodecTypes(for: .jpg).contains(.jpeg) else { throw Failure.unsupported }
        let formats = output.supportedRawPhotoPixelFormatTypes(for: .dng).filter(output.availableRawPhotoPixelFormatTypes.contains)
        if let pro = formats.first(where: AVCapturePhotoOutput.isAppleProRAWPixelFormat) { return pro }
        if let bayer = formats.first(where: AVCapturePhotoOutput.isBayerRAWPixelFormat) { return bayer }
        throw Failure.unsupported
    }

    func start() throws -> String {
        if device == nil { try configure() }
        let pixel = try format()
        try Task.checkCancellation()
        if !source.session.isRunning { source.session.startRunning() }
        guard source.session.isRunning, !source.session.isInterrupted else { throw Failure.unavailable }
        return AVCapturePhotoOutput.isAppleProRAWPixelFormat(pixel) ? "Apple ProRAW" : "Bayer RAW"
    }

    func stop() {
        if source.session.isRunning { source.session.stopRunning() }
    }

    func capture(angle: CGFloat, location: PhotoLocation?) async throws -> RawPhotoDelegate.Pair {
        guard activeShot == nil, source.session.isRunning, !source.session.isInterrupted,
              let connection = output.connection(with: .video), connection.isActive else { throw Failure.unavailable }
        let pixel = try format()
        let settings = AVCapturePhotoSettings(rawPixelFormatType: pixel, rawFileType: .dng,
                                             processedFormat: [AVVideoCodecKey: AVVideoCodecType.jpeg],
                                             processedFileType: .jpg)
        if AVCapturePhotoOutput.isBayerRAWPixelFormat(pixel) {
            // Bayer capture requires an uncropped sensor at exactly 1×.
            guard device?.videoZoomFactor == 1, connection.videoScaleAndCropFactor == 1 else { throw Failure.unavailable }
            settings.photoQualityPrioritization = .speed
        } else {
            settings.photoQualityPrioritization = output.maxPhotoQualityPrioritization
        }
        if settings.availableRawEmbeddedThumbnailPhotoCodecTypes.contains(.jpeg) {
            settings.rawEmbeddedThumbnailPhotoFormat = [AVVideoCodecKey: AVVideoCodecType.jpeg]
        }
        if let location { settings.metadata = location.cameraMetadata }
        if connection.isVideoRotationAngleSupported(angle) { connection.videoRotationAngle = angle }
        defer { activeShot = nil }
        return await withCheckedContinuation { reply in
            let delegate = RawPhotoDelegate(reply: reply)
            activeShot = delegate
            output.capturePhoto(with: settings, delegate: delegate)
        }
    }
}

struct RawCamera: View {
    let tagLocation: Bool
    let finish: (AlbumSelection?) -> Void
    @State private var camera = RawSession()
    @State private var location = CameraLocation()
    @State private var format: String?
    @State private var busy = false
    @State private var problem = ""
    @Environment(\.scenePhase) private var phase

    var body: some View {
        VStack(spacing: 12) {
            HStack {
                Button("Cancel") { finish(nil) }.disabled(busy)
                Spacer()
                Text(format ?? "RAW").font(.headline)
            }.padding(.horizontal)
            if let format {
                RawPreview(source: camera.source).accessibilityLabel("\(format) camera preview")
                if tagLocation {
                    Label(location.denied ? "Location access off" :
                          location.photo(nil) == nil ? "Waiting for location" : "Location ready",
                          systemImage: location.photo(nil) == nil ? "location.slash" : "location.fill")
                        .font(.footnote)
                }
                Button(action: takePhoto) {
                    ZStack {
                        Circle().stroke(.white, lineWidth: 3)
                        if busy { ProgressView() } else { Circle().fill(.white).padding(6) }
                    }.frame(width: 72, height: 72)
                }
                .disabled(busy || phase != .active)
                .accessibilityLabel("Take RAW photo")
                Text("1× rear camera · Sharing sends a JPEG.").font(.footnote)
            } else if problem.isEmpty {
                Spacer()
                ProgressView("Opening camera…")
                Spacer()
            }
            if !problem.isEmpty {
                ContentUnavailableView("RAW unavailable", systemImage: "camera",
                                       description: Text(problem))
                Button("Back to album") { finish(nil) }.buttonStyle(.bordered)
            }
        }
        .padding(.vertical).background(.black).tint(.white).preferredColorScheme(.dark)
        .interactiveDismissDisabled(busy)
        .overlay { if phase != .active { Color.black.ignoresSafeArea() } }
        .task(id: phase == .background) {
            if phase == .background {
                location.stop()
                await camera.stop()
                return
            }
            guard !busy else { return }
            do {
                let style = try await camera.start()
                try Task.checkCancellation()
                problem = ""
                format = style
                if tagLocation { location.start() }
            } catch is CancellationError {
            } catch RawSession.Failure.unsupported {
                problem = "This camera doesn’t offer RAW. Choose Photo in the album to take a JPEG."
            } catch {
                format = nil
                problem = "Close other camera apps and open Family Nest full screen, or choose Photo in the album."
            }
        }
        .onDisappear { location.stop(); Task { await camera.stop() } }
    }

    private func takePhoto() {
        guard !busy else { return }
        busy = true
        let shutter = Date.now
        let tag = location.photo(nil)
        let angle = camera.source.angle
        location.stop()
        Task {
            let pair = try? await camera.capture(angle: angle, location: tag)
            await camera.stop()
            if let pair, let value = await AlbumSelection.cameraPair(dng: pair.dng, jpeg: pair.jpeg, location: tag, at: shutter) {
                finish(value)
            } else {
                busy = false
                format = nil
                problem = "Couldn’t capture this photo. Return to the album and try again."
            }
        }
    }
}

struct RawFile: FileDocument {
    static let type = UTType(filenameExtension: "dng") ?? .rawImage
    static let readableContentTypes = [type]
    let bytes: Data
    init(_ bytes: Data) { self.bytes = bytes }
    init(configuration: ReadConfiguration) throws {
        guard let bytes = configuration.file.regularFileContents else { throw CocoaError(.fileReadCorruptFile) }
        self.bytes = bytes
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: bytes)
    }
}
#endif

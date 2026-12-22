#if NEST_PREVIEW
import AVKit
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

private struct AlbumItem: Decodable, Identifiable {
    let id, person, kind: String
    let seq: Int
    let sent: Double
    let thumbnail: Data
    let removable: Bool
}

// PhotosPicker grants access to just the user's selection. Check the size
// of the provider's temporary file before reading a potentially large movie.
private struct AlbumSelection: Transferable {
    static let limit = 32 * 1024 * 1024
    let bytes: Data
    let video: Bool

    static func read(_ url: URL, video: Bool) throws -> Self {
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        guard try file.seekToEnd() <= limit else { throw CocoaError(.fileReadTooLarge) }
        try file.seek(toOffset: 0)
        guard let data = try file.read(upToCount: limit + 1), !data.isEmpty, data.count <= limit else {
            throw CocoaError(.fileReadCorruptFile)
        }
        if video { return Self(bytes: data, video: true) }
        // Export the display image, including orientation, without the
        // original HEIC container, location tags or Live Photo companion.
        let options = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                       kCGImageSourceCreateThumbnailWithTransform: true,
                       kCGImageSourceThumbnailMaxPixelSize: 2560] as CFDictionary
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options),
              let jpeg = UIImage(cgImage: image).jpegData(compressionQuality: 0.9) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        return Self(bytes: jpeg, video: false)
    }

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(importedContentType: .movie) { try read($0.file, video: true) }
        FileRepresentation(importedContentType: .image) { try read($0.file, video: false) }
    }
}

// AVPlayer needs a file URL. Only its short-lived, protected copy belongs
// here. Clear leftovers after a crash before restoring any signed-in view.
enum AlbumPlayback {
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

private struct AlbumCamera: UIViewControllerRepresentable {
    let movie: Bool
    let finish: (AlbumSelection?) -> Void
    func makeCoordinator() -> Delegate { Delegate(finish) }

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        picker.mediaTypes = [movie ? UTType.movie.identifier : UTType.image.identifier]
        if movie {
            picker.cameraCaptureMode = .video
            picker.videoQuality = .typeMedium
            picker.videoMaximumDuration = 60
        }
        return picker
    }

    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}

    @MainActor final class Delegate: NSObject, UINavigationControllerDelegate, UIImagePickerControllerDelegate {
        let finish: (AlbumSelection?) -> Void
        init(_ finish: @escaping (AlbumSelection?) -> Void) { self.finish = finish }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { finish(nil) }
        func imagePickerController(_ picker: UIImagePickerController,
                                   didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let url = info[.mediaURL] as? URL {
                defer { try? FileManager.default.removeItem(at: url) }
                finish((try? AlbumSelection.read(url, video: true)) ?? AlbumSelection(bytes: Data(), video: true))
            } else if let image = info[.originalImage] as? UIImage {
                finish(AlbumSelection(bytes: image.jpegData(compressionQuality: 0.9) ?? Data(), video: false))
            } else { finish(nil) }
        }
    }
}

struct AlbumScreen: View {
    let identity: FamilyIdentity
    let profile: FamilyIdentity.Profile
    let signOut: () -> Void
    @State private var items: [AlbumItem] = []
    @State private var more = false
    @State private var notice = ""
    @State private var working = false
    @State private var canStopUpload = false
    @State private var selection: PhotosPickerItem?
    private enum Capture: String, Identifiable {
        case photo, video
        var id: String { rawValue }
    }
    @State private var camera: Capture?
    @State private var importing = false
    @State private var draft: AlbumSelection?
    @State private var uploadID = UUID()
    @State private var viewing: AlbumItem?
    @State private var photo: UIImage?
    @State private var player: AVPlayer?
    @State private var file: URL?
    @State private var removing = false
    @State private var operation: Task<Void, Never>?
    @Environment(\.scenePhase) private var phase

    var body: some View {
        ScrollView {
            if canStopUpload {
                Button("Stop upload", role: .destructive) {
                    operation?.cancel()
                    canStopUpload = false
                    working = false
                    notice = "Upload stopped. You can retry or go back to the album."
                }
            }
            VStack(spacing: 16) {
                if working { ProgressView() }
                if !notice.isEmpty { Text(notice).font(.callout).accessibilityAddTraits(.updatesFrequently) }
                if draft != nil || viewing != nil { detail } else { gallery }
            }
            .padding()
            .disabled(working)
        }
        .navigationTitle("Family album")
        .privacySensitive()
        .onAppear { if items.isEmpty && draft == nil && !working { load() } }
        .onDisappear {
            guard camera == nil && !importing else { return }
            operation?.cancel()
            canStopUpload = false
            working = false
            reset()
            items = []
        }
        .onChange(of: phase) { _, value in if value != .active { player?.pause() } }
        .fullScreenCover(item: $camera) { capture in
            AlbumCamera(movie: capture == .video) { picked in
                camera = nil
                if let picked { prepare(picked) }
            }.ignoresSafeArea()
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.image, .movie]) { result in
            guard let url = try? result.get() else { return }
            run {
                let access = url.startAccessingSecurityScopedResource()
                defer { if access { url.stopAccessingSecurityScopedResource() } }
                let type = try url.resourceValues(forKeys: [.contentTypeKey]).contentType
                prepare(try AlbumSelection.read(url, video: type?.conforms(to: .movie) == true))
            }
        }
        .onChange(of: selection) { _, selected in
            guard let selected else { return }
            selection = nil
            run {
                let value = try await selected.loadTransferable(type: AlbumSelection.self)
                try Task.checkCancellation()
                guard let value else { throw CocoaError(.fileReadCorruptFile) }
                prepare(value)
            }
        }
    }

    @ViewBuilder private var gallery: some View {
        if UIImagePickerController.isSourceTypeAvailable(.camera) {
            HStack {
                Button("Take photo", systemImage: "camera") { capture(.photo) }
                Button("Record video", systemImage: "video") { capture(.video) }
            }.buttonStyle(.bordered)
        }
        PhotosPicker(selection: $selection, matching: .any(of: [.images, .videos])) {
            Label("Choose photo or video", systemImage: "photo.on.rectangle")
        }.buttonStyle(.borderedProminent)
        Button("Choose from Files", systemImage: "folder") { importing = true }
        Text("Trip members only · Up to 32 MB per item. You can review before sharing.")
            .foregroundStyle(.secondary).font(.footnote)
        Button("Refresh album", systemImage: "arrow.clockwise") { load() }
        if items.isEmpty && !working && notice.isEmpty { Text("Share the first moment from your trip.") }
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 135))], spacing: 16) {
            ForEach(items) { item in
                Button { open(item) } label: {
                    VStack(alignment: .leading) {
                        if let image = UIImage(data: item.thumbnail) {
                            Color.clear.aspectRatio(1, contentMode: .fit)
                                .overlay { Image(uiImage: image).resizable().scaledToFill() }
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                                .overlay { if item.kind == "video" {
                                    Image(systemName: "play.circle.fill").font(.largeTitle).foregroundStyle(.white).shadow(radius: 4)
                                } }
                        }
                        Text(item.person.capitalized).bold()
                        Text(Date(timeIntervalSince1970: item.sent), style: .date).font(.caption)
                    }
                }
                .accessibilityLabel("\(item.kind.capitalized) from \(item.person.capitalized)")
            }
        }
        if more { Button("Load older") { load(before: items.last?.seq ?? 0) } }
    }

    private func capture(_ mode: Capture) {
        let type = mode == .video ? UTType.movie : .image
        guard UIImagePickerController.availableMediaTypes(for: .camera)?.contains(type.identifier) == true else {
            notice = "Camera unavailable. Choose an existing photo or video."
            return
        }
        run {
            guard await AVCaptureDevice.requestAccess(for: .video) else {
                notice = "Allow camera access in Settings or choose an existing photo or video."
                return
            }
            if mode == .video, !(await AVCaptureDevice.requestAccess(for: .audio)) {
                notice = "Allow microphone access in Settings to record a video with sound."
                return
            }
            try Task.checkCancellation()
            camera = mode
        }
    }

    @ViewBuilder private var detail: some View {
        Button("Back to album", systemImage: "chevron.left") { reset() }
        if let photo { Image(uiImage: photo).resizable().scaledToFit().accessibilityLabel("Family photo") }
        if let player { VideoPlayer(player: player).frame(height: 310) }
        if let draft {
            Text("Everyone on this trip can see the shared copy. The server removes location tags. Videos include recorded sound. Stay on this tab until sharing finishes.")
                .font(.footnote)
            Button("Share with family", systemImage: "person.3") { share(draft) }.buttonStyle(.borderedProminent)
        }
        if let viewing {
            Text("Shared by \(viewing.person.capitalized)")
            if viewing.removable {
                Button("Remove from album", role: .destructive) { removing = true }
                    .confirmationDialog("Remove for everyone?", isPresented: $removing) {
                        Button("Remove for everyone", role: .destructive) {
                            run {
                                _ = try await send(["action": "remove", "id": viewing.id])
                                reset()
                                try await page(0)
                            }
                        }
                    }
            }
        }
    }

    private func reset() {
        player?.pause()
        player = nil
        if let file { try? FileManager.default.removeItem(at: file) }
        file = nil
        draft = nil
        viewing = nil
        photo = nil
        notice = ""
    }

    private func prepare(_ value: AlbumSelection, item: AlbumItem? = nil) {
        reset()
        do {
            guard !value.bytes.isEmpty && value.bytes.count <= AlbumSelection.limit else { throw CocoaError(.fileReadTooLarge) }
            if value.video {
                let url = FileManager.default.temporaryDirectory
                    .appendingPathComponent("nest-album-\(UUID().uuidString).mov")
                try value.bytes.write(to: url, options: [.atomic, .completeFileProtection])
                file = url
                player = AVPlayer(url: url)
            } else {
                guard let image = UIImage(data: value.bytes) else { throw CocoaError(.fileReadCorruptFile) }
                photo = image
            }
            viewing = item
            if item == nil { draft = value; uploadID = UUID() }
        } catch { notice = "Choose a readable photo or shorter video under 32 MB." }
    }

    private func run(_ work: @escaping @MainActor () async throws -> Void) {
        guard !working else { return }
        working = true
        notice = ""
        operation = Task {
            defer { if !Task.isCancelled { working = false; canStopUpload = false } }
            do { try await work() }
            catch FamilyIdentity.Failure.expired { if !Task.isCancelled { signOut() } }
            catch {
                guard !Task.isCancelled else { return }
                switch error {
                case FamilyIdentity.AlbumFailure.removed:
                    notice = "This item is unavailable. Refresh the album."
                case FamilyIdentity.AlbumFailure.full:
                    notice = "The family album is full. Remove an item before sharing."
                case FamilyIdentity.AlbumFailure.tooLarge, CocoaError.fileReadTooLarge:
                    notice = "Choose a smaller photo or shorter video, up to 32 MB."
                case FamilyIdentity.AlbumFailure.format, CocoaError.fileReadCorruptFile:
                    notice = "Couldn’t read that file. Try a JPEG, PNG, MP4 or MOV."
                case FamilyIdentity.AlbumFailure.busy, FamilyIdentity.Failure.conflict:
                    notice = "Another upload may still be finishing. Wait a moment and try again."
                default:
                    notice = draft == nil ? "Couldn’t load the album. Check your connection and refresh." :
                        "Couldn’t confirm the upload. Tap Share again to retry the same item."
                }
            }
        }
    }

    private func send(_ input: [String: Any]) async throws -> Data {
        try Task.checkCancellation()
        guard let login = try PhoneSecrets.load(identity.keychainName), profile.expires > Date.now.timeIntervalSince1970
        else { throw FamilyIdentity.Failure.expired }
        var values = input
        values["as"] = profile.person
        let data = try await identity.album(String(decoding: login, as: UTF8.self),
                                            payload: JSONSerialization.data(withJSONObject: values, options: .withoutEscapingSlashes))
        try Task.checkCancellation()
        guard try PhoneSecrets.load(identity.keychainName) == login else { throw CancellationError() }
        return data
    }

    private func load(before: Int = 0) { run { try await page(before) } }
    private func page(_ before: Int) async throws {
        struct Page: Decodable { let items: [AlbumItem]; let more: Bool }
        let data = try await send(["action": "list", "before": before])
        let result = try JSONDecoder().decode(Page.self, from: data)
        items = (before == 0 ? [] : items) + result.items
        more = result.more
    }
    private func open(_ item: AlbumItem) {
        run {
            let bytes = try await send(["action": "get", "id": item.id])
            prepare(AlbumSelection(bytes: bytes, video: item.kind == "video"), item: item)
        }
    }
    private func share(_ value: AlbumSelection) {
        run {
            struct Receipt: Decodable { let next: Int }
            let size = value.bytes.count
            var offset = 0
            while offset < size {
                let end = min(size, offset + 512 * 1024)
                canStopUpload = end < size
                notice = end == size ? "Preparing shared copy…" : "Sharing · \(offset * 100 / size)%"
                let data = try await send(["action": "part", "kind": value.video ? "video" : "photo",
                                           "id": uploadID.uuidString.lowercased(), "size": size, "offset": offset,
                                           "data": value.bytes[offset..<end].base64EncodedString()])
                let next = try JSONDecoder().decode(Receipt.self, from: data).next
                guard next == end || next == size else { throw FamilyIdentity.Failure.unavailable }
                offset = next
            }
            reset()
            try await page(0)
        }
    }
}
#endif

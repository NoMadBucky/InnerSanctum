#if NEST_PREVIEW
import AVKit
import Photos
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

private struct AlbumCamera: UIViewControllerRepresentable {
    let movie: Bool
    let tagLocation: Bool
    let finish: (AlbumSelection?) -> Void
    @Environment(\.scenePhase) private var phase
    func makeCoordinator() -> Delegate { Delegate(tag: !movie && tagLocation, finish: finish) }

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

    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {
        if phase == .background { context.coordinator.location?.stop() }
        if phase == .active { context.coordinator.location?.start() }
    }

    static func dismantleUIViewController(_ controller: UIImagePickerController, coordinator: Delegate) {
        coordinator.location?.stop()
    }

    @MainActor final class Delegate: NSObject, UINavigationControllerDelegate, UIImagePickerControllerDelegate {
        let finish: (AlbumSelection?) -> Void
        var location: CameraLocation?
        init(tag: Bool, finish: @escaping (AlbumSelection?) -> Void) {
            self.finish = finish
            location = tag ? CameraLocation() : nil
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
            location?.stop()
            location = nil
            finish(nil)
        }
        func imagePickerController(_ picker: UIImagePickerController,
                                   didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            // Keep the picker’s file alive until the copy is complete.
            // Reading a movie or encoding a full camera image can be slow.
            picker.view.isUserInteractionEnabled = false
            let metadata = info[.mediaMetadata] as? NSDictionary
            let tag = location?.photo(metadata)
            location?.stop()
            location = nil
            if let url = info[.mediaURL] as? URL {
                readMovie(url, picker: picker)
            } else if let image = info[.originalImage] as? UIImage {
                encodePhoto(image, tag: tag, at: CameraLocation.shutterTime(metadata), picker: picker)
            } else { finish(nil) }
        }

        private func encodePhoto(_ image: UIImage, tag: PhotoLocation?, at shutter: Date, picker: UIImagePickerController) {
            Task { [weak self, weak picker] in
                let value = await AlbumSelection.captured(image, location: tag, at: shutter)
                guard let self, let picker else { return }
                if value.preview != nil && (1...AlbumSelection.limit).contains(value.bytes.count) {
                    finish(value)
                } else {
                    // Keep the only copy and the original shutter metadata
                    // with the picker until the user chooses what to do.
                    let alert = UIAlertController(title: "Couldn’t prepare this photo",
                                                  message: "Retry to keep this photo. Discarding loses this shot.",
                                                  preferredStyle: .alert)
                    alert.addAction(UIAlertAction(title: "Retry", style: .default) { [weak self, weak picker] _ in
                        if let picker { self?.encodePhoto(image, tag: tag, at: shutter, picker: picker) }
                    })
                    alert.addAction(UIAlertAction(title: "Discard", style: .destructive) { [weak self] _ in self?.finish(nil) })
                    picker.present(alert, animated: true)
                }
            }
        }

        private func readMovie(_ url: URL, picker: UIImagePickerController) {
            Task { [weak self, weak picker] in
                do {
                    let result = try await AlbumSelection.captured(url)
                    self?.finish(result)
                } catch {
                    guard let picker else { return }
                    let alert = UIAlertController(title: "Couldn’t open this recording",
                                                   message: "Check available storage and retry. Discarding loses this recording.",
                                                   preferredStyle: .alert)
                    alert.addAction(UIAlertAction(title: "Retry", style: .default) { [weak self, weak picker] _ in
                        if let picker { self?.readMovie(url, picker: picker) }
                    })
                    alert.addAction(UIAlertAction(title: "Discard", style: .destructive) { [weak self] _ in
                        try? FileManager.default.removeItem(at: url)
                        self?.finish(nil)
                    })
                    picker.present(alert, animated: true)
                }
            }
        }
    }
}

struct AlbumScreen: View {
    @Bindable var store: TripStore
    @State private var older: [AlbumItem] = []
    @State private var more: Bool?
    @State private var notice = ""
    @State private var working = false
    @State private var saving = false
    @State private var unreadable: UUID?
    @State private var selection: PhotosPickerItem?
    private enum Capture: String, Identifiable {
        case photo, video, raw
        var id: String { rawValue }
    }
    @State private var camera: Capture?
    @AppStorage("keepCameraLocations") private var tagCamera = true
    @State private var includeLocation = false
    @State private var cameraReview = false
    @State private var unsavedCapture = false
    @State private var discardCapture = false
    @State private var importing = false
    @State private var draft: AlbumSelection?
    @State private var local: UUID?
    @State private var viewing: AlbumItem?
    private var photo: UIImage? { draft?.preview }
    @State private var inspectingPhoto = false
    @State private var player: AVPlayer?
    @State private var file: URL?
    @State private var rawFile: RawFile?
    @State private var exportingRaw = false
    @State private var removing = false
    @State private var operation: Task<Void, Never>?
    @State private var download: Task<Void, Never>?
    @Environment(\.scenePhase) private var phase
    @Environment(\.dynamicTypeSize) private var textSize

    private var showingDetail: Bool { draft != nil || viewing != nil || local != nil }
    private var localItem: TripWork.Media? {
        guard let local else { return nil }
        return store.work.media.first { $0.id == local }
    }
    private var rawSize: Int? { draft?.raw?.count ?? localItem?.rawByteCount }
    private var hasCamera: Bool {
        #if DEBUG && targetEnvironment(simulator)
        if TripRehearsal.camera { return true }
        #endif
        return UIImagePickerController.isSourceTypeAvailable(.camera)
    }

    var body: some View {
        GeometryReader { bounds in
            let layout = TripLayout(width: bounds.size.width, text: textSize)
            ScrollView {
                LazyVStack(spacing: 14) {
                    if store.offline || store.work.queued > 0 || !store.writable || store.storageIssue != nil {
                        SyncStatus(store: store)
                    }
                    if saving { ProgressView("Saving privately…") }
                    else if working { ProgressView() }
                    if draft == nil { feedback }
                    if showingDetail {
                        detail(layout)
                    } else if layout.wide {
                        HStack(alignment: .top, spacing: 28) {
                            LazyVStack(spacing: 14) { library }
                                .frame(width: layout.column)
                            LazyVStack(spacing: 14) { shared }
                        }
                    } else {
                        library
                        shared
                    }
                }
                .frame(maxWidth: layout.wide ? 1290 : 680)
                .padding()
                .disabled(working || saving)
            }
            // A photo selected after scrolling should open with its back
            // control visible, including in a small iPad window.
            .id(showingDetail)
        }
        .background(Color.tripPaper)
        .navigationTitle("Family album")
        .navigationBarTitleDisplayMode(.inline)
        .privacySensitive()
        .onAppear { store.albumVisible = true; store.requestSync() }
        .onChange(of: store.album.items.map(\.id)) { _, _ in older = []; more = nil }
        .refreshable { await store.refreshAlbum() }
        .onDisappear {
            store.albumVisible = false
            guard camera == nil && !importing && !exportingRaw && !inspectingPhoto else { return }
            // A save outlives navigation. Keep the review disabled until it
            // completes so its callback cannot reset a newer selection.
            if saving { stopPlayback(); return }
            operation?.cancel()
            working = false
            // Continue reviewing a capture after a quick look at Chat or
            // Trip. A recording too large to save may still be the only copy.
            if cameraReview { stopPlayback() } else { reset() }
            older = []
            more = nil
        }
        .onChange(of: phase) { _, value in if value != .active { player?.pause() } }
        .alert("Can’t open this local copy", isPresented: Binding(
            get: { unreadable != nil }, set: { if !$0 { unreadable = nil } }
        ), presenting: unreadable) { id in
            Button("Remove entry", role: .destructive) {
                do { try store.removeLocal(id) }
                catch { notice = "Couldn’t remove this entry. Check storage and try again." }
            }
            Button("Cancel", role: .cancel) {}
        } message: { _ in
            Text("The file is missing or damaged. You can choose the original again from Photos or Files. Removing this entry deletes its local data and leaves the shared album alone.")
        }
        .fullScreenCover(isPresented: $inspectingPhoto) {
            if let photo { PhotoViewer(image: photo) }
        }
        .fullScreenCover(item: $camera) { capture in
            if capture == .raw {
                RawCamera(tagLocation: tagCamera) { picked in
                    camera = nil
                    if let picked { reviewCapture(picked, requestedRAW: true) }
                }
            } else {
                #if DEBUG && targetEnvironment(simulator)
                if TripRehearsal.camera {
                    SampleCamera(tagLocation: tagCamera, finish: finishCamera)
                } else { systemCamera(capture) }
                #else
                systemCamera(capture)
                #endif
            }
        }
        .fileExporter(isPresented: $exportingRaw, document: rawFile, contentType: RawFile.type,
                      defaultFilename: "Family Nest \(String((local ?? UUID()).uuidString.prefix(8)))") { result in
            switch result {
            case .success:
                unsavedCapture = false
                notice = "RAW saved to Files."
            case .failure: notice = "Couldn’t save the DNG. Check storage and try again."
            }
            rawFile = nil
        }
        .onChange(of: exportingRaw) { if !exportingRaw { rawFile = nil } }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.image, .movie]) { result in
            guard let url = try? result.get() else { return }
            run {
                let access = url.startAccessingSecurityScopedResource()
                defer { if access { url.stopAccessingSecurityScopedResource() } }
                let picked = try await AlbumSelection.imported(url)
                try Task.checkCancellation()
                prepare(picked)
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

    private func systemCamera(_ capture: Capture) -> some View {
        AlbumCamera(movie: capture == .video, tagLocation: tagCamera, finish: finishCamera)
            .ignoresSafeArea()
            .overlay { if phase != .active { Color.black.ignoresSafeArea() } }
    }

    private func finishCamera(_ picked: AlbumSelection?) {
        camera = nil
        if let picked { reviewCapture(picked) }
    }

    @ViewBuilder private var library: some View {
        VStack(spacing: 12) {
            PhotosPicker(selection: $selection, matching: .any(of: [.images, .videos])) {
                Label("Choose photo or video", systemImage: "photo.on.rectangle")
                    .frame(maxWidth: .infinity)
            }.buttonStyle(.borderedProminent).tint(.nestFill).controlSize(.large)
            #if DEBUG && targetEnvironment(simulator)
            if TripRehearsal.enabled && ProcessInfo.processInfo.arguments.contains("-sample-capture") {
                Button("Review sample capture") {
                    run { reviewCapture(await AlbumSelection.captured(UIImage(named: "ParentBirds")!)) }
                }
            }
            if TripRehearsal.enabled && ProcessInfo.processInfo.arguments.contains("-sample-raw") {
                Button("Review sample RAW") {
                    run {
                        guard let value = await TripRehearsal.rawPhoto() else { throw CocoaError(.fileReadCorruptFile) }
                        reviewCapture(value, requestedRAW: true)
                    }
                }
            }
            #endif
            ViewThatFits(in: .horizontal) {
                HStack { cameraControls }.fixedSize(horizontal: true, vertical: false)
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 130))]) { cameraControls }
            }.buttonStyle(.bordered)
            if hasCamera {
                Toggle(isOn: $tagCamera) {
                    Text("Keep camera locations").font(.subheadline).fixedSize(horizontal: false, vertical: true)
                }
                    .frame(minHeight: 44)
                    .accessibilityIdentifier("camera-location")
                Text("New captures are saved privately here. You choose whether to share each photo and its location.")
                    .foregroundStyle(.secondary).font(.footnote)
            }
            Text("Share up to 32 MB each. Review before sharing.").foregroundStyle(.secondary).font(.footnote)
        }
        .disabled(!store.writable)
        if !store.albumNotice.isEmpty { Text(store.albumNotice).font(.callout).accessibilityAddTraits(.updatesFrequently) }
        if !store.work.media.isEmpty { localCopies }
    }

    @ViewBuilder private var shared: some View {
        HStack {
            Text("Shared with family").font(.headline)
            Spacer()
            Button("Refresh album", systemImage: "arrow.clockwise") {
                run { await store.refreshAlbum() }
            }.labelStyle(.iconOnly).frame(minWidth: 44, minHeight: 44)
        }
        if store.offline || store.albumUnavailable {
            Label(store.album.items.isEmpty ? "Connect to load the shared album." : "Saved previews. Connect to open the full files.",
                  systemImage: "wifi.slash").font(.footnote)
        } else if store.album.items.isEmpty && !working && store.writable {
            ContentUnavailableView("No shared moments yet", systemImage: "photo.on.rectangle.angled",
                                   description: Text("Choose a photo to share it with the family."))
        }
        LazyVGrid(columns: [GridItem(.adaptive(minimum: textSize.isAccessibilitySize ? 230 : 130))], spacing: 16) {
            ForEach(store.album.items + older) { item in
                Button { open(item) } label: {
                    VStack(alignment: .leading) {
                        Color.clear.aspectRatio(1, contentMode: .fit)
                            .overlay { SharedPreview(item: item).scaledToFill() }
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                            .overlay { if item.kind == "video" {
                                Image(systemName: "play.circle.fill").font(.largeTitle).foregroundStyle(.white).shadow(radius: 4)
                            } }
                        Text(item.person.capitalized).font(.subheadline.weight(.semibold)).foregroundStyle(.primary)
                        Text(Date(timeIntervalSince1970: item.sent), format: .dateTime.month().day().hour().minute())
                            .font(.caption).foregroundStyle(.secondary)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(item.kind.capitalized) from \(item.person.capitalized)")
                .accessibilityValue(Date(timeIntervalSince1970: item.sent).formatted(date: .abbreviated, time: .shortened))
            }
        }
        if more ?? store.album.more {
            Button("Load older") {
                run {
                    let cursor = older.last?.seq ?? store.album.items.last?.seq ?? 0
                    let result = try await store.albumPage(before: cursor)
                    guard cursor == (older.last?.seq ?? store.album.items.last?.seq) else { return }
                    older.append(contentsOf: result.items)
                    more = result.more
                }
            }.disabled(store.offline)
        }
    }

    @ViewBuilder private var cameraControls: some View {
        if hasCamera {
            Button("Photo", systemImage: "camera") { capture(.photo) }
            Button("RAW", systemImage: "camera.aperture") { capture(.raw) }
                .accessibilityHint("Take a RAW photo on a supported rear camera.")
            Button("Video", systemImage: "video") { capture(.video) }
        }
        Button("Files", systemImage: "folder") { importing = true }
    }

    @State private var showAllLocal = false
    @ViewBuilder private var localCopies: some View {
        let local = store.work.media.reversed()
        let count = local.count
        HStack {
            Text("On this \(nestDeviceName)").font(.headline)
            Spacer()
            if count > 2 {
                Button(showAllLocal ? "Show less" : "Show all \(count)") { showAllLocal.toggle() }
                    .font(.subheadline.weight(.semibold))
            }
        }
        // Keep shared photos within reach even after a long day of saves.
        // Always leave active shares and items needing attention visible.
        ForEach(local.filter { item in
            showAllLocal || [.queued, .failed, .paused].contains(item.state) ||
                local.prefix(2).contains(where: { $0.id == item.id })
        }) { item in
            localRow(item)
        }
    }

    private func localRow(_ item: TripWork.Media) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                Button {
                    run {
                        do {
                            let bytes = item.byteCount == 0 ? Data() : try await store.localMedia(item.id)
                            let value = await AlbumSelection.reopened(bytes, item: item)
                            try Task.checkCancellation()
                            prepare(value, localID: item.id)
                        } catch CocoaError.fileReadNoSuchFile, CocoaError.fileReadCorruptFile {
                            guard !Task.isCancelled else { return }
                            if item.rawByteCount != nil {
                                // A broken JPEG must never hide a good DNG.
                                prepare(AlbumSelection(bytes: Data(), video: false, location: item.location,
                                                       capturedAt: item.capturedAt), localID: item.id)
                            } else if item.state == .queued { notice = "Pause sharing to remove this unreadable file." }
                            else { unreadable = item.id }
                        } catch { if !Task.isCancelled { notice = "Couldn’t open this local copy." } }
                    }
                } label: {
                    HStack {
                        LocalThumbnail(store: store, item: item)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(item.video ? "Video" : item.rawByteCount != nil ? "RAW photo" : "Photo").font(.headline)
                            Text(item.capturedAt ?? item.created, format: .dateTime.month().day().hour().minute()).font(.caption)
                            switch item.state {
                            case .saved: Text("Only on this \(nestDeviceName)")
                            case .shared: Text("Saved here · Shared")
                            case .removed: Text("Saved here · Removed from album")
                            case .paused: Text("Sharing paused")
                            case .queued: Text(store.uploading == item.id ? "Sharing…" : "Waiting to share")
                            case .failed: Text("Needs review")
                            }
                            if item.location != nil {
                                Label(item.includeLocation == true && item.state != .removed ? "Location included" : "Private location",
                                      systemImage: "location.fill").font(.caption)
                            }
                        }.font(.subheadline)
                    }
                }.buttonStyle(.plain)
                .accessibilityIdentifier("local-media-\(item.state.rawValue)")
                Spacer()
                if item.state == .queued {
                    Button("Pause") { changeLocal(item.id, pause: true) }
                } else if item.state == .paused {
                    Button("Resume") { changeLocal(item.id) }.disabled(store.uploading == item.id)
                } else {
                    Image(systemName: "chevron.right").foregroundStyle(.secondary).accessibilityHidden(true)
                }
            }
            if store.uploading == item.id { ProgressView(value: store.progress) }
            if let problem = item.problem { Text(problem).font(.footnote).foregroundStyle(.secondary) }
        }
        .padding(12)
        .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 18))
    }

    private func changeLocal(_ id: UUID, pause: Bool = false, withLocation: Bool = false) {
        do {
            if pause { try store.pauseShare(id) } else { try store.share(id, includeLocation: withLocation) }
            reset()
        } catch { notice = "Couldn’t update this copy. Check storage and try again." }
    }

    private func capture(_ mode: Capture) {
        #if DEBUG && targetEnvironment(simulator)
        if TripRehearsal.camera && mode != .video {
            camera = mode
            return
        }
        #endif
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

    private func reviewCapture(_ value: AlbumSelection, requestedRAW: Bool = false) {
        prepare(value)
        guard let draft else { return }
        cameraReview = true
        unsavedCapture = true
        if requestedRAW && value.raw == nil { notice = "RAW capture failed. Only the JPEG is available." }
        // Unlike an import, this can be the only copy. Seal it immediately
        // so a relaunch or expired login during review doesn't lose a shot.
        // Only an explicit Share can put this private item into the outbox.
        guard draft.oversizedMovie == nil else { return }
        do {
            let write = try store.saveCapture(draft.bytes, video: draft.video, location: draft.location, raw: draft.raw,
                                              capturedAt: draft.capturedAt)
            saving = true
            Task {
                defer { saving = false }
                do {
                    local = try await write.value
                    unsavedCapture = false
                    // Reopen the protected DNG only for export.
                    self.draft?.raw = nil
                } catch { notice = "Couldn’t save on this device. Check available storage." }
            }
        } catch { notice = "Couldn’t save on this device. Check available storage." }
    }

    @ViewBuilder private func detail(_ layout: TripLayout) -> some View {
        Button("Back to album", systemImage: "chevron.left") {
            if unsavedCapture { discardCapture = true } else { reset() }
        }
        .frame(minHeight: 44)
        .alert("Discard this capture?", isPresented: $discardCapture) {
            Button("Keep reviewing", role: .cancel) {}
            Button("Discard", role: .destructive) { reset() }
        } message: {
            Text(draft?.oversizedMovie != nil
                 ? "This is the only copy. Save the recording to Photos before leaving."
                 : rawSize != nil ? "This is the only RAW original. Save the DNG or keep it on this device first."
                 : "This is the only copy. Choose Keep on this \(nestDeviceName) or Save to Photos to keep it.")
        }
        if cameraReview, localItem?.state == .saved {
            Label("Saved privately on this \(nestDeviceName)", systemImage: "lock.fill")
                .font(.subheadline.weight(.semibold)).foregroundStyle(Color.nest)
                .accessibilityIdentifier("capture-saved")
        } else if unsavedCapture && !saving && draft?.oversizedMovie == nil {
            Label("This capture isn’t saved. Keep it here or export it before closing the app.",
                  systemImage: "exclamationmark.triangle").font(.callout.weight(.semibold))
        }
        if layout.wide {
            HStack(alignment: .top, spacing: 24) {
                VStack(spacing: 14) { preview(wide: true) }
                    .frame(maxWidth: .infinity)
                VStack(spacing: 16) { actions }
                    .padding(18).frame(width: layout.column)
                    .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 20))
            }
        } else {
            preview(wide: false)
            actions
        }
    }

    @ViewBuilder private func preview(wide: Bool) -> some View {
        if let photo {
            Image(uiImage: photo).resizable().scaledToFit()
                .clipShape(RoundedRectangle(cornerRadius: 14)).accessibilityLabel("Family photo")
                .onTapGesture { inspectingPhoto = true }
                .overlay(alignment: .bottomTrailing) {
                    Button { inspectingPhoto = true } label: {
                        Image(systemName: "arrow.up.left.and.arrow.down.right")
                            .font(.body.weight(.semibold)).frame(width: 44, height: 44)
                            .foregroundStyle(.white).background(.black.opacity(0.65), in: Circle())
                    }
                    .accessibilityLabel("View full screen")
                    .padding(8)
                }
        } else if rawSize != nil {
            ContentUnavailableView("RAW original", systemImage: "camera.aperture",
                                   description: Text("JPEG preview unavailable."))
        }
        if let viewing, draft == nil {
            SharedPreview(item: viewing).scaledToFit().accessibilityLabel("Saved preview")
            if download != nil {
                ProgressView(viewing.kind == "video" ? "Opening video…" : "Opening photo…")
            } else if !store.reachable {
                Text("Saved preview. Connect to open the full file.").font(.callout)
            } else {
                Button(viewing.kind == "video" ? "Load full video" : "Load full photo") { open(viewing) }
            }
        }
        if let draft, draft.video {
            ZStack {
                if let player { VideoPlayer(player: player) }
                else if notice.isEmpty { ProgressView("Opening video…") }
            }
            .frame(height: wide ? 420 : 310)
            .task {
                guard player == nil else { return }
                if let original = draft.oversizedMovie {
                    player = AVPlayer(url: original.url)
                    return
                }
                do {
                    let url = try await AlbumPlayback.temporaryMovie(draft.bytes)
                    guard !Task.isCancelled else { try? FileManager.default.removeItem(at: url); return }
                    file = url
                    player = AVPlayer(url: url)
                } catch {
                    if !Task.isCancelled { notice = "Couldn’t prepare playback. Check available storage." }
                }
            }
        }
    }

    @ViewBuilder private var actions: some View {
        if let draft {
            if let rawSize {
                Label("RAW · DNG · \(rawSize.formatted(.byteCount(style: .file)))", systemImage: "camera.aperture")
                    .font(.headline)
                Text(draft.bytes.isEmpty
                     ? "JPEG unavailable. Save the RAW original to Photos or Files."
                     : "The DNG stays private. Sharing sends a JPEG and keeps the RAW original here.")
                    .font(.footnote)
            }
            if let tag = draft.location {
                locationInfo(tag, sharing: !draft.bytes.isEmpty)
            } else if cameraReview && !draft.video {
                Label(tagCamera ? "No location available for this photo." : "Photo location off.", systemImage: "location.slash")
                    .font(.footnote)
            }
            if draft.oversizedMovie != nil {
                Text("This recording exceeds 32 MB. Save it to Photos before closing the app. Trim it in Photos to share a shorter copy.")
                    .font(.callout.weight(.semibold))
            } else if viewing == nil {
                if let local, let item = localItem {
                    if item.state == .shared {
                        Text("Shared with family. You also kept this copy on your \(nestDeviceName).")
                    } else if item.state == .removed {
                        Text("This upload was removed from the album. You still have your local copy.")
                    } else if item.finalAttempted {
                        Text("The family may already have this item. Retrying uses the same upload.").font(.footnote)
                    } else if !draft.bytes.isEmpty { shareNotice }
                    if item.state == .queued {
                        Button("Pause sharing") { changeLocal(local, pause: true) }
                    } else if item.state != .shared && item.state != .removed && !draft.bytes.isEmpty {
                        Button(item.state == .saved ? "Share with family" : "Retry sharing", systemImage: "person.3") {
                            changeLocal(local, withLocation: item.state == .saved && includeLocation)
                        }.buttonStyle(.borderedProminent).tint(.nestFill).disabled(store.uploading == local)
                    }
                } else if local == nil && !draft.bytes.isEmpty {
                    shareNotice
                    if unsavedCapture && rawSize == nil {
                        Text("Sharing also keeps this capture here. Save it to Photos before signing out.")
                            .font(.footnote.weight(.semibold))
                    }
                    Button("Share with family", systemImage: "person.3") { keep(draft, share: true) }
                        .buttonStyle(.borderedProminent).tint(.nestFill)
                } else if local != nil { Text("Shared with family.") }
            }
            if local == nil && draft.oversizedMovie == nil {
                Button("Keep on this \(nestDeviceName)", systemImage: "lock") { keep(draft, share: false) }
                Text("Keeps a private copy in Family Nest until you remove it or sign out. You can share it later.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            if rawSize != nil {
                Button("Save RAW to Photos", systemImage: "square.and.arrow.down") { export(draft, raw: true) }
                Button("Save DNG to Files", systemImage: "folder") { exportFile(draft) }
                if !draft.bytes.isEmpty {
                    Button("Save JPEG to Photos", systemImage: "photo") { export(draft) }
                }
            } else {
                Button("Save to Photos", systemImage: "square.and.arrow.down") { export(draft) }
            }
            feedback
            Text("Exported copies remain after sign-out and may sync with iCloud.").font(.caption).foregroundStyle(.secondary)
            if let local, let item = localItem, item.state != .queued {
                Button("Delete local copy", role: .destructive) { removing = true }
                    .frame(minHeight: 44)
                    .disabled(store.uploading == local)
                    .confirmationDialog(rawSize == nil ? "Delete from this \(nestDeviceName)?" : "Delete this local RAW original and its JPEG?",
                                        isPresented: $removing, titleVisibility: .visible) {
                        Button("Delete from this \(nestDeviceName)", role: .destructive) {
                            do { try store.removeLocal(local); reset() }
                            catch { notice = "Couldn’t remove this copy." }
                        }
                    } message: {
                        Text("This may be your only copy. Shared items and exports to Photos or Files will stay there.")
                    }
            }
        }
        if let viewing {
            Text("Shared by \(viewing.person.capitalized)")
            if viewing.removable {
                Button("Remove from album", role: .destructive) { removing = true }
                    .disabled(!store.reachable)
                    .confirmationDialog("Remove for everyone?", isPresented: $removing) {
                        Button("Remove for everyone", role: .destructive) {
                            download?.cancel()
                            download = nil
                            run {
                                try await store.removeShared(viewing)
                                older = []
                                more = nil
                                reset()
                            }
                        }
                    }
            }
        }
    }

    @ViewBuilder private var feedback: some View {
        if !notice.isEmpty { Text(notice).font(.callout).accessibilityAddTraits(.updatesFrequently) }
    }

    private var shareNotice: some View {
        Text(draft?.video == true
             ? "Everyone on this trip can see the shared video and hear its sound. The server removes location tags."
             : "Everyone on this trip can see the shared photo once you connect.")
            .font(.footnote)
    }

    @ViewBuilder private func locationInfo(_ tag: PhotoLocation, sharing: Bool) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Label("Photo location", systemImage: "location.fill").font(.headline)
            Text(verbatim: String(format: "%.5f° %@   %.5f° %@", abs(tag.latitude), tag.latitude < 0 ? "S" : "N",
                                  abs(tag.longitude), tag.longitude < 0 ? "W" : "E"))
                .font(.subheadline.monospacedDigit()).textSelection(.enabled)
            if viewing == nil && sharing && (local == nil || localItem?.state == .saved) {
                Toggle(isOn: $includeLocation) {
                    Text("Include location with family").font(.subheadline.weight(.medium))
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(minHeight: 44)
                .accessibilityIdentifier("share-photo-location")
                Text(includeLocation ? "Everyone on this trip can save the coordinates with this photo."
                     : "The family copy leaves out the location. Your saved copies keep it.")
                    .font(.footnote)
            } else {
                Text(viewing != nil || localItem?.includeLocation == true
                     ? "The family copy includes this location. Saved copies keep it."
                     : "Only your saved copies keep this location.")
                    .font(.footnote)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Color.nest.opacity(0.08), in: RoundedRectangle(cornerRadius: 14))
    }

    private func stopPlayback() {
        player?.pause()
        player = nil
        if let file { try? FileManager.default.removeItem(at: file) }
        file = nil
    }

    private func reset() {
        download?.cancel()
        download = nil
        stopPlayback()
        cameraReview = false
        includeLocation = false
        unsavedCapture = false
        draft = nil
        local = nil
        viewing = nil
        notice = ""
    }

    private func prepare(_ value: AlbumSelection, item: AlbumItem? = nil, localID: UUID? = nil) {
        reset()
        do {
            let raw = value.raw != nil || store.work.media.contains { $0.id == localID && $0.rawByteCount != nil }
            guard (!value.bytes.isEmpty || raw || value.oversizedMovie != nil), value.bytes.count <= AlbumSelection.limit else {
                throw CocoaError(.fileReadTooLarge)
            }
            var selection = value
            if !value.video && value.preview == nil {
                guard raw else { throw CocoaError(.fileReadCorruptFile) }
                selection = AlbumSelection(bytes: Data(), video: false, location: value.location, raw: value.raw,
                                           capturedAt: value.capturedAt)
            }
            viewing = item
            local = localID
            draft = selection
        } catch {
            if let localID, store.work.media.first(where: { $0.id == localID })?.state != .queued {
                unreadable = localID
            } else { notice = "Choose a readable photo or shorter video under 32 MB." }
        }
    }

    private func run(_ work: @escaping @MainActor () async throws -> Void) {
        guard !working, !saving else { return }
        working = true
        notice = ""
        operation = Task {
            defer { if !Task.isCancelled { working = false } }
            do { try await work() }
            catch {
                guard !Task.isCancelled else { return }
                switch error {
                case FamilyIdentity.AlbumFailure.removed:
                    notice = "This item is unavailable. Refresh the album."
                case FamilyIdentity.AlbumFailure.tooLarge, CocoaError.fileReadTooLarge:
                    notice = "Choose a smaller photo or shorter video, up to 32 MB."
                case FamilyIdentity.AlbumFailure.format, CocoaError.fileReadCorruptFile:
                    notice = "Couldn’t read that file. Try a JPEG, PNG, MP4 or MOV."
                default:
                    notice = "Couldn’t confirm the change. Check your connection and refresh."
                }
            }
        }
    }

    private func open(_ item: AlbumItem) {
        reset()
        viewing = item
        guard store.reachable else { return }
        download = Task {
            defer { if !Task.isCancelled { download = nil } }
            do {
                let bytes = try await store.download(item)
                let value = try await AlbumSelection.received(bytes, video: item.kind == "video")
                guard !Task.isCancelled, viewing?.id == item.id else { return }
                download = nil
                prepare(value, item: item)
            } catch FamilyIdentity.AlbumFailure.removed {
                guard !Task.isCancelled else { return }
                download = nil
                reset()
                older = []
                more = nil
                notice = "This item has been removed from the family album."
                await store.refreshAlbum()
            } catch {
                guard !Task.isCancelled else { return }
                notice = "Couldn’t download this item. Reconnect and try again."
            }
        }
    }

    private func keep(_ value: AlbumSelection, share: Bool) {
        guard !saving, !working else { return }
        // A deliberate save must finish if the family switches tabs while
        // the protected file is being written. The store guards the login.
        saving = true
        // The camera can produce the only copy of this moment. Record
        // retention in the same write that queues the upload.
        let keepCapture = cameraReview
        let tagged = share && includeLocation
        Task {
            defer { saving = false }
            do {
                try await store.keep(value.bytes, video: value.video, share: share, keepAfterSharing: keepCapture,
                                     location: value.location, includeLocation: tagged, raw: value.raw,
                                     capturedAt: value.capturedAt)
                reset()
            } catch { notice = "Couldn’t save on this device. Check available storage." }
        }
    }

    private func original(_ value: AlbumSelection) async throws -> Data {
        if let raw = value.raw { return raw }
        guard let local else { throw CocoaError(.fileReadNoSuchFile) }
        return try await store.rawPhoto(local)
    }

    private func exportFile(_ value: AlbumSelection) {
        run {
            do {
                let original = try await original(value)
                try Task.checkCancellation()
                rawFile = RawFile(original)
                exportingRaw = true
            } catch {
                if !Task.isCancelled { notice = "Couldn’t open this DNG. Unlock your device and retry." }
            }
        }
    }

    private func export(_ value: AlbumSelection, raw: Bool = false) {
        run {
            let permission = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
            guard permission == .authorized || permission == .limited else {
                notice = value.oversizedMovie != nil ? "Allow adding to Photos in Settings to save this recording."
                    : "Allow adding to Photos in Settings, or keep a private copy here."
                return
            }
            try Task.checkCancellation()
            do {
                let bytes = raw ? try await original(value) : try await value.forPhotos()
                try Task.checkCancellation()
                // PhotoKit runs the transaction on its own queue. An inferred
                // main-actor closure traps at runtime under Swift 6.
                try await PHPhotoLibrary.shared().performChanges { @Sendable in
                    let create = PHAssetCreationRequest.forAsset()
                    if let captured = value.capturedAt { create.creationDate = captured }
                    if let location = value.location { create.location = location.assetLocation }
                    if let recording = value.oversizedMovie {
                        create.addResource(with: .video, fileURL: recording.url, options: nil)
                    } else if raw {
                        let options = PHAssetResourceCreationOptions()
                        options.originalFilename = "Family-Nest-\(UUID().uuidString.prefix(8)).dng"
                        if #available(iOS 26, *) { options.contentType = RawFile.type }
                        else { options.uniformTypeIdentifier = RawFile.type.identifier }
                        create.addResource(with: .photo, data: bytes, options: options)
                    } else {
                        create.addResource(with: value.video ? .video : .photo, data: bytes, options: nil)
                    }
                }
                guard !Task.isCancelled else { return }
                if raw || value.raw == nil { unsavedCapture = false }
                notice = raw ? "RAW saved to Photos." : "Saved to Photos."
            } catch {
                if !Task.isCancelled {
                    notice = raw ? "Couldn’t save RAW to Photos. Try Save DNG to Files."
                        : "Couldn’t save to Photos. Check available storage."
                }
            }
        }
    }
}

private struct SharedPreview: View {
    let item: AlbumItem
    @State private var image: UIImage?

    var body: some View {
        Group {
            if let image { Image(uiImage: image).resizable() }
            else { Color.nest.opacity(0.08).aspectRatio(1, contentMode: .fit) }
        }
        .task(id: item.id) {
            let result = await AlbumSelection.sharedPreview(item.thumbnail)
            if !Task.isCancelled { image = result }
        }
    }
}

private struct LocalThumbnail: View {
    let store: TripStore
    let item: TripWork.Media
    @State private var photo: UIImage?

    var body: some View {
        Group {
            if let photo { Image(uiImage: photo).resizable().scaledToFill() }
            else { Image(systemName: item.video ? "video" : "photo").foregroundStyle(Color.nest) }
        }
        .frame(width: 62, height: 62)
        .background(Color.nest.opacity(0.1))
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .accessibilityHidden(true)
        .task(id: item.id) {
            let thumbnail = await store.localThumbnail(item.id)
            if !Task.isCancelled { photo = thumbnail }
        }
    }
}
#endif

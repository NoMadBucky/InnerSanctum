#if DEBUG
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

struct FilesScreen: View {
    @Binding var seat: LabSeat
    let chat: Conversation
    @State private var selected: PhotosPickerItem?
    @State private var importing = false
    @State private var loading = false
    @State private var preview: Preview?
    @State private var problem: String?

    private struct Preview: Identifiable {
        let id = UUID()
        let data: Data
        let name: String
        let photo: Bool
        let outgoing: Bool
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    PhotosPicker(selection: $selected, matching: .images) {
                        Label("Choose photo", systemImage: "photo")
                    }
                    Button("Choose file", systemImage: "doc") { importing = true }
                } footer: {
                    Text("\(FamilyLab.mode) · \(seat.name). Photos are resized and stripped of metadata. Documents keep their original contents. Up to 1 MB.")
                }
                .disabled(!chat.connected || chat.busy || loading)

                if let error = problem ?? chat.problem { Label(error, systemImage: "exclamationmark.circle") }
                if loading || chat.busy { ProgressView() }
                Section("Shared with family") {
                    let items = chat.messages(for: seat).filter { $0.file != nil }
                    if items.isEmpty { Text("No shared files on this phone.").foregroundStyle(.secondary) }
                    ForEach(items.reversed()) { message in
                        if let file = message.file {
                            Button {
                                Task { await open(message, file: file) }
                            } label: {
                                Label {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(file.name).foregroundStyle(.primary)
                                        Text("From \(message.from.name) · \(message.sent, style: .date)")
                                            .font(.caption).foregroundStyle(.secondary)
                                    }
                                } icon: {
                                    Image(systemName: file.isPhoto ? "photo" : "doc")
                                }
                            }
                            .disabled(loading || chat.busy)
                        }
                    }
                }
            }
            .navigationTitle("Photos & Files")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { SeatMenu(seat: $seat).disabled(loading || chat.busy) }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Refresh", systemImage: "arrow.clockwise") {
                        problem = nil
                        Task { await chat.refresh(seat) }
                    }
                    .disabled(chat.busy)
                }
            }
            .task { await chat.refresh(seat) }
            .refreshable { await chat.refresh(seat) }
            .onChange(of: selected) { _, item in
                if let item { Task { await loadPhoto(item) } }
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.data]) { result in
                do {
                    let url = try result.get()
                    let data = try SharedDocument.read(url, limit: 1_000_000)
                    preview = Preview(data: data, name: url.lastPathComponent, photo: false, outgoing: true)
                    problem = nil
                } catch { problem = error.localizedDescription }
            }
            .sheet(item: $preview) { item in
                FilePreview(item: item, seat: seat, chat: chat)
            }
        }
    }

    private func open(_ message: FamilyMessage, file: FamilyMessage.FileKey) async {
        loading = true
        defer { loading = false }
        do {
            let data = try await chat.download(message, as: seat)
            preview = Preview(data: data, name: file.name, photo: file.isPhoto, outgoing: false)
            problem = nil
        } catch { problem = "Couldn’t verify and open this file. Refresh and try again." }
    }

    private func loadPhoto(_ item: PhotosPickerItem) async {
        loading = true
        defer { loading = false; selected = nil }
        let options = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                       kCGImageSourceCreateThumbnailWithTransform: true,
                       kCGImageSourceThumbnailMaxPixelSize: 1400] as CFDictionary
        guard let data = try? await item.loadTransferable(type: Data.self),
              let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options),
              let jpeg = UIImage(cgImage: image).jpegData(compressionQuality: 0.76), jpeg.count <= 1_000_000 else {
            problem = "Choose a smaller photo that can be converted to JPEG."
            return
        }
        preview = Preview(data: jpeg, name: "Photo.jpg", photo: true, outgoing: true)
        problem = nil
    }

    private struct FilePreview: View {
        let item: Preview
        let seat: LabSeat
        let chat: Conversation
        @Environment(\.dismiss) private var dismiss
        @State private var exporting = false
        @State private var problem: String?

        var body: some View {
            NavigationStack {
                Form {
                    if item.photo, let image = UIImage(data: item.data) {
                        Image(uiImage: image)
                            .resizable()
                            .scaledToFit()
                            .frame(maxWidth: .infinity, maxHeight: item.outgoing ? 240 : 440)
                    }
                    Text(item.name)
                    Text(item.data.count.formatted(.byteCount(style: .file))).foregroundStyle(.secondary)
                    if item.outgoing {
                        let audience = LabSeat.allCases.filter { $0 != seat }.map(\.name).formatted()
                        Text("From \(seat.name) to \(audience)")
                        if FamilyLab.onPhone { Text("Practice only. This stays on this iPhone.").font(.footnote) }
                        Button("Share with family", systemImage: "lock.fill") {
                            Task {
                                do {
                                    let (note, sealed) = try FamilyMessage.attachment(
                                        from: seat, name: item.name, isPhoto: item.photo, bytes: item.data
                                    )
                                    try await chat.send(note, file: sealed)
                                    dismiss()
                                } catch { problem = error.localizedDescription }
                            }
                        }
                        .disabled(chat.busy)
                    } else {
                        Button("Save a copy to Files") { exporting = true }
                    }
                    if let problem { Text(problem) }
                }
                .navigationTitle(item.outgoing ? "Review sharing" : "Shared file")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() }.disabled(chat.busy) }
                }
                .fileExporter(isPresented: $exporting, document: SharedDocument(bytes: item.data),
                              contentType: .data, defaultFilename: (item.name as NSString).lastPathComponent) { result in
                    if case .failure = result { problem = "Couldn’t save a copy." }
                }
            }
            .interactiveDismissDisabled(chat.busy)
        }
    }
}
#endif

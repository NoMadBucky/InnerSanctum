#if DEBUG && targetEnvironment(simulator)
import SwiftUI
import UniformTypeIdentifiers

struct SharedDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.data] }
    let bytes: Data

    init(bytes: Data) { self.bytes = bytes }

    init(configuration: ReadConfiguration) throws {
        guard let bytes = configuration.file.regularFileContents else { throw CocoaError(.fileReadUnknown) }
        self.bytes = bytes
    }

    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: bytes)
    }

    static func read(_ url: URL, limit: Int) throws -> Data {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        guard let data = try file.read(upToCount: limit + 1), data.count <= limit else {
            throw FamilyLab.Failure(message: "The file is empty or too large.")
        }
        return data
    }
}

struct RecoveryScreen: View {
    let seat: LabSeat
    let chat: Conversation
    @Environment(\.dismiss) private var dismiss
    @State private var ceremony: ApprovalSession?
    @State private var witness: LabSeat?
    @State private var backup: HistoryBackup?
    @State private var exporting = false
    @State private var importing = false
    @State private var code = ""
    @State private var notice: String?

    var body: some View {
        NavigationStack {
            Form {
                if let notice { Text(notice) }
                Section {
                    if let ceremony {
                        Text("Replacement for \(seat.name)")
                        Text(ceremony.code).font(.largeTitle.monospacedDigit())
                        Text("Expires \(ceremony.expires, style: .relative)").foregroundStyle(.secondary)
                        if let witness {
                            Text("On \(witness.name)’s phone · \(ceremony.code)")
                            Button("Approve replacement", role: .destructive) {
                                do {
                                    try chat.simulateTap(ceremony, witnessedBy: witness)
                                    notice = "New phone approved. It receives new messages only."
                                } catch { notice = "Approval expired or invalid. Start again." }
                                cancel()
                            }
                        } else {
                            ForEach(LabSeat.allCases.filter { $0 != seat }) { other in
                                Button("Simulate tap with \(other.name)") { witness = other }
                            }
                        }
                        Button("Cancel replacement", role: .cancel) { cancel() }
                    } else {
                        Button("Replace \(seat.name)’s phone", systemImage: "iphone.gen3.radiowaves.left.and.right") {
                            notice = nil
                            backup = nil
                            code = ""
                            do { ceremony = try chat.requestReplacement(seat) }
                            catch { notice = "Couldn’t start approval. Refresh the family first." }
                        }
                    }
                } header: {
                    Text("Lost phone · Simulator")
                } footer: {
                    Text("Simulate two phones here. Approval replaces \(seat.name)’s chat keys and clears this seat’s history. The helper gets no history or backup code.")
                }
                if ceremony == nil {
                    Section {
                        Button("Create encrypted backup") {
                            notice = nil
                            do { backup = try chat.backup(seat) }
                            catch { notice = "Couldn’t make the backup." }
                        }
                        if let backup {
                            Text("Save this code separately from the file. You’ll need both to restore.")
                            Text(backup.code).font(.body.monospaced()).textSelection(.enabled).privacySensitive()
                            Button("Save backup to Files") { exporting = true }
                            Button("Hide code") { self.backup = nil }
                        }
                    } header: {
                        Text("Optional backup")
                    } footer: {
                        Text("Only this member’s text messages. Files, location and device credentials are excluded.")
                    }
                    Section("Restore my messages") {
                        SecureField("Recovery code", text: $code)
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                        Button("Choose encrypted backup") { importing = true }.disabled(code.isEmpty)
                    }
                }
            }
            .navigationTitle("Phone recovery")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .onDisappear { cancel() }
            .fileExporter(isPresented: $exporting, document: backup.map { SharedDocument(bytes: $0.encrypted) },
                          contentType: .data, defaultFilename: "FamilyNest.backup") { result in
                if case .failure = result { notice = "Backup was not saved." }
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.data]) { result in
                do {
                    let data = try SharedDocument.read(result.get(), limit: 16_000_000)
                    try chat.restore(data, code: code, as: seat)
                    code = ""
                    notice = "Restored your saved text messages."
                } catch { notice = "Check the recovery code, backup file and selected member." }
            }
        }
    }

    private func cancel() {
        chat.cancelReplacement()
        ceremony = nil
        witness = nil
    }
}
#endif

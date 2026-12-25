#if NEST_PREVIEW
import Foundation
import Observation

struct TripMessage: Codable, Equatable, Identifiable, Sendable {
    struct Reaction: Codable, Equatable, Sendable { let person, symbol: String }
    let id: Int
    let person, text: String
    let sent: TimeInterval
    var parent: Int?
    var originalAuthor, originalText, nonce: String?
    var reactions: [Reaction] = []
}

struct ChatPage: Codable, Equatable, Sendable {
    var messages: [TripMessage] = []
    var older = false
    var unread = 0
    var revision: String?
}

struct AlbumItem: Codable, Identifiable, Equatable, Sendable {
    let id, person, kind: String
    let seq: Int
    let sent: Double
    let thumbnail: Data
    let removable: Bool
}

struct AlbumPage: Codable, Equatable, Sendable {
    var items: [AlbumItem] = []
    var more = false
}

// Private coordinates live in the encrypted media index. The JPEG used
// for uploading is clean, so an ordinary share cannot disclose the tag.
struct PhotoLocation: Codable, Equatable, Sendable {
    let latitude, longitude: Double
    let altitude: Double?

    init?(latitude: Double, longitude: Double, altitude: Double? = nil) {
        guard (-90...90).contains(latitude), (-180...180).contains(longitude) else { return nil }
        self.latitude = latitude
        self.longitude = longitude
        self.altitude = altitude.flatMap { (-12_000...100_000).contains($0) ? $0 : nil }
    }
}

struct TripWork: Codable {
    struct Edit: Codable, Identifiable, Equatable {
        var id = UUID()
        let plan: SavedTrip.Plan
        let deleting: Bool
        var attempted = false
        var review = false
    }

    struct Send: Codable, Identifiable {
        var id = UUID()
        let text: String
        let parent: Int
        var review = false
    }

    // Keep only what the author typed and a reference to the original.
    // Quoted family messages belong to the expiring read cache.
    struct Draft: Codable, Equatable {
        var text = ""
        var parent = 0
    }

    struct Media: Codable, Identifiable {
        enum State: String, Codable { case saved, queued, paused, failed, shared, removed }
        var id = UUID()
        let video: Bool
        let created: Date
        var state: State
        var byteCount: Int?
        var rawByteCount: Int?
        var keepAfterSharing: Bool?
        var location: PhotoLocation?
        var includeLocation: Bool?
        var attempted: Bool?
        var finalAttempted = false
        var problem: String?
        var filename: String { "media-\(id.uuidString)" }
        var rawFilename: String { filename + "-raw" }
        var files: [String] {
            (byteCount == 0 ? [] : [filename]) + (rawByteCount == nil ? [] : [rawFilename])
        }
    }

    var edits: [Edit] = []
    var sends: [Send] = []
    var media: [Media] = []
    var draft: Draft?
    var queued: Int {
        edits.filter { !$0.review }.count + sends.filter { !$0.review }.count + media.filter { $0.state == .queued }.count
    }
    var attention: Int {
        edits.filter(\.review).count + sends.filter(\.review).count + media.filter { $0.state == .failed }.count
    }
    var empty: Bool { edits.isEmpty && sends.isEmpty && media.isEmpty && draft == nil }
}

/// One instance per authenticated phone session. The server snapshot, visible
/// edits and durable work are separate: a refresh can never erase a draft.
@MainActor @Observable
final class TripStore {
    let profile: FamilyIdentity.Profile
    private let identity: FamilyIdentity
    private let token: Data
    private let currentToken: () throws -> Data?
    private let cache: TripVault
    private let vaultForWork: (String) -> TripVault
    private var journal: TripVault?
    private var binding = Data()
    private var closed = false
    private(set) var rejected = false
    private(set) var trip: SavedTrip?
    private(set) var days: [SavedTrip.Day] = []
    private(set) var work = TripWork()
    private(set) var chat = ChatPage()
    private(set) var album = AlbumPage()
    private(set) var cached = false
    private(set) var offline = false
    private(set) var chatUnavailable = false
    private(set) var albumUnavailable = false
    private(set) var checked: Date?
    private(set) var syncing = false
    private(set) var uploading: UUID?
    private(set) var progress = 0.0
    private var workIssue: String?
    private var cacheIssue: String?
    private var chatIssue: String?
    private var albumIssue: String?
    var storageIssue: String? { workIssue ?? cacheIssue ?? chatIssue ?? albumIssue }
    var passesChanged = false
    private(set) var documentsPending = false
    var albumNotice = ""
    var chatVisible = false
    var albumVisible = false

    private(set) var active = false
    private(set) var reachable = false
    @ObservationIgnored private var syncTask: Task<Void, Never>?
    @ObservationIgnored private var chatTask: Task<Void, Never>?
    @ObservationIgnored private var needsChat = false
    @ObservationIgnored private var uploadTask: Task<Void, Never>?
    @ObservationIgnored private var albumTask: Task<Void, Never>?
    @ObservationIgnored private var albumRead = UUID()
    @ObservationIgnored private var chatRead = UUID()
    @ObservationIgnored private var needsSync = false
    @ObservationIgnored private var needsSnapshot = false
    @ObservationIgnored private var lastPlanRead = Date.distantPast
    @ObservationIgnored private var lastChatRead = Date.distantPast
    @ObservationIgnored private var lastAlbumRead = Date.distantPast
    @ObservationIgnored private var retryUploadAfter = Date.distantPast
    @ObservationIgnored private var seen = 0
    @ObservationIgnored private(set) var monitorID = UUID()

    init(identity: FamilyIdentity, profile: FamilyIdentity.Profile, token: Data, cache: TripVault,
         currentToken: @escaping () throws -> Data?, vaultForWork: @escaping (String) -> TripVault,
         saved: SavedTrip? = nil) {
        self.identity = identity
        self.profile = profile
        self.token = token
        self.cache = cache
        self.currentToken = currentToken
        self.vaultForWork = vaultForWork
        for file in (try? FileManager.default.contentsOfDirectory(at: cache.folder, includingPropertiesForKeys: nil)) ?? []
        where file.pathExtension == "staged" { try? FileManager.default.removeItem(at: file) }
        if let saved, saved.account == profile.account, saved.expires == profile.expires,
           saved.expires > Date.now.timeIntervalSince1970, saved.person == nil || saved.person == profile.person {
            trip = saved
            cached = true
            checked = Date(timeIntervalSince1970: saved.syncedAt)
            attach()
            rebuild()
        }
    }

    var writable: Bool { !closed && !rejected && journal != nil && trip?.tripID != nil }
    var admin: Bool { trip?.role == "admin" }
    func matches(_ data: Data) -> Bool { token == data && !closed && !rejected }
    func disconnected() { offline = true }
    private var login: String { String(decoding: token, as: UTF8.self) }
    private var cacheBinding: Data { token + binding }

    private func check() throws {
        try Task.checkCancellation()
        guard !closed, !rejected, try currentToken() == token else { throw CancellationError() }
        guard profile.expires > Date.now.timeIntervalSince1970 else { throw FamilyIdentity.Failure.expired }
    }

    private func attach() {
        guard let tripID = trip?.tripID else { return }
        let scope = "\(profile.account.uuidString)/\(tripID)"
        binding = Data(scope.utf8)
        let vault = vaultForWork(scope)
        do {
            if let data = try vault.read(name: "work", binding: binding) {
                work = try JSONDecoder().decode(TripWork.self, from: data)
            }
            journal = vault
            workIssue = nil
            // A crash can leave a file between committing the media and
            // committing its index, or after recording an acknowledgement.
            let keep = Set(work.media.flatMap(\.files).map { $0 + ".sealed" })
            for url in (try? FileManager.default.contentsOfDirectory(at: vault.folder, includingPropertiesForKeys: nil)) ?? []
            where url.pathExtension == "staged" || (url.lastPathComponent.hasPrefix("media-") &&
                url.pathExtension == "sealed" && !keep.contains(url.lastPathComponent)) {
                try? FileManager.default.removeItem(at: url)
            }
        } catch {
            // Never initialize a blank outbox over an unreadable one.
            workIssue = "Couldn’t open saved changes. Unlock this device and try again."
        }
        if let data = try? cache.read(name: "chat", binding: cacheBinding),
           let page = try? JSONDecoder().decode(ChatPage.self, from: data) { chat = page }
        if let data = try? cache.read(name: "album", binding: cacheBinding),
           let page = try? JSONDecoder().decode(AlbumPage.self, from: data) { album = page }
        documentsPending = (try? cache.read(name: "travel-update", binding: cacheBinding)) != nil
    }

    // A small refresh can report a new schedule or pass book just before
    // the connection drops. Keep the last usable PDF and mark it separately,
    // including on a cold offline launch. Never rewrite it just to flag it.
    private func markDocumentsPending(_ pending: Bool) {
        guard pending != documentsPending else { return }
        documentsPending = pending
        if pending {
            try? cache.write(Data([1]), name: "travel-update", binding: cacheBinding)
        } else {
            try? cache.remove("travel-update")
        }
    }

    private func rebuild() {
        guard var display = trip else { days = []; return }
        for (index, edit) in work.edits.enumerated() where !edit.review {
            if edit.plan.id != 0 { display.plans.removeAll { $0.id == edit.plan.id } }
            var local = edit.plan
            if local.id == 0 { local.id = -index - 1 }
            display.plans.append(local)
        }
        days = display.days
    }

    func pending(for plan: SavedTrip.Plan) -> TripWork.Edit? {
        if plan.id < 0 {
            let index = -plan.id - 1
            return work.edits.indices.contains(index) ? work.edits[index] : nil
        }
        return work.edits.first { $0.plan.id == plan.id }
    }

    private func commit(_ change: (inout TripWork) -> Void) throws {
        try check()
        guard let journal else { throw SavedTrip.Failure.invalid }
        var next = work
        change(&next)
        do {
            try journal.write(JSONEncoder().encode(next), name: "work", binding: binding)
        } catch {
            workIssue = "Couldn’t save changes on this device. Check available storage and try again."
            throw error
        }
        let edited = next.edits != work.edits
        work = next
        workIssue = nil
        if edited { rebuild() }
    }

    /// Only unattempted or definitively rejected edits can be replaced.
    /// An ambiguous reply must retry the original payload and nonce first.
    func save(_ plan: SavedTrip.Plan, deleting: Bool = false, replacing: UUID? = nil) throws {
        guard let trip, plan.valid(in: trip), let version = plan.version,
              plan.id == 0 ? version == 0 : plan.id > 0 && version > 0,
              !deleting || (admin && plan.id > 0) else { throw FamilyIdentity.Failure.invalid }
        if let replacing {
            guard let prior = work.edits.first(where: { $0.id == replacing }),
                  !prior.attempted || prior.review else { throw FamilyIdentity.Failure.conflict }
        }
        guard plan.id == 0 || !work.edits.contains(where: { $0.plan.id == plan.id && $0.id != replacing })
        else { throw FamilyIdentity.Failure.conflict }
        try commit { work in
            work.edits.removeAll { $0.id == replacing }
            work.edits.append(.init(plan: plan, deleting: deleting))
        }
        requestSync()
    }

    func discard(_ edit: TripWork.Edit) throws {
        guard let saved = work.edits.first(where: { $0.id == edit.id }), !saved.attempted || saved.review
        else { throw FamilyIdentity.Failure.conflict }
        try commit { $0.edits.removeAll { $0.id == edit.id } }
    }

    func saveDraft(_ value: TripWork.Draft) throws {
        let next = value.text.isEmpty ? nil : value
        guard next != work.draft else { return }
        guard value.parent >= 0, value.text.utf16.count <= 8_000 else { throw FamilyIdentity.Failure.invalid }
        try commit { $0.draft = next }
    }

    func send(_ text: String, parent: Int = 0) throws {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard parent >= 0, !trimmed.isEmpty, trimmed.utf16.count <= 2000 else { throw FamilyIdentity.Failure.invalid }
        // Save the send and clear the draft in one write, even offline.
        try commit {
            $0.sends.append(.init(text: trimmed, parent: parent))
            $0.draft = nil
        }
        requestSync()
    }

    func reopen(_ message: TripWork.Send) throws {
        guard work.draft == nil, let index = work.sends.firstIndex(where: { $0.id == message.id && $0.review })
        else { throw FamilyIdentity.Failure.conflict }
        try commit {
            $0.draft = .init(text: $0.sends.remove(at: index).text)
        }
    }

    func close(discardWork: Bool) throws {
        guard !closed else { return }
        let currentWork = trip?.tripID.map { vaultForWork("\(profile.account.uuidString)/\($0)") }
        closed = true
        pause()
        trip = nil
        days = []
        chat = ChatPage()
        album = AlbumPage()
        work = TripWork()
        journal = nil
        if discardWork {
            do { try currentWork?.clear() }
            catch { try? cache.clear(); throw error }
        }
        try cache.clear()
    }

    private func failed(_ error: Error) {
        guard !closed, !Task.isCancelled, !(error is CancellationError) else { return }
        switch error {
        case FamilyIdentity.Failure.expired, FamilyIdentity.Failure.denied, SavedTrip.Failure.expired:
            rejected = true
            pause()
        default:
            if cacheIssue == nil && workIssue == nil { offline = true }
            lastPlanRead = .distantPast
        }
    }

    private func install(_ value: SavedTrip) async throws {
        try check()
        if let old = trip?.tripID, old != value.tripID { throw FamilyIdentity.Failure.denied }
        let changed = trip?.tripID != value.tripID || trip == nil
        // An acknowledgement is durable only once its replacement state is
        // on disk. Keep the original work for an idempotent retry on failure.
        do {
            let file = try cache.writer("trip", binding: token)
            let staged = try await file.stage(value)
            defer { try? FileManager.default.removeItem(at: staged) }
            try check()
            try file.install(staged)
            cached = true
            cacheIssue = nil
        } catch {
            try check()
            cached = false
            cacheIssue = "This update couldn’t be saved offline. Check available storage, then refresh."
            if trip == nil { trip = value; rebuild() }
            throw error
        }
        if value.changesPasses(from: trip) { passesChanged = true }
        trip = value
        if changed || journal == nil { attach() }
        markDocumentsPending(false)
        checked = Date(timeIntervalSince1970: value.syncedAt)
        lastPlanRead = .now
        rebuild()
    }

    private func payload(_ values: [String: Any]) throws -> Data {
        try check()
        guard let id = trip?.tripID else { throw FamilyIdentity.Failure.unavailable }
        var input = values
        input["tripID"] = id
        return try JSONSerialization.data(withJSONObject: input, options: .withoutEscapingSlashes)
    }

    private func plans(_ edit: TripWork.Edit? = nil) async throws {
        struct Update: Decodable {
            let tripID: String
            let documentRevision: String?
            let nonce: String?
            let plans: [SavedTrip.Plan]
            let syncedAt: TimeInterval
            let passPlanId: Int?
        }
        var fields = [String: Any]()
        if let edit {
            fields["nonce"] = edit.id.uuidString
            if edit.deleting {
                fields["delete"] = ["id": edit.plan.id, "version": edit.plan.version ?? 0]
            } else {
                fields["plan"] = try JSONSerialization.jsonObject(with: JSONEncoder().encode(edit.plan))
            }
        }
        let data: Data
        do { data = try await identity.plans(login, payload: payload(fields)) }
        catch FamilyIdentity.Failure.conflict where edit == nil {
            // A read has no competing version. The server is now serving a
            // different trip. Lock this trip's work until it is verified again.
            throw FamilyIdentity.Failure.expired
        }
        try check()
        let update = try JSONDecoder().decode(Update.self, from: data)
        guard var copy = trip else { throw SavedTrip.Failure.invalid }
        guard update.tripID == copy.tripID, update.nonce == edit?.id.uuidString,
              update.syncedAt >= copy.syncedAt, update.syncedAt < profile.expires,
              update.syncedAt <= Date.now.timeIntervalSince1970 + 300 else { throw SavedTrip.Failure.invalid }
        if update.documentRevision != copy.documentRevision ||
            (update.passPlanId != nil && update.passPlanId != copy.passes?.id) {
            // A revised flight can change the valid date range. Validate
            // the entire fresh snapshot before replacing any saved details.
            markDocumentsPending(true)
            offline = false
            try await snapshot(since: update.syncedAt)
        } else {
            let dates = copy.dates
            guard update.plans.allSatisfy({ $0.id > 0 && ($0.version ?? 0) > 0 && $0.valid(on: dates) }),
                  update.passPlanId == nil || update.plans.contains(where: { $0.id == update.passPlanId && $0.kind == "Reservation" }),
                  Set(update.plans.map(\.id)).count == update.plans.count else { throw SavedTrip.Failure.invalid }
            if copy.plans != update.plans || update.passPlanId != copy.passes?.id {
                copy.plans = update.plans
                if update.passPlanId == nil { copy.passes = nil }
                copy.syncedAt = update.syncedAt
                try await install(copy)
            }
            // The server can also revert to the saved version.
            markDocumentsPending(false)
            checked = Date(timeIntervalSince1970: update.syncedAt)
        }
        lastPlanRead = .now
        if let edit { try commit { $0.edits.removeAll { $0.id == edit.id } } }
        offline = false
    }

    private func snapshot(since: TimeInterval = 0) async throws {
        try check()
        let fresh = try await identity.trip(login, for: profile)
        guard fresh.syncedAt >= max(since, trip?.syncedAt ?? 0) else { throw SavedTrip.Failure.invalid }
        try await install(fresh)
    }

    // Calendar dates are calculated for the zone sent in the request. Keep
    // that clock with a saved page so all-day events survive a flight.
    struct CalendarCopy: Codable {
        let agenda: CalendarFeed.Agenda
        let updated: Date
        let zone: TimeZone
    }

    func savedCalendar() -> CalendarCopy? {
        guard (try? check()) != nil, let bytes = try? cache.read(name: "calendar", binding: token) else { return nil }
        return try? JSONDecoder().decode(CalendarCopy.self, from: bytes)
    }

    func calendar() async throws -> CalendarCopy {
        do {
            try check()
            let zone = TimeZone.current
            let agenda = try await identity.calendar(login, zone: zone)
            try check()
            let page = CalendarCopy(agenda: agenda, updated: .now, zone: zone)
            try cache.write(JSONEncoder().encode(page), name: "calendar", binding: token)
            return page
        } catch FamilyIdentity.Failure.expired {
            failed(FamilyIdentity.Failure.expired)
            throw FamilyIdentity.Failure.expired
        }
    }

    private func flushPlans() async throws {
        for edit in work.edits {
            if edit.review {
                // A second admin session can finish a deletion while this
                // phone is already showing a conflict for that same item.
                if edit.deleting, trip?.plans.contains(where: { $0.id == edit.plan.id }) == false {
                    try discard(edit)
                }
                continue
            }
            guard let index = work.edits.firstIndex(where: { $0.id == edit.id }) else { continue }
            if !edit.attempted { try commit { $0.edits[index].attempted = true } }
            do { try await plans(edit) }
            catch FamilyIdentity.Failure.conflict, FamilyIdentity.Failure.invalid {
                // Read the competing version before enabling a deliberate rebase.
                try await plans()
                if let current = work.edits.firstIndex(where: { $0.id == edit.id }) {
                    if edit.deleting, trip?.plans.contains(where: { $0.id == edit.plan.id }) == false {
                        // Another administrator device already deleted it.
                        try commit { $0.edits.remove(at: current) }
                    } else {
                        try commit { $0.edits[current].review = true }
                    }
                }
            }
        }
    }

    private func chatRequest(_ input: [String: Any]) async throws -> Data {
        do {
            let data = try await identity.chat(login, payload: payload(input))
            try check()
            return data
        } catch FamilyIdentity.Failure.expired {
            failed(FamilyIdentity.Failure.expired)
            throw FamilyIdentity.Failure.expired
        }
    }

    private func setChat(_ value: ChatPage) throws {
        guard value != chat || chatIssue != nil else { return }
        do {
            try cache.write(JSONEncoder().encode(value), name: "chat", binding: cacheBinding)
            chatIssue = nil
        } catch {
            chatIssue = "Couldn’t save chat on this device. Check storage and retry."
            throw error
        }
        chat = value
    }

    func messages(before: Int) async throws -> ChatPage {
        let data = try await chatRequest(["before": before])
        return try JSONDecoder().decode(ChatPage.self, from: data)
    }

    private func recentMessages() async throws -> ChatPage {
        guard let revision = chat.revision else { return try await messages(before: 0) }
        struct Update: Decodable { let unchanged: Bool?; let unread: Int }
        let data = try await chatRequest(["before": 0, "known": revision])
        let update = try JSONDecoder().decode(Update.self, from: data)
        guard update.unchanged == true else { return try JSONDecoder().decode(ChatPage.self, from: data) }
        var page = chat
        page.unread = update.unread
        return page
    }

    func openChat() {
        chatVisible = true
        lastChatRead = .distantPast
        requestSync()
    }

    func changeMessage(_ message: TripMessage, reaction: String? = nil) async throws {
        if let reaction {
            let active = message.reactions.contains { $0.person == profile.person && $0.symbol == reaction }
            _ = try await chatRequest(["id": message.id, "reaction": reaction, "active": !active])
        } else {
            guard message.person == profile.person else { throw FamilyIdentity.Failure.denied }
            _ = try await chatRequest(["remove": message.id])
        }
        chatRead = UUID()
        lastChatRead = .distantPast
        requestSync()
    }

    private func syncChat() async throws {
        struct Receipt: Decodable { let id: Int }
        for message in work.sends where !message.review {
            do {
                let data = try await chatRequest(["nonce": message.id.uuidString, "parent": message.parent, "text": message.text])
                let receipt = try JSONDecoder().decode(Receipt.self, from: data)
                guard receipt.id > 0 else { throw SavedTrip.Failure.invalid }
                var copy = chat
                if !copy.messages.contains(where: { $0.id == receipt.id }) {
                    copy.messages.append(TripMessage(id: receipt.id, person: profile.person, text: message.text,
                                                     sent: Date.now.timeIntervalSince1970, nonce: message.id.uuidString))
                    copy.messages = Array(copy.messages.sorted { $0.id < $1.id }.suffix(40))
                    copy.revision = nil
                    try setChat(copy)
                }
                try commit { $0.sends.removeAll { $0.id == message.id } }
                lastChatRead = .distantPast
            } catch FamilyIdentity.Failure.conflict, FamilyIdentity.Failure.invalid {
                if let index = work.sends.firstIndex(where: { $0.id == message.id }) {
                    try commit { $0.sends[index].review = true }
                }
            }
        }
        if lastChatRead.timeIntervalSinceNow < -(chatVisible ? 5 : 25) {
            let read = chatRead
            let page = try await recentMessages()
            // A mutation or read receipt can finish while this poll is out.
            // Never bring back a removed message or an old unread count.
            guard read == chatRead else { return }
            try setChat(page)
            lastChatRead = .now
        }
        chatUnavailable = false
    }

    // Serialize message sends separately. A replacement PDF may still be
    // downloading when someone opens Chat or sends a new message.
    @discardableResult private func requestChat() -> Task<Void, Never>? {
        guard writable, !Task.isCancelled else { return nil }
        needsChat = true
        if let chatTask { return chatTask }
        let task = Task {
            defer {
                chatTask = nil
                if needsChat && active && reachable && writable {
                    Task { if needsChat && active && reachable { requestChat() } }
                }
            }
            while needsChat && writable && !Task.isCancelled {
                needsChat = false
                do { try await syncChat() }
                catch {
                    if case FamilyIdentity.Failure.expired = error { failed(error) }
                    if !Task.isCancelled { chatUnavailable = true }
                }
            }
        }
        chatTask = task
        return task
    }

    func markSeen(_ id: Int) async {
        guard active, chatVisible, chat.unread > 0, chat.messages.last?.id == id, id > seen else { return }
        seen = id
        do {
            struct Receipt: Decodable { let unread: Int }
            let data = try await chatRequest(["seen": id])
            if chat.messages.last?.id == id {
                var copy = chat
                copy.unread = try JSONDecoder().decode(Receipt.self, from: data).unread
                chatRead = UUID()
                try setChat(copy)
            }
        } catch {
            if seen == id { seen = 0 }
            if case FamilyIdentity.Failure.expired = error { failed(error) }
        }
    }

    // Foreground work is independent of the selected tab. A change of path,
    // a manual refresh or a new edit wakes each independent queue.
    @discardableResult func resume() -> UUID? {
        guard !closed, !rejected else { return nil }
        monitorID = UUID()
        active = true
        // Wait for the first network path before attempting writes. An
        // offline launch must leave unattempted plans editable.
        reachable = false
        return monitorID
    }

    func pause() {
        monitorID = UUID()
        active = false
        reachable = false
        cancelTransfers()
    }

    private func cancelTransfers() {
        needsChat = false
        chatTask?.cancel()
        syncTask?.cancel()
        uploadTask?.cancel()
        albumTask?.cancel()
    }

    func connection(_ available: Bool) {
        guard active else { return }
        reachable = available
        if available {
            retry()
        } else {
            offline = true
            cancelTransfers()
        }
    }

    func retry() {
        lastPlanRead = .distantPast
        lastChatRead = .distantPast
        lastAlbumRead = .distantPast
        retryUploadAfter = .distantPast
        requestSync()
    }

    func requestSync(full: Bool = false) {
        guard active, reachable, !closed, !rejected else { return }
        if full { lastAlbumRead = .distantPast }
        needsSnapshot = needsSnapshot || full
        needsSync = true
        if syncing { requestChat() }
        if syncTask == nil {
            syncTask = Task {
                defer {
                    syncTask = nil
                    if needsSync { requestSync() }
                }
                while needsSync && active && reachable && !Task.isCancelled {
                    needsSync = false
                    let snapshot = needsSnapshot
                    needsSnapshot = false
                    await synchronize(full: snapshot)
                }
            }
        }
        startTransfers()
    }

    func refresh() async {
        requestSync(full: true)
        await syncTask?.value
    }

    func synchronize(full: Bool = false) async {
        guard !syncing, !closed, !rejected else { return }
        syncing = true
        defer { syncing = false }
        if full { lastChatRead = .distantPast }
        if journal == nil, trip?.tripID != nil { attach(); rebuild() }
        let chat = requestChat()
        await synchronizeTrip(full: full)
        // First sign-in needs an authenticated snapshot before any chat
        // request can be bound to the correct account and trip.
        await (chat ?? requestChat())?.value
    }

    private func synchronizeTrip(full: Bool) async {
        if trip == nil || full || !cached || (trip?.tripID == nil && lastPlanRead.timeIntervalSinceNow < -300) {
            do { try await snapshot(); offline = false }
            catch FamilyIdentity.Failure.unavailable where documentsPending { return }
            catch { failed(error); return }
        }
        guard trip?.tripID != nil else { return }
        if journal == nil { attach(); rebuild() }
        startTransfers()
        do {
            if lastPlanRead.timeIntervalSinceNow < -45 { try await plans() }
            guard !documentsPending else { return }
            try await flushPlans()
        } catch FamilyIdentity.Failure.unavailable where documentsPending {
            // The service answered but couldn't verify the new pass book.
            // Keep the old copy and warning, and allow chat to stay online.
            lastPlanRead = .now
        } catch { failed(error) }
    }
}

// Media files are sealed individually. The outbox only holds small records;
// sending a message never requires decoding a movie or rewriting the album.
extension TripStore {
    nonisolated static let mediaLimit = 32 * 1024 * 1024
    private static let chunk = 512 * 1024

    @discardableResult
    func keep(_ bytes: Data, video: Bool, share: Bool, keepAfterSharing: Bool = false,
              location: PhotoLocation? = nil, includeLocation: Bool = false, raw: Data? = nil) async throws -> UUID {
        try check()
        guard let journal, !bytes.isEmpty || (!share && raw != nil), bytes.count <= Self.mediaLimit,
              raw?.isEmpty != true, !video || (location == nil && raw == nil),
              !includeLocation || (share && location != nil) else { throw FamilyIdentity.Failure.invalid }
        let item = TripWork.Media(video: video, created: .now, state: share ? .queued : .saved,
                                  byteCount: bytes.count, rawByteCount: raw?.count,
                                  keepAfterSharing: !share || keepAfterSharing || location != nil || raw != nil,
                                  location: location, includeLocation: includeLocation)
        // The DNG has its own protected file and never enters the transfer
        // path. Publish a single journal entry only after both files land.
        var pending: [(TripVault.ProtectedFile, URL)] = []
        defer { for (_, path) in pending { try? FileManager.default.removeItem(at: path) } }
        for name in item.files {
            try check()
            let file = try journal.writer(name, binding: binding)
            let data = name == item.rawFilename ? raw : bytes
            guard let data else { throw SavedTrip.Failure.invalid }
            pending.append((file, try await file.stage(data)))
        }
        try check()
        do {
            for (file, path) in pending { try file.install(path) }
            try commit { $0.media.append(item) }
        } catch {
            for name in item.files { try? journal.remove(name) }
            throw error
        }
        albumNotice = share ? "Saved here. Waiting to share." : "Saved privately on this device."
        if share { startTransfers() }
        return item.id
    }

    func localMedia(_ id: UUID) async throws -> Data {
        try check()
        guard let journal, let item = work.media.first(where: { $0.id == id }) else { throw SavedTrip.Failure.invalid }
        guard let file = try journal.reader(item.filename, binding: binding) else { throw CocoaError(.fileReadNoSuchFile) }
        let data = try await file.readMedia()
        try check()
        guard work.media.contains(where: { $0.id == id }), !data.isEmpty, data.count <= Self.mediaLimit
        else { throw SavedTrip.Failure.invalid }
        return data
    }

    // Decrypt a RAW original only for a user-requested export. Thumbnails,
    // gallery navigation and upload retries only need the processed photo.
    func rawPhoto(_ id: UUID) async throws -> Data {
        try check()
        guard let journal, let item = work.media.first(where: { $0.id == id }),
              let count = item.rawByteCount, count > 0, !item.video else { throw SavedTrip.Failure.invalid }
        guard let file = try journal.reader(item.rawFilename, binding: binding) else { throw CocoaError(.fileReadNoSuchFile) }
        let bytes = try await file.readMedia()
        try check()
        guard work.media.contains(where: { $0.id == id }) else { throw CancellationError() }
        guard bytes.count == count else { throw CocoaError(.fileReadCorruptFile) }
        return bytes
    }

    func share(_ id: UUID, includeLocation: Bool = false) throws {
        guard let index = work.media.firstIndex(where: { $0.id == id }), uploading != id else { return }
        let item = work.media[index]
        guard [.saved, .paused, .failed].contains(item.state), item.byteCount != 0,
              !includeLocation || (item.state == .saved && item.location != nil) else { throw FamilyIdentity.Failure.conflict }
        try commit {
            // Pause, retry and reauthentication must all honor the decision
            // made when this exact upload was queued, even after a lost reply.
            if item.state == .saved { $0.media[index].includeLocation = includeLocation }
            $0.media[index].state = .queued
            $0.media[index].problem = nil
        }
        retryUploadAfter = .distantPast
        albumNotice = "Waiting to share."
        startTransfers()
    }

    func pauseShare(_ id: UUID) throws {
        guard let index = work.media.firstIndex(where: { $0.id == id }),
              work.media[index].state == .queued else { return }
        try commit { $0.media[index].state = .paused }
        if uploading == id { uploadTask?.cancel() }
        albumNotice = work.media[index].finalAttempted
            ? "Retries paused. The family may already have this copy." : "Sharing paused on this device."
    }

    func removeLocal(_ id: UUID) throws {
        guard let item = work.media.first(where: { $0.id == id }), uploading != id, item.state != .queued
        else { throw FamilyIdentity.Failure.conflict }
        try commit { $0.media.removeAll { $0.id == id } }
        for name in item.files { try journal?.remove(name) }
        albumNotice = "Local copy removed."
    }

    private func albumRequest(_ fields: [String: Any]) async throws -> Data {
        var input = fields
        input["as"] = profile.person
        do {
            let data = try await identity.album(login, payload: payload(input))
            try check()
            return data
        } catch FamilyIdentity.Failure.expired {
            failed(FamilyIdentity.Failure.expired)
            throw FamilyIdentity.Failure.expired
        }
    }

    func albumPage(before: Int) async throws -> AlbumPage {
        let data = try await albumRequest(["action": "list", "before": before])
        return try JSONDecoder().decode(AlbumPage.self, from: data)
    }

    func refreshAlbum() async {
        guard trip?.tripID != nil else { return }
        let read = UUID()
        albumRead = read
        do {
            struct Update: Decodable {
                let items: [AlbumItem]?
                let unchanged: Bool?
                let more: Bool
            }
            let data = try await albumRequest(["action": "list", "before": 0, "known": album.items.map(\.id)])
            guard read == albumRead else { return }
            let update = try JSONDecoder().decode(Update.self, from: data)
            guard update.unchanged == true || update.items != nil else { throw SavedTrip.Failure.invalid }
            let page = AlbumPage(items: update.items ?? album.items, more: update.more)
            if page != album || albumIssue != nil {
                do {
                    let file = try cache.writer("album", binding: cacheBinding)
                    let staged = try await file.stage(page)
                    defer { try? FileManager.default.removeItem(at: staged) }
                    try check()
                    guard read == albumRead else { return }
                    try file.install(staged)
                    albumIssue = nil
                } catch {
                    guard read == albumRead, !Task.isCancelled, !closed else { return }
                    albumIssue = "Couldn’t save album previews. Check available storage and retry."
                    throw error
                }
                album = page
            }
            // A missing entry on a full first page might just be older.
            // Only mark private copies removed if the whole album fits.
            if !page.more {
                let shared = Set(page.items.map(\.id))
                let removed = work.media.indices.filter {
                    work.media[$0].state == .shared && !shared.contains(work.media[$0].id.uuidString.lowercased())
                }
                if !removed.isEmpty {
                    try commit { next in
                        for index in removed { next.media[index].state = .removed }
                    }
                }
            }
            albumUnavailable = false
            lastAlbumRead = .now
        } catch {
            if read == albumRead && !Task.isCancelled { albumUnavailable = true }
        }
    }

    func download(_ item: AlbumItem) async throws -> Data {
        try await albumRequest(["action": "get", "id": item.id])
    }

    func removeShared(_ item: AlbumItem) async throws {
        guard item.removable else { throw FamilyIdentity.Failure.denied }
        do { _ = try await albumRequest(["action": "remove", "id": item.id]) }
        catch FamilyIdentity.AlbumFailure.removed { /* Lost acknowledgement or already removed. */ }
        try check()
        albumTask?.cancel()
        albumRead = UUID()
        album.items.removeAll { $0.id == item.id }
        do { try cache.write(JSONEncoder().encode(album), name: "album", binding: cacheBinding) }
        catch { try cache.remove("album") }
        if let index = work.media.firstIndex(where: { $0.state == .shared && $0.id.uuidString.lowercased() == item.id }) {
            try commit { $0.media[index].state = .removed }
        }
        albumNotice = "Removed from the family album."
        await refreshAlbum()
    }

    private func startTransfers() {
        guard active, reachable, writable else { return }
        if uploadTask == nil, retryUploadAfter <= .now, work.media.contains(where: { $0.state == .queued }) {
            uploadTask = Task {
                defer {
                    uploadTask = nil
                    if Task.isCancelled { startTransfers() }
                }
                await uploadQueued()
            }
        }
        if albumTask == nil, lastAlbumRead.timeIntervalSinceNow < -(albumVisible ? 30 : 300) {
            albumTask = Task {
                defer { albumTask = nil }
                await refreshAlbum()
            }
        }
    }

    private func upload(_ item: TripWork.Media) async throws {
        struct Receipt: Decodable { let next: Int }
        let key = item.id.uuidString.lowercased()
        let kind = item.video ? "video" : "photo"
        // Ask about an interrupted upload before decrypting a whole movie.
        // The acknowledgement may have been the only packet that got lost.
        var bytes = Data()
        if item.byteCount == nil { bytes = try await localMedia(item.id) }
        let size = item.byteCount ?? bytes.count
        guard (1...Self.mediaLimit).contains(size) else { throw SavedTrip.Failure.invalid }
        var offset = 0
        if item.attempted == true || item.finalAttempted {
            let status = try await albumRequest(["action": "resume", "id": key, "kind": kind, "size": size])
            offset = try JSONDecoder().decode(Receipt.self, from: status).next
            guard offset == size || (offset >= 0 && offset < size && offset % Self.chunk == 0)
            else { throw FamilyIdentity.Failure.unavailable }
            progress = Double(offset) / Double(size)
        }
        if offset < size {
            if bytes.isEmpty { bytes = try await localMedia(item.id) }
            guard bytes.count == size else { throw SavedTrip.Failure.invalid }
        }
        while offset < size {
            try check()
            guard let index = work.media.firstIndex(where: { $0.id == item.id && $0.state == .queued })
            else { throw CancellationError() }
            let end = min(offset + Self.chunk, bytes.count)
            if work.media[index].attempted != true || (end == bytes.count && !work.media[index].finalAttempted) {
                try commit {
                    $0.media[index].attempted = true
                    if end == bytes.count { $0.media[index].finalAttempted = true }
                }
            }
            var part: [String: Any] = [
                "action": "part", "kind": kind, "id": key,
                "size": bytes.count, "offset": offset, "data": bytes[offset..<end].base64EncodedString(),
            ]
            if end == bytes.count, item.includeLocation == true {
                guard !item.video, let location = item.location else { throw SavedTrip.Failure.invalid }
                part["cameraGPS"] = try JSONSerialization.jsonObject(with: JSONEncoder().encode(location))
            }
            let data = try await albumRequest(part)
            let next = try JSONDecoder().decode(Receipt.self, from: data).next
            guard next == end || next == bytes.count else { throw FamilyIdentity.Failure.unavailable }
            offset = next
            progress = Double(offset) / Double(bytes.count)
        }
        if item.keepAfterSharing == true, let index = work.media.firstIndex(where: { $0.id == item.id }) {
            try commit { $0.media[index].state = .shared }
        } else {
            try commit { $0.media.removeAll { $0.id == item.id } }
            try? journal?.remove(item.filename)
        }
        albumNotice = "Shared with family."
        lastAlbumRead = .distantPast
        albumTask?.cancel()
        await refreshAlbum()
    }

    func uploadQueued() async {
        guard uploading == nil, writable else { return }
        defer { uploading = nil; progress = 0 }
        while let item = work.media.first(where: { $0.state == .queued }) {
            uploading = item.id
            progress = 0
            do { try await upload(item) }
            catch {
                guard !closed, !rejected, !Task.isCancelled, !(error is CancellationError),
                      let index = work.media.firstIndex(where: { $0.id == item.id }) else { return }
                let message: String
                var state = TripWork.Media.State.failed
                switch error {
                case FamilyIdentity.Failure.expired: failed(error); return
                case FamilyIdentity.AlbumFailure.removed:
                    state = .removed
                    message = "Removed from the family album. The local copy is still here."
                case FamilyIdentity.AlbumFailure.format, FamilyIdentity.Failure.invalid:
                    message = "Couldn’t share this format. Try another photo or video."
                case FamilyIdentity.AlbumFailure.tooLarge: message = "Choose a smaller file, up to 32 MB."
                case FamilyIdentity.AlbumFailure.full: message = "The family album is full. Free space and retry."
                case SavedTrip.Failure.invalid, CocoaError.fileReadCorruptFile:
                    message = "Couldn’t read this local copy. Choose the original again."
                case CocoaError.fileReadNoSuchFile: message = "This local file is missing. Choose the original again."
                default:
                    // A text send also wakes sync. Avoid hammering a slow
                    // network on every message; explicit retry skips the delay.
                    retryUploadAfter = Date.now.addingTimeInterval(15)
                    albumNotice = work.media[index].finalAttempted
                        ? "Delivery unconfirmed. We’ll retry the same item." : "Waiting for a connection. Your copy is saved."
                    return
                }
                do {
                    try commit {
                        $0.media[index].state = state
                        $0.media[index].problem = message
                    }
                } catch { return }
            }
        }
    }
}
#endif

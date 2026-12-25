#if NEST_PREVIEW
import SwiftUI

struct TripChat: View {
    let store: TripStore
    @State private var draft = TripWork.Draft()
    @State private var restored = false
    @State private var draftProblem = false
    @State private var reference: TripMessage?
    @State private var removing: TripMessage?
    @State private var problem = ""
    @State private var about = false
    @State private var older: ChatPage?
    @State private var cursors: [Int] = []
    @State private var history: Task<Void, Never>?
    @State private var atBottom = true
    @FocusState private var composing: Bool
    @Environment(\.scenePhase) private var phase

    private var page: ChatPage { older ?? store.chat }
    private var bodyText: String { draft.text.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var latest: Int? { store.chat.messages.last?.id }
    private var replyLabel: String {
        let row = store.chat.messages.first(where: { $0.id == draft.parent }) ?? reference
        guard let row, row.id == draft.parent else { return "Reply to an earlier message" }
        return row.text.isEmpty ? "Original message removed" : "Reply to \(row.person.capitalized): \(row.text)"
    }

    var body: some View {
        VStack(spacing: 0) {
            if store.offline || store.chatUnavailable || !store.writable || !store.work.sends.isEmpty || store.storageIssue != nil {
                VStack(alignment: .leading, spacing: 4) {
                    SyncStatus(store: store)
                    if store.chatUnavailable && !store.offline {
                        HStack {
                            Text("Chat couldn’t refresh. Messages you send will wait here.").font(.footnote)
                            if store.work.queued == 0 && store.storageIssue == nil {
                                Button("Retry") { store.retry() }.disabled(store.syncing)
                            }
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal).padding(.bottom, 8)
            }
            conversation
            if !problem.isEmpty {
                Text(problem).foregroundStyle(.red).font(.footnote).padding(.horizontal)
            }
            composer
        }
        .navigationTitle("Trip chat")
        .navigationBarTitleDisplayMode(.inline)
        .frame(maxWidth: 820).frame(maxWidth: .infinity)
        .background(Color.tripPaper)
        .privacySensitive()
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                if composing {
                    // A software keyboard covers the tabs on phones and
                    // compact iPad windows, even with no messages to scroll.
                    Button("Hide keyboard", systemImage: "keyboard.chevron.compact.down") {
                        composing = false
                    }
                    .accessibilityIdentifier("hide-chat-keyboard")
                    .keyboardShortcut(".", modifiers: .command)
                } else {
                    Button("About trip chat", systemImage: "info.circle") { about = true }
                }
            }
        }
        .alert("Trip chat", isPresented: $about) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Your draft stays on this device until you tap Send. Everyone on this trip can read sent messages in the app or web planner. The family server stores them. Touch and hold a message to reply. Reopen the app to sync after reconnecting.")
        }
        .onAppear { store.openChat() }
        .onChange(of: store.writable, initial: true) {
            guard store.writable, !restored else { return }
            if let saved = store.work.draft { draft = saved }
            restored = true
        }
        .task(id: draft) {
            // Avoid a Keychain lookup and file write for every keystroke.
            if !draft.text.isEmpty {
                do { try await Task.sleep(for: .milliseconds(350)) } catch { return }
            }
            if !Task.isCancelled { persistDraft() }
        }
        .onChange(of: phase) { if phase != .active || draftProblem { persistDraft() } }
        .onDisappear { persistDraft(); store.chatVisible = false; showLatest() }
        .task(id: canRead && store.chat.unread > 0 ? latest : nil) {
            guard canRead, let latest else { return }
            await store.markSeen(latest)
        }
        .confirmationDialog("Remove your message for everyone?", isPresented: Binding(
            get: { removing != nil }, set: { if !$0 { removing = nil } }
        ), titleVisibility: .visible, presenting: removing) { row in
            Button("Remove for everyone", role: .destructive) { change(row) }
        }
    }

    private var canRead: Bool {
        atBottom && older == nil && phase == .active && store.active && !store.offline && !store.chatUnavailable && store.chatVisible
    }

    private var conversation: some View {
        ScrollViewReader { reader in
            ScrollView {
                LazyVStack(spacing: 12) {
                    if page.older, let first = page.messages.first {
                        Button("Earlier messages", systemImage: "chevron.up") { load(before: first.id) }
                            .disabled(history != nil || store.offline)
                    }
                    if history != nil { ProgressView() }
                    if page.messages.isEmpty && store.work.sends.isEmpty && store.writable {
                        ContentUnavailableView("Family chat", systemImage: "bubble.left.and.bubble.right",
                            description: Text(store.offline ? "No messages saved yet. You can still write to the family."
                                              : "Send the first message to everyone on this trip."))
                    }
                    ForEach(page.messages) { message in
                        bubble(message)
                    }
                    if older == nil {
                        ForEach(store.work.sends) { message in pending(message) }
                    } else if cursors.count > 1 {
                        Button("Newer messages", systemImage: "chevron.down") {
                            load(before: cursors[cursors.count - 2], back: true)
                        }.disabled(history != nil || store.offline)
                    }
                    // Keep the last message and the paging control above
                    // the floating Latest button when browsing history.
                    Color.clear.frame(height: older == nil ? 1 : 56).id("bottom")
                }
                .padding(.horizontal, 16).padding(.vertical, 12)
            }
            .defaultScrollAnchor(.bottom)
            .scrollDismissesKeyboard(.interactively)
            .onScrollGeometryChange(for: Bool.self) { geometry in
                geometry.contentSize.height - geometry.visibleRect.maxY < 36
            } action: { _, bottom in atBottom = bottom }
            .onChange(of: latest) {
                guard atBottom, older == nil else { return }
                reader.scrollTo("bottom", anchor: .bottom)
            }
            .onChange(of: store.work.sends.last?.id) { _, id in
                if id != nil { reader.scrollTo("bottom", anchor: .bottom) }
            }
            .onChange(of: cursors) {
                reader.scrollTo("bottom", anchor: .bottom)
            }
            .overlay(alignment: .bottom) {
                if !atBottom || older != nil {
                    Button("Latest", systemImage: "arrow.down") {
                        showLatest()
                        reader.scrollTo("bottom", anchor: .bottom)
                    }
                    .buttonStyle(.borderedProminent).tint(.nestFill).padding(.bottom, 8)
                }
            }
        }
    }

    private func bubble(_ row: TripMessage) -> some View {
        let mine = row.person == store.profile.person
        let empty = row.text.isEmpty
        return VStack(alignment: mine ? .trailing : .leading, spacing: 5) {
            HStack(spacing: 6) {
                Text(mine ? "You" : row.person.capitalized).bold()
                Text(Date(timeIntervalSince1970: row.sent), format: .dateTime.month().day().hour().minute())
            }.foregroundStyle(.secondary).font(.caption)
            VStack(alignment: .leading, spacing: 6) {
                if !empty, row.parent != nil {
                    Text(verbatim: (row.originalText ?? "").isEmpty ? "Original message removed"
                         : "\(row.originalAuthor?.capitalized ?? ""): \(row.originalText ?? "")")
                        .font(.footnote).lineLimit(3)
                        .padding(.leading, 8).overlay(alignment: .leading) { Rectangle().frame(width: 2) }
                }
                Text(verbatim: empty ? "Message removed" : row.text)
                    .italic(empty).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.vertical, 10).padding(.horizontal, 14)
            .foregroundStyle(mine ? Color(uiColor: .systemBackground) : .primary)
            .background(mine ? Color.nest : Color(uiColor: .secondarySystemGroupedBackground),
                        in: RoundedRectangle(cornerRadius: 17, style: .continuous))
            .contextMenu {
                if !empty {
                    Button("Reply", systemImage: "arrowshape.turn.up.left") {
                        reference = row
                        draft.parent = row.id
                        composing = true
                    }
                    Button("Copy", systemImage: "doc.on.doc") { UIPasteboard.general.string = row.text }
                    if older == nil {
                        ForEach(["👍", "❤️", "😂", "✅"], id: \.self) { symbol in
                            Button(symbol) { change(row, reaction: symbol) }.disabled(store.offline)
                        }
                        if mine {
                            Button("Remove", systemImage: "trash", role: .destructive) { removing = row }
                                .disabled(store.offline)
                        }
                    }
                }
            }
            if !row.reactions.isEmpty {
                HStack {
                    ForEach(Array(Set(row.reactions.map(\.symbol))).sorted(), id: \.self) { symbol in
                        let people = row.reactions.filter { $0.symbol == symbol }.map(\.person)
                        Button("\(symbol) \(people.count)") { change(row, reaction: symbol) }
                            .font(.caption).buttonStyle(.bordered)
                            .accessibilityLabel("\(symbol) \(people.joined(separator: ", "))")
                            .disabled(older != nil || store.offline)
                    }
                }
            }
            if mine && !empty && row.id == latest && older == nil {
                Label("Sent", systemImage: "checkmark").font(.caption).foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: 570, alignment: mine ? .trailing : .leading)
        .padding(mine ? .leading : .trailing, 36)
        .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading)
    }

    private func pending(_ row: TripWork.Send) -> some View {
        VStack(alignment: .trailing, spacing: 6) {
            Text(verbatim: row.text).textSelection(.enabled)
                .padding(12).background(Color.nest.opacity(0.12), in: RoundedRectangle(cornerRadius: 16))
            if row.review {
                Text(!draft.text.isEmpty ? "Finish or clear your current draft to reopen this message."
                     : row.parent == 0 ? "Couldn’t send. Check the conversation before retrying."
                     : "Couldn’t post this reply. You can send it as a new message.").font(.footnote)
                Button("Move back to draft") {
                    do {
                        try store.reopen(row)
                        draft = .init(text: row.text)
                        reference = nil
                        problem = ""
                        composing = true
                    } catch { problem = "Couldn’t reopen this draft." }
                }.disabled(!draft.text.isEmpty)
            } else {
                Label("Waiting to send", systemImage: "clock").font(.caption).foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: 570, alignment: .trailing)
        .padding(.leading, 36).frame(maxWidth: .infinity, alignment: .trailing)
    }

    private var composer: some View {
        VStack(spacing: 6) {
            if draftProblem {
                Text("Couldn’t save this draft. Keep it open or copy the text.").font(.footnote).foregroundStyle(.red)
            }
            if draft.parent != 0 {
                HStack {
                    Text(verbatim: replyLabel).lineLimit(2).font(.footnote)
                    Spacer()
                    Button("Cancel reply", systemImage: "xmark.circle") {
                        draft.parent = 0
                        reference = nil
                    }.labelStyle(.iconOnly)
                }
            }
            if bodyText.utf16.count > 1900 {
                Text("\(bodyText.utf16.count) / 2,000").font(.footnote)
                    .foregroundStyle(bodyText.utf16.count > 2000 ? Color.red : .secondary)
            }
            HStack(alignment: .bottom, spacing: 8) {
                TextField("Message the family", text: $draft.text, prompt: Text("Message").foregroundColor(.secondary),
                          axis: .vertical)
                    .accessibilityIdentifier("chat-draft").lineLimit(1...5).focused($composing)
                    .disabled(!store.writable)
                    .padding(.horizontal, 16).padding(.vertical, 11)
                    .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 22))
                Button("Send message", systemImage: "arrow.up.circle.fill", action: send)
                    .accessibilityIdentifier("send-message")
                    .keyboardShortcut("d", modifiers: [.command, .shift])
                    .labelStyle(.iconOnly).font(.system(size: 38)).frame(minWidth: 44, minHeight: 44)
                    .disabled(!canSend)
            }
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
    }

    private var canSend: Bool { store.writable && !bodyText.isEmpty && bodyText.utf16.count <= 2000 }

    private func send() {
        guard canSend else { return }
        do {
            try store.send(draft.text, parent: draft.parent)
            draft = .init()
            reference = nil
            draftProblem = false
            showLatest()
            problem = ""
        } catch { problem = store.storageIssue ?? "Couldn’t save the message. Your draft is still here." }
    }

    private func persistDraft() {
        guard restored, store.writable else { return }
        do {
            try store.saveDraft(draft)
            draftProblem = false
        } catch { draftProblem = true }
    }

    private func change(_ message: TripMessage, reaction: String? = nil) {
        Task {
            do { try await store.changeMessage(message, reaction: reaction); problem = "" }
            catch { problem = "Couldn’t confirm the change. Check the chat before retrying." }
        }
    }

    private func showLatest() {
        history?.cancel()
        history = nil
        older = nil
        cursors = []
    }

    private func load(before: Int, back: Bool = false) {
        guard history == nil else { return }
        history = Task {
            defer { if !Task.isCancelled { history = nil } }
            do {
                let result = try await store.messages(before: before)
                guard store.chatVisible, !Task.isCancelled else { return }
                older = result
                if back { _ = cursors.popLast() } else { cursors.append(before) }
                problem = ""
            } catch {
                if !Task.isCancelled { problem = "Earlier messages need a connection." }
            }
        }
    }
}

#endif

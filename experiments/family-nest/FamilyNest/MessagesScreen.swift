#if DEBUG && targetEnvironment(simulator)
import SwiftUI

struct MessagesScreen: View {
    @Binding var seat: LabSeat
    let chat: Conversation
    @State private var draft = ""
    @State private var problem: String?
    @State private var recovery = false

    private var text: String { draft.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                let messages = chat.messages(for: seat)
                List {
                    Section {
                        Label("\(seat.name) · Signal Protocol", systemImage: "lock.fill")
                            .font(.subheadline.weight(.medium))
                        Text("Simulator chat with \(LabSeat.allCases.filter { $0 != seat }.map(\.name).formatted()). Each launch starts with fresh phones.")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                    if let error = problem ?? chat.problem {
                        Label(error, systemImage: "exclamationmark.circle")
                    }
                    if messages.isEmpty {
                        Text(chat.busy ? "Opening conversation…" : "No messages on this phone.")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(messages) { message in
                        VStack(alignment: .leading, spacing: 5) {
                            HStack {
                                Text(message.from == seat ? "You" : message.from.name)
                                    .foregroundStyle(message.from == seat ? Color.nest : Color.primary)
                                Spacer()
                                Text(message.sent, style: .time).foregroundStyle(.secondary)
                            }
                            .font(.caption.weight(.medium))
                            if let file = message.file {
                                Label(file.name, systemImage: file.isPhoto ? "photo" : "doc")
                                Text("Open in Photos & Files").font(.caption).foregroundStyle(.secondary)
                            } else {
                                Text(message.text)
                            }
                        }
                        .padding(.vertical, 3)
                    }
                }
                .refreshable { await chat.refresh(seat) }
                .onChange(of: messages.last?.id) { _, id in
                    if let id { proxy.scrollTo(id, anchor: .bottom) }
                }
            }
            .safeAreaInset(edge: .bottom) {
                HStack {
                    TextField("Message family", text: $draft, axis: .vertical)
                        .textFieldStyle(.roundedBorder)
                        .lineLimit(1...4)
                        .disabled(chat.busy)
                    Button("Send", systemImage: "arrow.up.circle.fill") {
                        let message = FamilyMessage(id: UUID().uuidString.lowercased(), from: seat,
                                                    sent: .now, text: text, file: nil)
                        Task {
                            do {
                                try await chat.send(message)
                                draft = ""
                                problem = nil
                            } catch { problem = error.localizedDescription }
                        }
                    }
                    .font(.title2)
                    .labelStyle(.iconOnly)
                    .disabled(!chat.connected || chat.busy || text.isEmpty || text.utf8.count > 2000)
                }
                .padding()
                .background(.bar)
            }
            .navigationTitle("Messages")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { SeatMenu(seat: $seat).disabled(chat.busy) }
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button("Refresh", systemImage: "arrow.clockwise") {
                        problem = nil
                        Task { await chat.refresh(seat) }
                    }
                    .disabled(chat.busy)
                    Button("Phone recovery", systemImage: "key") { recovery = true }
                        .disabled(!chat.connected || chat.busy)
                }
            }
            .sheet(isPresented: $recovery) { RecoveryScreen(seat: seat, chat: chat) }
            .task { await chat.refresh(seat) }
        }
    }
}
#endif

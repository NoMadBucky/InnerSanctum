import AVFoundation
import SwiftUI

struct OnlineRoomView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase
    @State private var room = GuestSession()
    @AppStorage("\(GameStorage.prefix).server") private var address = GuestSession.defaultAddress
    @State private var name = ""
    @State private var invitation = ""
    @State private var joining = false
    @State private var editingAddress = GuestSession.defaultAddress.isEmpty
    @State private var chatting = false
    @State private var results = false
    private enum Field { case nickname, invitation, address }
    @FocusState private var field: Field?

    private var nickname: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var code: String { invitation.trimmingCharacters(in: .whitespacesAndNewlines).uppercased() }

    var body: some View {
        Group {
            if let board = room.board, board.isFinalReveal || room.bothConnected {
                if results {
                    standings(board)
                } else {
                    VStack(spacing: 0) {
                        let turn = OnlineTurn(board: board, seat: room.seat, send: { action in
                            room.play(action, turn: board.turnID)
                        }, results: { results = true })
                        GameView(online: turn, restart: { dismiss() }).id(board.turnID)
                        if !board.isFinalReveal { conversationBar }
                    }
                }
            } else {
                lobby
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(LinearGradient(colors: [Edition.panel, Edition.ink, .black],
                                   startPoint: .topLeading, endPoint: .bottom).ignoresSafeArea())
        .tint(Edition.gold).preferredColorScheme(.dark)
        .sheet(isPresented: $chatting) { Conversation(room: room, talk: room.talk) }
        .onChange(of: room.bothConnected) { _, connected in
            if !connected { chatting = false }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { room.talk.stop() }
        }
        .onDisappear { room.leave() }
    }

    private var lobby: some View {
        ScrollView {
            VStack(spacing: field == nil ? 24 : 12) {
                HStack {
                    Button(room.code.isEmpty ? "Close" : "Leave game") { dismiss() }.frame(minHeight: 44)
                    Spacer()
                    Label("Two players", systemImage: "person.2.fill").font(.subheadline)
                }
                if field == nil {
                    OpeningCard(title: "Classic Mix  ·  Standard", cover: "classic-2", artHeight: 124)
                        .clipShape(.rect(cornerRadius: 18))
                }
                if room.connecting {
                    ProgressView(room.code.isEmpty ? "Connecting…" : "Reconnecting…")
                } else if room.code.isEmpty {
                    setup
                } else if let problem = room.problem {
                    Text(problem)
                    Button("Reconnect", action: room.reconnect).buttonStyle(Edition.Action())
                } else if room.board != nil {
                    ProgressView("Waiting for your opponent to reconnect…")
                    Text("Play pauses for up to two minutes.").font(.subheadline)
                } else {
                    Text("Your game code").font(.title2.bold())
                    Text(room.code).font(.system(size: 38, weight: .bold, design: .monospaced))
                        .tracking(3).foregroundStyle(Edition.gold).textSelection(.enabled)
                        .accessibilityIdentifier("roomCode")
                    ShareLink(item: "Join my Milestones game! In Play Online, tap Join Game and enter \(room.code).") {
                        Label("Share Code", systemImage: "square.and.arrow.up")
                    }.buttonStyle(Edition.Action())
                    ProgressView("Waiting for your opponent…")
                    Text("Share only with your opponent. The first person with the code takes the second seat.")
                        .font(.footnote)
                }
            }
            .frame(maxWidth: 460).padding(24).frame(maxWidth: .infinity)
            .foregroundStyle(Edition.cream).multilineTextAlignment(.center)
        }.scrollDismissesKeyboard(.interactively).scrollBounceBehavior(.basedOnSize)
            .onSubmit { field = nil }
    }

    @ViewBuilder private var setup: some View {
        if field == nil {
            VStack(spacing: 8) {
                Text("Play Online").font(.system(.largeTitle, design: .serif).bold())
                Text("Take turns making ten guesses each. The longest timeline wins.")
                    .font(.subheadline)
            }
        }
        Picker("Room", selection: $joining) {
            Text("Create Game").tag(false)
            Text("Join Game").tag(true)
        }.pickerStyle(.segmented)
        VStack(spacing: 12) {
            TextField("Nickname", text: $name).accessibilityIdentifier("nickname")
                .focused($field, equals: .nickname).submitLabel(.done)
                .onChange(of: name) { name = String(name.prefix(20)) }
            if joining {
                TextField("Game code", text: $invitation)
                    .focused($field, equals: .invitation).submitLabel(.done)
                    .textInputAutocapitalization(.characters).accessibilityIdentifier("invitation")
            }
            DisclosureGroup("Game server", isExpanded: $editingAddress) {
                TextField("wss://…/play", text: $address)
                    .focused($field, equals: .address).submitLabel(.done)
                    .textInputAutocapitalization(.never).keyboardType(.URL)
                    .padding(.vertical, 6).accessibilityIdentifier("gameServer")
                Text("Both players must use the same server. It handles the game and relays your text.")
                    .font(.footnote)
            }.font(.subheadline)
        }.textFieldStyle(.roundedBorder).autocorrectionDisabled().multilineTextAlignment(.leading)
        if let problem = room.problem { Text(problem).foregroundStyle(Edition.coral) }
        Button(joining ? "Join with Code" : "Get Game Code") {
            field = nil
            room.start(address: address, name: nickname, code: joining ? code : nil)
        }.buttonStyle(Edition.Action())
            .disabled(nickname.isEmpty || address.isEmpty || (joining && code.count != 8))
        Text("One game, no account. Messages disappear when the game ends.")
            .font(.footnote)
    }

    private var conversationBar: some View {
        HStack(spacing: 0) {
            Button { chatting = true } label: {
                HStack {
                    Image(systemName: room.talk.muted ? "speaker.slash.fill" : "bubble.left.and.bubble.right.fill")
                        .foregroundStyle(Edition.gold)
                    if let last = room.talk.messages.last {
                        Text("\(last.mine ? "You" : last.sender): \(last.text)")
                            .font(.subheadline).lineLimit(2)
                    } else {
                        Text(room.talk.muted ? "Muted" : "Table Talk").font(.subheadline.bold())
                    }
                }.frame(maxWidth: .infinity, minHeight: 46, alignment: .leading).contentShape(Rectangle())
            }.accessibilityIdentifier("tableTalk")
            ForEach(["👏", "😂", "😮", "👍"], id: \.self) { emoji in
                Button { room.chat(emoji) } label: {
                    Text(emoji).font(.title2).frame(width: 44, height: 46).contentShape(Rectangle())
                }.accessibilityLabel(emoji)
            }
        }.buttonStyle(.plain).padding(.horizontal, 12).frame(maxWidth: 820)
            .background(Edition.panel, in: .rect(cornerRadius: 14)).padding(.horizontal, 8)
    }

    private func standings(_ board: Match.Board) -> some View {
        let players = board.players.sorted { $0.table.count > $1.table.count }
        return ScrollView {
            VStack(spacing: 24) {
                Image(systemName: "rosette").font(.system(size: 72)).foregroundStyle(Edition.gold)
                Text(players[0].table.count == players[1].table.count ? "It’s a tie!" : "\(players[0].name) wins!")
                    .font(.system(.largeTitle, design: .serif).bold())
                ForEach(players.indices, id: \.self) { index in
                    let player = players[index]
                    VStack(spacing: 6) {
                        Text("\(player.name) · \(player.table.count) cards").font(.title2.bold())
                        Text("\(player.table.count - 1) of \(player.attempts) placed correctly")
                        ScrollView(.horizontal) {
                            HStack {
                                ForEach(player.table) { card in
                                    PocketTicket(cover: "classic", year: card.yearLabel)
                                        .frame(width: 72, height: 90)
                                        .accessibilityLabel("\(card.date), \(card.title)")
                                }
                            }.padding(6)
                        }.scrollBounceBehavior(.basedOnSize)
                    }
                }
                Button("Back to New Game") { dismiss() }.buttonStyle(Edition.Action())
            }.padding(24).frame(maxWidth: 580).frame(maxWidth: .infinity)
        }.scrollBounceBehavior(.basedOnSize)
    }
}

private struct Conversation: View {
    let room: GuestSession
    @Bindable var talk: TableTalk
    @Environment(\.dismiss) private var dismiss
    @State private var settings = false
    @State private var voices: [AVSpeechSynthesisVoice] = []

    var body: some View {
        NavigationStack {
            VStack {
                ScrollViewReader { reader in
                    ScrollView {
                        LazyVStack(spacing: 12) {
                            Text("Only you and your opponent. Messages disappear when the game ends.")
                                .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
                            ForEach(talk.messages) { message in
                                Text(message.text).padding(12)
                                    .background(message.mine ? Edition.panel : .white.opacity(0.12),
                                                in: .rect(cornerRadius: 16))
                                    .frame(maxWidth: .infinity, alignment: message.mine ? .trailing : .leading)
                                    .accessibilityLabel("\(message.sender): \(message.text)").id(message.id)
                            }
                        }.padding(.horizontal)
                    }.onChange(of: talk.messages.last?.id, initial: true) { _, id in
                        if let id { reader.scrollTo(id, anchor: .bottom) }
                    }
                }
                if talk.muted { Text("Opponent muted").font(.footnote) }
                if let problem = talk.problem { Text(problem).font(.footnote).foregroundStyle(Edition.coral) }
                if talk.recording {
                    Label("Listening on this device · Tap Stop to review", systemImage: "waveform")
                        .foregroundStyle(Edition.coral).font(.footnote.bold())
                } else if talk.finishing {
                    ProgressView("Finishing dictation…")
                }
                HStack {
                    Button {
                        if talk.recording { talk.finishDictation() }
                        else { Task { await talk.dictate() } }
                    } label: {
                        Image(systemName: talk.recording ? "stop.circle.fill" : "mic.fill")
                            .foregroundStyle(talk.recording ? Edition.coral : Edition.gold)
                            .font(.title2).frame(width: 44, height: 44)
                    }.accessibilityLabel(talk.recording ? "Stop dictation" : "Dictate message")
                        .disabled(talk.requesting || talk.finishing)
                    TextField("Message", text: $talk.draft, axis: .vertical)
                        .textFieldStyle(.roundedBorder).lineLimit(1...4)
                        .onChange(of: talk.draft) {
                            talk.draft = String(talk.draft.replacingOccurrences(of: "\n", with: " ").prefix(240))
                        }.disabled(talk.busy).accessibilityIdentifier("message")
                    Button {
                        room.chat(talk.draft)
                        talk.draft = ""
                    } label: {
                        Image(systemName: "arrow.up.circle.fill").font(.title).frame(width: 44, height: 44)
                    }.accessibilityLabel("Send message")
                        .disabled(talk.busy || talk.draft.trimmingCharacters(in: .whitespaces).isEmpty)
                }.padding(.horizontal, 8)
            }.navigationTitle("Table Talk").navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("Done") { dismiss() } }
                    ToolbarItem(placement: .topBarTrailing) {
                        Button {
                            talk.stop()
                            voices = AVSpeechSynthesisVoice.speechVoices().sorted { $0.name < $1.name }
                            settings = true
                        } label: {
                            Image(systemName: "slider.horizontal.3")
                        }.accessibilityLabel("Conversation settings")
                    }
                }
                .navigationDestination(isPresented: $settings) {
                    Form {
                        Toggle("Mute opponent", isOn: $talk.muted)
                        Section {
                            Toggle("Read messages aloud", isOn: $talk.speak)
                            if talk.speak {
                                Picker("Voice", selection: $talk.voiceID) {
                                    Text("System default").tag("")
                                    ForEach(voices, id: \.identifier) { voice in
                                        Text("\(voice.name) · \(voice.language)").tag(voice.identifier)
                                    }
                                }
                                Slider(value: $talk.speed, in: 0.35...0.65) { Text("Reading speed") }
                                    minimumValueLabel: { Image(systemName: "tortoise") }
                                    maximumValueLabel: { Image(systemName: "hare") }
                            }
                        } footer: {
                            Text("Only incoming messages are spoken. Your device stays quiet while you dictate.")
                        }.disabled(talk.muted)
                    }.navigationTitle("Conversation settings")
                }
        }.onDisappear { talk.stop() }
    }
}

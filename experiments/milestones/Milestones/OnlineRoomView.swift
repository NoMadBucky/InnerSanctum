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
    @State private var mode: GameMode
    @State private var collection: CollectionDeck
    @State private var combining = false
    @State private var editingAddress = false
    @State private var chatting = false
    @State private var showingStandings = false
    @State private var results = false
    private enum Field { case nickname, invitation, address }
    @FocusState private var field: Field?
    @State private var keypad: Field?
    @State private var shift = false

    private var nickname: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var code: String? { GameCode.normalize(invitation) }

    init(mode: GameMode, collection: CollectionDeck) {
        _mode = State(initialValue: mode)
        // Imported packs and any mixes containing one are local to this device.
        _collection = State(initialValue: CollectionDeck.resolve(collection.id, saved: []))
    }

    var body: some View {
        Group {
            if let board = room.board, board.isFinalReveal || room.playing {
                if results {
                    standings(board)
                } else {
                    VStack(spacing: 0) {
                        let turn = OnlineTurn(board: board, seat: room.seat, handoff: room.handoff, send: { action in
                            room.play(action, turn: board.turnID)
                        }, standings: { showingStandings = true }, results: { results = true })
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
        .sheet(isPresented: $combining) {
            NavigationStack {
                CombinePacks(saved: [], selected: collection) { mix in
                    collection = mix
                    combining = false
                }.toolbar { Button("Cancel") { combining = false } }
            }
        }
        .sheet(isPresented: $showingStandings) {
            NavigationStack {
                if let board = room.board {
                    standings(board).navigationTitle("Live standings")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar { Button("Done") { showingStandings = false } }
                }
            }
        }
        .onChange(of: room.playing) { _, playing in
            if !playing {
                chatting = false
                showingStandings = false
            }
        }
        .onAppear { if address.isEmpty { address = GuestSession.defaultAddress } }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { room.talk.stop() }
        }
        .onDisappear { room.leave() }
    }

    private var lobby: some View {
        ScrollView {
            VStack(spacing: 14) {
                HStack {
                    Button(room.code.isEmpty ? "Close" : "Leave game") { dismiss() }.frame(minHeight: 44)
                    Spacer()
                    Label("2–4 players", systemImage: "person.3.fill").font(.subheadline)
                }
                if room.connecting {
                    ProgressView(room.code.isEmpty ? "Connecting…" : "Reconnecting…")
                } else if room.code.isEmpty {
                    setup
                } else if let problem = room.problem {
                    Text(problem)
                    Button("Reconnect", action: room.reconnect).buttonStyle(Edition.Action())
                } else if let board = room.board {
                    let names = room.disconnected.map { board.players[$0].name }.formatted()
                    ProgressView("Waiting for \(names) to reconnect…")
                    Text("Play pauses for up to two minutes.").font(.subheadline)
                } else if let lobby = room.lobby {
                    waitingRoom(lobby)
                }
            }
            .frame(maxWidth: 460).padding(24).frame(maxWidth: .infinity)
            .foregroundStyle(Edition.cream).multilineTextAlignment(.center)
        }.scrollDismissesKeyboard(.interactively).scrollBounceBehavior(.basedOnSize)
            .onChange(of: field) { if field != nil { keypad = nil } }
            .onChange(of: joining) { if keypad == .invitation { keypad = nil } }
            .onSubmit { field = joining && field == .nickname ? .invitation : nil }
    }

    @ViewBuilder private func waitingRoom(_ lobby: Match.Lobby) -> some View {
        if let pack = lobby.settings.collection {
            OpeningCard(title: "\(pack.name)  ·  \(lobby.settings.mode.rawValue)", cover: pack.cover, artHeight: 86)
                .clipShape(.rect(cornerRadius: 18))
            if pack.isMix { Text(pack.packNames).font(.footnote) }
        }
        VStack(spacing: 4) {
            Text("Game code · 3 words").font(.subheadline.bold())
            Text(room.code).font(.system(.largeTitle, design: .rounded).bold())
                .lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(Edition.gold).textSelection(.enabled)
                .accessibilityIdentifier("roomCode")
            if room.seat == 0 && lobby.names.count < Match.playerCounts.upperBound {
                ShareLink(item: "Join my Milestones game! In Play Online, tap Join Game and enter:\n\(room.code)") {
                    Label("Share Code", systemImage: "square.and.arrow.up").frame(minHeight: 44)
                }
            }
        }
        VStack(spacing: 0) {
            ForEach(lobby.names.indices, id: \.self) { index in
                HStack {
                    Text("\(index + 1)").monospacedDigit().foregroundStyle(Edition.gold)
                    Text(lobby.names[index]).font(.headline).accessibilityIdentifier("lobbySeat.\(index)")
                    Spacer()
                    if lobby.disconnected.contains(index) {
                        Text("Reconnecting…").foregroundStyle(Edition.coral)
                    } else if index == 0 {
                        Text(room.seat == 0 ? "Host · You" : "Host").foregroundStyle(Edition.gold)
                    } else if index == room.seat {
                        Text("You").foregroundStyle(Edition.mint)
                    }
                }.frame(minHeight: 38)
            }
        }.font(.subheadline).padding(.horizontal).padding(.vertical, 6)
            .background(Edition.panel, in: .rect(cornerRadius: 14))
        if room.seat == 0 {
            Button("Start Game", action: room.startGame).buttonStyle(Edition.Action()).disabled(!lobby.ready)
            Text("Invite up to three guests. Starting closes the lobby. The code lasts ten minutes.")
                .font(.footnote)
        } else {
            Text("Waiting for \(lobby.names[0]) to start the game…")
        }
    }

    @ViewBuilder private var setup: some View {
        VStack(spacing: 8) {
            Text("Play Online").font(.system(.largeTitle, design: .serif).bold())
            Text("Take turns building your own timelines. Most cards wins.")
                .font(.subheadline)
        }
        Picker("Room", selection: $joining) {
            Text("Create Game").tag(false)
            Text("Join Game").tag(true)
        }.pickerStyle(.segmented)
        // Keep the inputs in place when the system keyboard takes focus.
        VStack(spacing: 8) {
            HStack {
                TextField("Nickname", text: $name).accessibilityIdentifier("nickname")
                    .focused($field, equals: .nickname).submitLabel(joining ? .next : .done)
                    .textInputAutocapitalization(.words)
                    .onChange(of: name) { name = String(name.prefix(20)) }
                keyboardButton(.nickname)
            }
            if joining {
                HStack {
                    TextField("Three-word game code", text: $invitation)
                        .focused($field, equals: .invitation).submitLabel(.done)
                        .textInputAutocapitalization(.never).accessibilityIdentifier("invitation")
                    keyboardButton(.invitation)
                }
            }
            if let keypad { touchKeys(keypad) }
        }.textFieldStyle(.roundedBorder).autocorrectionDisabled().multilineTextAlignment(.leading)
        if !joining {
            VStack(spacing: 10) {
                Menu {
                    Button("Combine Packs…", systemImage: "square.stack.3d.up") { combining = true }
                    Divider()
                    ForEach(CollectionDeck.library) { pack in
                        Button(pack.name) { collection = pack }
                    }
                } label: {
                    HStack {
                        PackArt(cover: collection.cover).frame(width: 82, height: 64).clipShape(.rect(cornerRadius: 10))
                        VStack(alignment: .leading) {
                            Text("Collection").font(.caption).foregroundStyle(Edition.gold)
                            Text(collection.name).font(.headline).foregroundStyle(Edition.cream)
                        }
                        Spacer()
                        Image(systemName: "chevron.up.chevron.down")
                    }.multilineTextAlignment(.leading).padding(10)
                        .background(Edition.panel, in: .rect(cornerRadius: 16))
                }.menuOrder(.fixed).accessibilityIdentifier("onlineCollection")
                if collection.isMix { Text(collection.packNames).font(.footnote) }
                Picker("Game length", selection: $mode) {
                    ForEach(GameMode.allCases, id: \.self) { option in Text(option.rawValue).tag(option) }
                }.pickerStyle(.segmented)
                Text(mode == .standard ? "Ten guesses per player."
                     : "No miss limit. Vote in Live standings to finish after an equal number of turns.")
                    .font(.subheadline)
            }
        }
        DisclosureGroup("Game server", isExpanded: $editingAddress) {
            TextField("wss://…/play", text: $address)
                .focused($field, equals: .address).submitLabel(.done)
                .textInputAutocapitalization(.never).keyboardType(.URL)
                .textFieldStyle(.roundedBorder).autocorrectionDisabled().multilineTextAlignment(.leading)
                .padding(.vertical, 6).accessibilityIdentifier("gameServer")
            Button("Use default server") { address = GuestSession.defaultAddress }
                .disabled(address == GuestSession.defaultAddress)
            Text("Everyone needs the same server. It handles the game and relays your text.")
                .font(.footnote)
        }.font(.subheadline)
        if let problem = room.problem { Text(problem).foregroundStyle(Edition.coral) }
        Button(joining ? "Join with Code" : "Get Game Code") {
            field = nil
            keypad = nil
            room.start(address: address, name: nickname, code: joining ? code : nil,
                       settings: Match.Settings(mode: mode, collectionID: collection.id))
        }.buttonStyle(Edition.Action())
            .disabled(nickname.isEmpty || address.isEmpty || (joining && code == nil))
        Text("One game, no account. Messages disappear when the game ends.")
            .font(.footnote)
    }

    @ViewBuilder private func keyboardButton(_ target: Field) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad {
            Button {
                field = nil
                shift = target == .nickname && name.isEmpty
                keypad = keypad == target ? nil : target
            } label: {
                Image(systemName: keypad == target ? "keyboard.chevron.compact.down" : "keyboard")
                    .font(.title2).foregroundStyle(keypad == target ? Edition.mint : Edition.gold)
                    .frame(width: 44, height: 44)
            }.accessibilityLabel(target == .nickname ? "Nickname keyboard" : "Game code keyboard")
        }
    }

    private func touchKeys(_ target: Field) -> some View {
        let text = target == .nickname ? $name : $invitation
        let next = target == .nickname && joining
        return VStack(spacing: 8) {
            LetterKeys(text: text, limit: 20, uppercase: shift) { shift = false }
            HStack {
                if target == .nickname {
                    Button { shift.toggle() } label: {
                        Image(systemName: shift ? "shift.fill" : "shift").frame(minWidth: 44, minHeight: 34)
                    }.accessibilityLabel("Shift")
                }
                Button { text.wrappedValue += " " } label: {
                    Text("Space").frame(maxWidth: .infinity, minHeight: 34)
                }.disabled(text.wrappedValue.count >= 20)
                Button(next ? "Next" : "Done") {
                    shift = false
                    keypad = next ? .invitation : nil
                }.frame(minHeight: 44)
            }.buttonStyle(.bordered)
        }.padding(.vertical, 6)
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
        let order = board.standings
        let leaders = order.prefix { board.players[$0].table.count == board.players[order[0]].table.count }
            .map { board.players[$0].name }
        let pack = board.settings.collection ?? .classic
        return ScrollView {
            VStack(spacing: 16) {
                if board.isFinalReveal {
                    Image(systemName: "rosette").font(.system(size: 54)).foregroundStyle(Edition.gold)
                    Text(leaders.count == 1 ? "\(leaders[0]) wins!" : "\(leaders.formatted()) tie for first!")
                        .font(.system(.largeTitle, design: .serif).bold()).multilineTextAlignment(.center)
                }
                Text("\(pack.name) · \(board.mode.rawValue) · Round \(board.rotation)")
                    .font(.headline).multilineTextAlignment(.center).foregroundStyle(Edition.gold)
                if !board.isFinalReveal && board.mode == .longPlay { finishVote(board) }
                ForEach(order, id: \.self) { index in
                    let player = board.players[index]
                    HStack(spacing: 10) {
                        VStack(alignment: .leading, spacing: 5) {
                            Text(player.name).font(.title3.bold())
                                .foregroundStyle(index == room.seat ? Edition.mint : Edition.cream)
                            if player.table.isEmpty {
                                Text(index == board.active ? "Choosing an opener" : "Waiting to play")
                            } else {
                                Text("\(player.table.count) \(player.table.count == 1 ? "card" : "cards")")
                                    .font(.subheadline.bold()).foregroundStyle(Edition.gold)
                                Text("\(player.score) of \(player.attempts) placed correctly")
                            }
                        }.font(.footnote).frame(maxWidth: .infinity, alignment: .leading)
                        if !player.table.isEmpty {
                            ScrollView(.horizontal) {
                                LazyHStack(spacing: 6) {
                                    ForEach(player.table) { card in
                                        PocketTicket(cover: pack.cover, year: card.yearLabel)
                                            .frame(width: card.yearLabel.count > 4 ? 88 : 54, height: 68)
                                            .accessibilityLabel("\(card.date), \(card.title)")
                                    }
                                }.padding(.horizontal, 4)
                            }.frame(maxWidth: .infinity).frame(height: 76).scrollBounceBehavior(.basedOnSize)
                        }
                    }.padding(.horizontal, 14).padding(.vertical, 8)
                        .background(Edition.panel, in: .rect(cornerRadius: 14))
                }
                if board.isFinalReveal {
                    Button("Back to New Game") { dismiss() }.buttonStyle(Edition.Action())
                }
            }.padding(16).frame(maxWidth: 680).frame(maxWidth: .infinity)
        }.scrollBounceBehavior(.basedOnSize).background(Edition.ink)
    }

    private func finishVote(_ board: Match.Board) -> some View {
        VStack(spacing: 10) {
            if board.finalRotation {
                Label("Final round", systemImage: "flag.checkered").font(.headline)
                Text("Play ends once everyone has taken this turn.")
            } else {
                let voted = board.endVotes.contains(room.seat)
                Button(voted ? "Withdraw Vote" : "End After This Round") {
                    room.play(.endVote(agree: !voted), turn: board.turnID)
                }.buttonStyle(Edition.Action())
                Text("\(board.endVotes.count) of \(board.players.count) votes · Everyone must agree this round.")
                if !board.endVotes.isEmpty {
                    Text(board.endVotes.sorted().map { board.players[$0].name }.formatted())
                        .foregroundStyle(Edition.mint)
                }
            }
        }.font(.subheadline).multilineTextAlignment(.center)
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
                            Text("Everyone in this game can see your messages. They disappear when the game ends.")
                                .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
                            ForEach(talk.messages) { message in
                                VStack(alignment: .leading, spacing: 4) {
                                    if !message.mine { Text(message.sender).font(.caption.bold()).foregroundStyle(Edition.mint) }
                                    Text(message.text)
                                }.padding(12)
                                    .background(message.mine ? Edition.panel : .white.opacity(0.12),
                                                in: .rect(cornerRadius: 16))
                                    .frame(maxWidth: .infinity, alignment: message.mine ? .trailing : .leading)
                                    .accessibilityElement(children: .ignore)
                                    .accessibilityLabel("\(message.sender): \(message.text)").id(message.id)
                            }
                        }.padding(.horizontal)
                    }.onChange(of: talk.messages.last?.id, initial: true) { _, id in
                        if let id { reader.scrollTo(id, anchor: .bottom) }
                    }
                }
                if talk.muted { Text("Other players muted").font(.footnote) }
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
                        Toggle("Mute other players", isOn: $talk.muted)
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

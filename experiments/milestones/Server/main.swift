import Foundation
import NIOCore
import NIOHTTP1
import NIOPosix
import NIOWebSocket

private extension Channel {
    func send(_ update: RoomUpdate) {
        guard isWritable, let bytes = try? JSONEncoder().encode(update) else {
            close(promise: nil)
            return
        }
        writeAndFlush(WebSocketFrame(fin: true, opcode: .text, data: ByteBuffer(bytes: bytes)), promise: nil)
    }

    func finish(_ reason: String? = nil) {
        if let reason { send(.closed(reason: reason)) }
        writeAndFlush(WebSocketFrame(fin: true, opcode: .connectionClose, data: ByteBuffer())).whenComplete { _ in
            self.close(promise: nil)
        }
    }
}

private final class Room {
    struct Seat {
        let name: String
        let key = UUID()
        var channel: Channel?
        var heldUntil: NIODeadline?
    }

    let code: String
    let settings: Match.Settings
    var seats: [Seat] = []
    var match: Match?
    var expires = NIODeadline.now() + .minutes(10)
    private var handoff: (deadline: NIODeadline, task: Scheduled<Void>)?

    init(code: String, settings: Match.Settings) {
        self.code = code
        self.settings = settings
    }

    var disconnected: [Int] { seats.indices.filter { seats[$0].channel == nil } }
    var lobby: Match.Lobby {
        Match.Lobby(settings: settings, names: seats.map(\.name), disconnected: disconnected)
    }

    func notify(_ update: RoomUpdate, except sender: Int? = nil) {
        for index in seats.indices where index != sender { seats[index].channel?.send(update) }
    }

    func identify(_ index: Int) {
        let seat = seats[index]
        seat.channel?.send(.seat(code: code, index: index, key: seat.key))
    }

    // Only the waiting room can change shape. Re-number remaining guests
    // privately; reconnect keys belong to the person, not the position.
    func releaseGuest(_ index: Int) {
        let guest = seats.remove(at: index)
        guest.channel?.finish("You left the lobby.")
        for shifted in index..<seats.count { identify(shifted) }
        sync()
    }

    func sync() {
        guard let board = match?.board else { notify(.lobby(room: lobby)); return }
        let missing = disconnected
        // Votes can change during a reveal. Keep its original deadline unless
        // play pauses for reconnection or this becomes the last turn.
        if !board.needsHandoff || !missing.isEmpty {
            cancelHandoff()
        } else if handoff == nil, let loop = seats[0].channel?.eventLoop {
            let deadline = NIODeadline.now() + .seconds(Match.handoffSeconds)
            let task = loop.scheduleTask(deadline: deadline) { [weak self, turn = board.turnID] in
                guard let self, self.handoff?.deadline == deadline else { return }
                self.handoff = nil
                if self.match?.advance(after: turn) == true { self.sync() }
            }
            handoff = (deadline, task)
        }
        // Send remaining time rather than assuming the players' clocks agree.
        let remaining = handoff.map { max(0, ($0.deadline - .now()).nanoseconds / 1_000_000) }
        notify(.state(board: board, disconnected: missing, handoffMilliseconds: remaining))
    }

    func cancelHandoff() {
        handoff?.task.cancel()
        handoff = nil
    }
}

// All channels, the registry and the expiry timer share one NIO event loop.
// No persistent accounts, message history or request logging.
private final class Rooms: @unchecked Sendable {
    private let packs: [String: [Event]]
    var rooms: [String: Room] = [:]

    init() throws {
        packs = try Dictionary(uniqueKeysWithValues: CollectionDeck.singles.map {
            ($0.id, try $0.events(mode: .longPlay, in: .module))
        })
    }

    func start(_ room: Room) throws {
        guard let collection = room.settings.collection else { throw Match.SetupError.invalidCollection }
        let deck: [Event]
        if let single = packs[collection.id] {
            deck = single
        } else {
            deck = try collection.mixedEvents(mode: room.settings.mode,
                                              handSize: room.seats.count * (Round.guesses + 1)) { pack in
                guard let cards = packs[pack.id] else { throw Match.SetupError.invalidCollection }
                return cards
            }
        }
        room.match = try Match(names: room.lobby.names, settings: room.settings, deck: deck)
        room.expires = .now() + .minutes(30)
        room.sync()
    }

    func create(_ settings: Match.Settings) -> Room {
        var code: String
        repeat {
            code = GameCode.random()
        } while rooms[code] != nil
        let room = Room(code: code, settings: settings)
        rooms[code] = room
        return room
    }

    func remove(_ room: Room, reason: String? = nil) {
        room.cancelHandoff()
        rooms.removeValue(forKey: room.code)
        let seats = room.seats
        room.seats.removeAll()
        for seat in seats { seat.channel?.finish(reason) }
    }

    func tick() {
        for room in rooms.values {
            if room.expires <= .now() {
                remove(room, reason: "This room has expired.")
                continue
            }
            for index in room.disconnected.reversed() {
                if let deadline = room.seats[index].heldUntil, deadline <= .now() {
                    if room.match != nil || index == 0 {
                        remove(room, reason: "\(room.seats[index].name) didn’t reconnect in time.")
                        break
                    }
                    room.releaseGuest(index)
                }
            }
            for seat in room.seats {
                seat.channel?.writeAndFlush(WebSocketFrame(fin: true, opcode: .ping, data: ByteBuffer()), promise: nil)
            }
        }
    }
}

private final class Guest: ChannelInboundHandler {
    typealias InboundIn = WebSocketFrame
    let registry: Rooms
    // A drained connection must never be treated as a new, unseated guest.
    // channelInactive and Rooms.remove both release the reverse reference.
    private var room: Room?
    private var lastChat = NIODeadline.uptimeNanoseconds(0)

    init(_ registry: Rooms) { self.registry = registry }

    func channelRead(context: ChannelHandlerContext, data: NIOAny) {
        let frame = unwrapInboundIn(data)
        let channel = context.channel
        switch frame.opcode {
        case .ping:
            channel.writeAndFlush(WebSocketFrame(fin: true, opcode: .pong, data: frame.unmaskedData), promise: nil)
        case .pong: break
        case .connectionClose: channel.finish()
        case .text:
            guard let request = try? JSONDecoder().decode(RoomRequest.self, from: Data(frame.unmaskedData.readableBytesView))
            else { channel.finish("Invalid game request."); return }
            if let room {
                guard let seat = room.seats.firstIndex(where: { $0.channel === channel }) else { return }
                handle(request, in: room, seat: seat)
            } else {
                enter(request, channel: channel)
            }
        default: channel.finish("Use text messages only.")
        }
    }

    private func enter(_ request: RoomRequest, channel: Channel) {
        let target: Room
        let index: Int
        switch request {
        case .createLobby(let name, let settings):
            guard let nickname = clean(name, limit: 20), settings.collection != nil, registry.rooms.count < 500 else {
                channel.finish("Could not create a room. Check your nickname and collection.")
                return
            }
            target = registry.create(settings)
            index = 0
            target.seats.append(.init(name: nickname))
        case .joinLobby(let name, let code):
            guard let nickname = clean(name, limit: 20), let code = GameCode.normalize(code),
                  let lobby = registry.rooms[code],
                  lobby.match == nil, lobby.seats[0].channel != nil, lobby.expires > .now(),
                  lobby.seats.count < Match.playerCounts.upperBound else {
                channel.finish("That code is unavailable. Check the code or ask for a new one.")
                return
            }
            guard !lobby.seats.contains(where: { nickname.caseInsensitiveCompare($0.name) == .orderedSame }) else {
                channel.finish("Someone in this room already has that nickname.")
                return
            }
            target = lobby
            index = target.seats.count
            target.seats.append(.init(name: nickname))
        case .resume(let code, let key):
            guard let code = GameCode.normalize(code), let game = registry.rooms[code], game.expires > .now(),
                  let existing = game.seats.firstIndex(where: { $0.key == key }),
                  (game.seats[existing].heldUntil ?? game.expires) > .now() else {
                channel.finish("This game is no longer available.")
                return
            }
            target = game
            index = existing
        default:
            channel.finish("Join a game first.")
            return
        }
        room = target
        let previous = target.seats[index].channel
        target.seats[index].channel = channel
        target.seats[index].heldUntil = nil
        previous?.finish("Your seat has reconnected.")
        target.identify(index)
        target.sync()
    }

    private func handle(_ request: RoomRequest, in room: Room, seat: Int) {
        if case .leave = request {
            if room.match == nil && seat != 0 { room.releaseGuest(seat) }
            else { registry.remove(room, reason: "\(room.seats[seat].name) left the game.") }
            return
        }
        guard room.expires > .now(), room.disconnected.isEmpty else { return }
        if case .start(let roster) = request {
            guard seat == 0, room.match == nil, room.lobby.ready, roster == room.lobby.names else { return }
            do { try registry.start(room) }
            catch { registry.remove(room, reason: "This collection can’t deal enough distinct cards to everyone.") }
            return
        }
        guard room.match != nil else { return }
        switch request {
        case .play(let turn, let action):
            guard room.match?.apply(action, seat: seat, turn: turn) == true else { return }
            room.expires = .now() + .minutes(30)
            if case .preview(let gap) = action {
                room.notify(.preview(turn: turn, gap: gap), except: seat)
            } else {
                room.sync()
                if room.match?.board.isFinalReveal == true { registry.remove(room) }
            }
        case .chat(let text):
            guard let message = clean(text, limit: 240),
                  NIODeadline.now() - lastChat > .milliseconds(250) else { return }
            lastChat = .now()
            room.notify(.chat(seat: seat, text: message))
        default: break
        }
    }

    private func clean(_ input: String, limit: Int) -> String? {
        let text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, text.count <= limit, text.rangeOfCharacter(from: .controlCharacters) == nil else { return nil }
        return text
    }

    func channelInactive(context: ChannelHandlerContext) {
        if let room, let seat = room.seats.firstIndex(where: { $0.channel === context.channel }) {
            room.seats[seat].channel = nil
            room.seats[seat].heldUntil = .now() + .minutes(2)
            room.sync()
        }
        context.fireChannelInactive()
    }

    func userInboundEventTriggered(context: ChannelHandlerContext, event: Any) {
        if event is IdleStateHandler.IdleStateEvent { context.close(promise: nil) }
        else { context.fireUserInboundEventTriggered(event) }
    }

    func errorCaught(context: ChannelHandlerContext, error: Error) {
        context.close(promise: nil)
    }
}

private let registry = try Rooms()
private let group = MultiThreadedEventLoopGroup(numberOfThreads: 1)
defer { try? group.syncShutdownGracefully() }
private let upgrader = NIOWebSocketServerUpgrader(maxFrameSize: 4096, shouldUpgrade: { channel, head in
    channel.eventLoop.makeSucceededFuture(head.uri == "/play" ? HTTPHeaders() : nil)
}, upgradePipelineHandler: { channel, _ in
    channel.eventLoop.makeCompletedFuture {
        let pipeline = channel.pipeline.syncOperations
        try pipeline.addHandler(IdleStateHandler(readTimeout: .seconds(55)))
        try pipeline.addHandler(NIOWebSocketFrameAggregator(minNonFinalFragmentSize: 1, maxAccumulatedFrameCount: 8,
                                                          maxAccumulatedFrameSize: 4096))
        try pipeline.addHandler(Guest(registry))
    }
})
private let port = Int(ProcessInfo.processInfo.environment["PORT"] ?? "") ?? 8787
private let server = try ServerBootstrap(group: group)
    .serverChannelOption(ChannelOptions.socketOption(.so_reuseaddr), value: 1)
    .childChannelInitializer { channel in
        // Bound idle requests even before a successful WebSocket upgrade.
        let timeout = channel.eventLoop.scheduleTask(in: .seconds(12)) { channel.close(promise: nil) }
        channel.closeFuture.whenComplete { _ in timeout.cancel() }
        return channel.pipeline.configureHTTPServerPipeline(withServerUpgrade: ([upgrader], { _ in timeout.cancel() }))
    }
    .bind(host: "127.0.0.1", port: port).wait()
private let timer = server.eventLoop.scheduleRepeatedTask(initialDelay: .seconds(15), delay: .seconds(15)) { _ in
    registry.tick()
}
defer { timer.cancel() }
print("Milestones listening on ws://127.0.0.1:\(port)/play")
try server.closeFuture.wait()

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
    let code: String
    let host: String
    let keys = [UUID(), UUID()]
    var channels: [Channel?] = [nil, nil]
    var match: Match?
    var expires = NIODeadline.now() + .minutes(10)

    init(code: String, host: String) {
        self.code = code
        self.host = host
    }

    var connected: Bool { channels.allSatisfy { $0 != nil } }

    func notify(_ update: RoomUpdate) {
        for channel in channels { channel?.send(update) }
    }

    func sync() {
        if let match { notify(.state(board: match.board, bothConnected: connected)) }
    }
}

// All channels, the registry and the expiry timer share one NIO event loop.
// No persistent accounts, message history or request logging.
private final class Rooms: @unchecked Sendable {
    let deck: [Event]
    var rooms: [String: Room] = [:]

    init(deck: [Event]) { self.deck = deck }

    func create(_ name: String) -> Room {
        let alphabet = Array("ABCDEFGHJKLMNPQRSTUVWXYZ23456789")
        var code: String
        repeat {
            code = String((0..<8).map { _ in alphabet.randomElement()! })
        } while rooms[code] != nil
        let room = Room(code: code, host: name)
        rooms[code] = room
        return room
    }

    func remove(_ room: Room, reason: String? = nil) {
        rooms.removeValue(forKey: room.code)
        let channels = room.channels
        room.channels = [nil, nil]
        for channel in channels { channel?.finish(reason) }
    }

    func tick() {
        for room in rooms.values {
            if room.expires <= .now() {
                remove(room, reason: "This room has expired.")
            } else {
                for channel in room.channels {
                    channel?.writeAndFlush(WebSocketFrame(fin: true, opcode: .ping, data: ByteBuffer()), promise: nil)
                }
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
    var seat = 0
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
                guard room.channels[seat] === channel else { return }
                handle(request, in: room)
            } else {
                enter(request, channel: channel)
            }
        default: channel.finish("Use text messages only.")
        }
    }

    private func enter(_ request: RoomRequest, channel: Channel) {
        let target: Room
        switch request {
        case .create(let name):
            guard let nickname = clean(name, limit: 20), registry.rooms.count < 500 else {
                channel.finish("Could not create a room. Check your nickname and try again.")
                return
            }
            target = registry.create(nickname)
        case .join(let name, let code):
            guard let nickname = clean(name, limit: 20), let lobby = registry.rooms[code],
                  lobby.match == nil, lobby.channels[0] != nil, lobby.expires > .now() else {
                channel.finish("That code is unavailable. Check the code or ask for a new one.")
                return
            }
            guard nickname.caseInsensitiveCompare(lobby.host) != .orderedSame else {
                channel.finish("Choose a different nickname from your opponent.")
                return
            }
            guard let match = try? Match(host: lobby.host, guest: nickname, deck: registry.deck) else {
                channel.finish("The deck is unavailable.")
                return
            }
            target = lobby
            seat = 1
            target.match = match
        case .resume(let code, let key):
            guard let game = registry.rooms[code], game.expires > .now(),
                  let index = game.keys.firstIndex(of: key), index == 0 || game.match != nil else {
                channel.finish("This game is no longer available.")
                return
            }
            target = game
            seat = index
        default:
            channel.finish("Join a game first.")
            return
        }
        room = target
        let previous = target.channels[seat]
        target.channels[seat] = channel
        previous?.finish("Your seat has reconnected.")
        if target.connected { target.expires = .now() + .minutes(30) }
        channel.send(.seat(code: target.code, index: seat, key: target.keys[seat]))
        target.sync()
    }

    private func handle(_ request: RoomRequest, in room: Room) {
        if case .leave = request {
            registry.remove(room, reason: "Your opponent left the game.")
            return
        }
        guard room.connected, room.expires > .now() else { return }
        switch request {
        case .play(let turn, let action):
            guard room.match?.apply(action, seat: seat, turn: turn) == true else { return }
            room.expires = .now() + .minutes(30)
            if case .preview(let gap) = action {
                room.channels[1 - seat]?.send(.preview(turn: turn, gap: gap))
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
        if let room, room.channels[seat] === context.channel {
            room.channels[seat] = nil
            room.expires = .now() + .minutes(2)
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

private let data = try Data(contentsOf: Bundle.module.url(forResource: "events", withExtension: "json")!)
private let registry = Rooms(deck: try JSONDecoder().decode([Event].self, from: data))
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

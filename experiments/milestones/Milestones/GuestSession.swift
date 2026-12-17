import Foundation
import Observation

@MainActor @Observable
final class GuestSession {
    static let defaultAddress: String = {
        #if DEBUG && targetEnvironment(simulator)
        let port = ProcessInfo.processInfo.environment["MILESTONES_SERVER_PORT"].flatMap(UInt16.init) ?? 8787
        return "ws://127.0.0.1:\(port)/play"
        #else
        return ""
        #endif
    }()

    private(set) var board: Match.Board?
    private(set) var code = ""
    private(set) var seat = 0
    private(set) var connecting = false
    private(set) var bothConnected = false
    private(set) var problem: String?
    let talk = TableTalk()
    private var key: UUID?
    private var address: URL?
    private var socket: URLSessionWebSocketTask?
    private let session = URLSession(configuration: .ephemeral)
    private var retry: Task<Void, Never>?
    private var hasRetried = false

    func start(address: String, name: String, code: String?) {
        guard let url = URL(string: address.trimmingCharacters(in: .whitespacesAndNewlines)),
              url.host != nil, url.user == nil, url.password == nil, url.query == nil, url.fragment == nil,
              url.scheme == "wss" || url.absoluteString == Self.defaultAddress else {
            problem = "Enter a secure game server address beginning with wss://."
            return
        }
        self.address = url
        connect(url, request: code.map { .join(name: name, code: $0) } ?? .create(name: name))
    }

    func reconnect() {
        guard let key, let address else { return }
        connect(address, request: .resume(code: code, key: key))
    }

    private func connect(_ url: URL, request: RoomRequest) {
        disconnect()
        connecting = true
        problem = nil
        let connection = session.webSocketTask(with: URLRequest(url: url, timeoutInterval: 12))
        connection.maximumMessageSize = 128 * 1024
        socket = connection
        connection.resume()
        send(request)
        Task { [weak self] in
            do {
                while self?.socket === connection {
                    let message = try await connection.receive()
                    guard self?.socket === connection else { return }
                    guard case .string(let text) = message else { throw URLError(.cannotParseResponse) }
                    let update = try JSONDecoder().decode(RoomUpdate.self, from: Data(text.utf8))
                    try self?.receive(update)
                }
            } catch {
                self?.lost(connection)
            }
        }
    }

    private func receive(_ update: RoomUpdate) throws {
        switch update {
        case let .seat(code, index, key):
            guard (0...1).contains(index), !code.isEmpty else { throw URLError(.cannotParseResponse) }
            self.code = code
            self.seat = index
            self.key = key
            connecting = false
            hasRetried = false
        case let .state(board, connected):
            guard key != nil, board.valid else { throw URLError(.cannotParseResponse) }
            self.board = board
            bothConnected = connected
            if board.isFinalReveal {
                disconnect()
                key = nil
                talk.clear()
            }
        case let .preview(turn, gap):
            guard let board, board.active != seat, board.turnID == turn,
                  board.clue != nil, (0...board.table.count).contains(gap) else { return }
            self.board?.gap = gap
        case let .chat(sender, text):
            guard let board, board.players.indices.contains(sender), text.count <= 240 else { return }
            talk.receive(text, from: board.players[sender].name, mine: seat == sender)
        case .closed(let reason):
            reset()
            problem = reason
        }
    }

    func play(_ action: Match.Action, turn: Int) {
        guard bothConnected, let board, board.turnID == turn, board.allows(action, from: seat) else { return }
        send(.play(turn: turn, action: action))
    }

    func chat(_ message: String) {
        let text = message.trimmingCharacters(in: .whitespacesAndNewlines)
        guard bothConnected, !text.isEmpty, text.count <= 240 else { return }
        send(.chat(text: text))
    }

    private func send(_ request: RoomRequest) {
        guard let socket, let bytes = try? JSONEncoder().encode(request) else { return }
        socket.send(.string(String(decoding: bytes, as: UTF8.self))) { [weak self] error in
            if error != nil { Task { @MainActor in self?.lost(socket) } }
        }
    }

    private func lost(_ connection: URLSessionWebSocketTask) {
        guard socket === connection else { return }
        disconnect()
        if key == nil {
            problem = "Couldn’t reach the game server. Check the address and try again."
        } else if !hasRetried {
            hasRetried = true
            connecting = true
            retry = Task { [weak self] in
                do { try await Task.sleep(for: .seconds(1)) } catch { return }
                self?.reconnect()
            }
        } else {
            problem = "Connection lost. Rejoin within two minutes to keep your seat."
        }
    }

    private func disconnect() {
        retry?.cancel()
        retry = nil
        socket?.cancel(with: .goingAway, reason: nil)
        socket = nil
        connecting = false
        bothConnected = false
    }

    private func reset() {
        disconnect()
        code = ""
        key = nil
        board = nil
        talk.clear()
    }

    func leave() {
        if let socket, key != nil, let data = try? JSONEncoder().encode(RoomRequest.leave) {
            self.socket = nil
            socket.send(.string(String(decoding: data, as: UTF8.self))) { _ in
                socket.cancel(with: .normalClosure, reason: nil)
            }
        }
        reset()
        session.finishTasksAndInvalidate()
    }
}

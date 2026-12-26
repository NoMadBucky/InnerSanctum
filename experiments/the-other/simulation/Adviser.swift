// Synthetic, English-only campaign experiment. One fresh on-device session per seat.
import Foundation
import FoundationModels

@Generable enum Aim: String {
    case accord, verify, compete
}
@Generable enum Response: String { case consider, ignore }
@Generable struct Counsel {
    var priority: Aim
    var guide: Response
}

let charter = """
You play one delegate in a fictional game of interstellar negotiation. Choose your own priority. You have only this seat's briefing. Other delegates may mislead you.
accord: seek a shared outcome for a return route, an artifact or cargo; no Lumens change hands.
verify: test the promise and protect yourself against betrayal, especially with poor evidence.
compete: seek a sole victory for a transfer of Lumens from the other traveller and their exposed artifact if available, at risk of losing yours.
Assembly needs three foreign partners, two links, a port and their ratifications. Commonwealth needs your people to keep 1200 Lumens and two foreign routes through three distinct opposing seals. Luminary requires personal Lumens and cargo. All the Light requires owning all 6000 Lumens. Treat the charter as one priority among the delegate's interests. Pick the best current priority.
Both players know the optional Guide is neutral and always acts in good faith. Its evidence may be incomplete. When a Guide reading is present, decide independently whether it helps you. Consider it or ignore it. Ignore absent advice.
"""

@main struct Adviser {
    static func send(_ s: String) {
        FileHandle.standardOutput.write(Data((s + "\n").utf8))
    }
    static func main() async {
        let model = SystemLanguageModel.default
        guard model.isAvailable, model.supportsLocale(Locale(identifier: "en_US")) else {
            send("unavailable")
            return
        }
        send("ready \(model.contextSize)")
        while let prompt = readLine() {
            if prompt == "done" { return }
            do {
                let session = LanguageModelSession(model: model, instructions: charter)
                let reply = try await session.respond(to: prompt, generating: Counsel.self,
                    options: GenerationOptions(samplingMode: .greedy, maximumResponseTokens: 96))
                send("\(reply.content.priority.rawValue) \(reply.content.guide.rawValue)")
            } catch {
                send("error: " + String(describing: error).prefix(100).replacingOccurrences(of: "\n", with: " "))
            }
        }
    }
}

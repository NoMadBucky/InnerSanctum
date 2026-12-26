// Exhaust the 40 short views used by season.py. No access to the simulation.
import Foundation
import FoundationModels

@Generable enum Reading: String { case promising, concerning, unclear }
@Generable enum Test: String { case clarify, demonstrate, exchange }
@Generable struct Suggestion {
    var reading: Reading
    var test: Test
}

let instructions = """
You are an optional private guide to one delegate in a fictional negotiation game.
Read a signal as evidence for keeping a joint promise here. Never assert intent.
Use promising only when they offer the joint plan now and comparable verified promises were kept with no recorded breach.
Use concerning only when they offer the joint plan now and comparable verified promises were broken with no recorded fulfilment.
Use unclear in every other case. A trade is not a promise. Copies and rumours are not independent evidence.
Choose a reversible follow-up: clarify the sign; demonstrate on a safe sample; or exchange a small sample if both consent. Never choose an order.
"""

@main struct Guide {
    static func main() async {
        let model = SystemLanguageModel.default
        guard model.isAvailable, model.supportsLocale(Locale(identifier: "en_US")) else { fatalError("Model unavailable") }
        let sites = ["Orchard: invite a duet.", "Crossing: agree on a shared passage."]
        let signals = ["They keep their options open.", "They offer the joint plan."]
        let records = [
            "You have no earlier record.",
            "A comparable earlier promise was kept, verified.",
            "A comparable earlier promise was broken, verified.",
            "Comparable verified records: one kept, one broken.",
            "Three letters copy the same unsupported allegation of betrayal."
        ]
        let goods = ["No trade just occurred.", "Both just completed a small trade."]
        print("site,joint,history,traded,view,reading,test")
        for (site, location) in sites.enumerated() {
            for (joint, signal) in signals.enumerated() {
                for (history, past) in records.enumerated() {
                    for (traded, trade) in goods.enumerated() {
                        let prompt = [location, signal, past, trade].joined(separator: " ")
                        let session = LanguageModelSession(model: model, instructions: instructions)
                        var values = "error,none"
                        do {
                            let response = try await session.respond(to: prompt, generating: Suggestion.self,
                                options: GenerationOptions(samplingMode: .greedy, maximumResponseTokens: 80))
                            values = "\(response.content.reading.rawValue),\(response.content.test.rawValue)"
                        } catch {
                            FileHandle.standardError.write(Data("\(prompt): \(error)\n".utf8))
                        }
                        print("\(site),\(joint),\(history),\(traded),\"\(prompt)\",\(values)")
                    }
                }
            }
        }
    }
}

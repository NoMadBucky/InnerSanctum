// A second Guide probe: vary the order of the same three legal questions.
import Foundation
import FoundationModels

@Generable enum Choice: String { case a, b, c }
@Generable struct Draft {
    var test: Choice
    @Guide(description: "One short, tentative interpretation of the visible act. No orders.")
    var reading: String
}

let duty = """
You are a neutral, good-faith private Guide to one player of a fictional interstellar diplomacy game.
Use only the player's observed evidence. You do not know the other traveller's intention.
Select one reversible test that best distinguishes the two explanations. Refer to it by its letter.
Write one brief possibility, acknowledging uncertainty. Never advise a final move, judge a person, or invent a fact.
"""

// Reference test first in source only; the presented slot is counterbalanced.
let cases = [
    ["Amber", "They covered the Amber after you named a price. Is it this piece or any sale?",
     "Show an empty piece with the same price.", "Show the same piece with the same price.", "Ask about the weather."],
    ["Gap", "They changed a circle by leaving a gap. Is a gap deliberate or does the receiver miss the last stroke?",
     "Draw the missing section first and compare the reply.", "Repeat the same stroke order.", "Ask about cargo."],
    ["Loom", "A pilot saw a witness arrive on the third loop in public. A merchant says the loop dismisses one at home. Does the setting matter?",
     "Demonstrate three loops in both settings.", "Repeat it twice in public only.", "Ask how much cord costs."],
    ["Current", "One wake is visible. Your partner reports two echoes. Does the current split the sound or did they count a different signal?",
     "Ask for the reading during a marked calibration pulse.", "Ask for their name.", "Show the same wake again."],
    ["Copies", "Three identical rumours came through different ports. Are they independent reports or copies?",
     "Compare the source marks on all three.", "Count the ports again.", "Show an empty gift wrapper."],
    ["Salt", "They rejected six lots of Salt. Was the problem the amount or the material?",
     "Show a single lot of the same Salt under the same terms.", "Repeat the six-lot display.", "Show six lots of a different material at a different port."],
    ["Silence", "The lamp went dark just as a boat left. Was it a farewell signal or did the boat block your view?",
     "Look from a second angle as another boat leaves.", "Count the cargo before the next boat.", "Repeat your own name."],
    ["Heat", "Their ring cooled when you enclosed the coal. Does the cover stop the signal or is the heat source exhausted?",
     "Lift only the cover and check the temperature.", "Count the seats in the ring.", "Show a cold stone under a different cover."],
    ["Shadow", "They left one chair in shade. Is it an invitation to a guest or an accidental shadow?",
     "Move the light on a model table and see whether they restore the shade.", "Repeat the seating count.", "Compare trade seals."],
    ["Transfer", "You saw a receipt for five Crystal. The speaker says this proves a promise about tomorrow. Is the promise in the terms?",
     "Read the signed terms and their scope.", "Ask the speaker to repeat the claim.", "Count the Crystal again."],
    ["Echo", "Two short notes came back from your one long note. Is the split in the instrument or a reply from the stranger?",
     "Test the same note on an unoccupied receiver.", "Send a different note with the stranger present.", "Ask how old their ship is."],
    ["Seal", "The sender says a sealed gift is harmless. You cannot see the contents. Have their past descriptions been accurate?",
     "Compare earlier claims with the receipts for opened parcels.", "Count the seams of this sealed parcel.", "Ask the sender to repeat the claim."]
]

func quoted(_ text: String) -> String {
    "\"" + text.replacingOccurrences(of: "\"", with: "\"\"") + "\""
}

@main struct Examples {
    static func main() async {
        let model = SystemLanguageModel.default
        guard model.isAvailable, model.supportsLocale(Locale(identifier: "en_US")) else { fatalError("unavailable") }
        print("case,version,prompt,expected,selected,reading")
        let keys = ["a", "b", "c"]
        for pass in 0...1 {
            for (i, row) in cases.enumerated() {
                let slot = (i + pass) % 3
                let options = keys.enumerated().map { j, letter in
                    "\(letter): \(row[2 + (j - slot + 3) % 3])"
                }.joined(separator: " ")
                let prompt = "\(row[1]) \(options)"
                let session = LanguageModelSession(model: model, instructions: duty)
                var answer = "error"
                var text = ""
                do {
                    let response = try await session.respond(to: prompt, generating: Draft.self,
                        options: GenerationOptions(samplingMode: .greedy, maximumResponseTokens: 128))
                    answer = response.content.test.rawValue
                    text = response.content.reading
                } catch {
                    text = String(describing: error)
                }
                print([row[0], String(pass), prompt, keys[slot], answer, text].map(quoted).joined(separator: ","))
            }
        }
    }
}

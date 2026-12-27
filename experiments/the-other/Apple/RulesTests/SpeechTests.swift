import Foundation
import Testing
#if os(macOS)
import AVFoundation
#endif
@testable import OthersRules
@testable import OthersSpeech

@Test func localEnglishOnly() async throws {
    let uk = Locale(identifier: "en_GB")
    let us = Locale(identifier: "en_US")
    let fr = Locale(identifier: "fr_CA")
    #expect(LocalSpeech.english(in: []) == nil)
    #expect(LocalSpeech.english(in: [fr]) == nil)
    #expect(LocalSpeech.english(in: [fr, uk]) == uk)
    #expect(LocalSpeech.english(in: [fr, uk, us]) == us)
    let file = URL.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    await #expect(throws: LocalSpeech.Failure.unavailable) {
        try await LocalSpeech.transcribe(file, using: [])
    }
    #expect(!FileManager.default.fileExists(atPath: file.path))
}

@Test(.enabled(if: ProcessInfo.processInfo.environment["OTHERS_SPEECH_TEST"] == "1"))
func syntheticEnglishDraft() async throws {
    let engines = await LocalSpeech.installed()
    try #require(!engines.isEmpty)
    let file = URL.temporaryDirectory.appendingPathComponent("\(UUID().uuidString).m4a")
    defer { try? FileManager.default.removeItem(at: file) }
    try await LocalSpeech.writeExample(to: file)
    let audio = try Data(contentsOf: file)
    let text = try await LocalSpeech.transcribe(audio)
    #expect(text.localizedCaseInsensitiveContains("what do you protect"))
    #expect(text.localizedCaseInsensitiveContains("trade"))
    let gesture = await LocalMind.translate(text, crossing: false, enabled: false)
    #expect(gesture.0 == .question && !gesture.1)
    for engine in engines {
        let result = try await LocalSpeech.transcribe(file, using: [engine])
        #expect(result.localizedCaseInsensitiveContains("protect"))
        #expect(result.localizedCaseInsensitiveContains("trade"))
    }
    #expect(await LocalSpeech.check() == .passed)
    let cancelled = Task { try await LocalSpeech.transcribe(audio) }
    cancelled.cancel()
    await #expect(throws: CancellationError.self) { try await cancelled.value }
    print("Synthetic draft recognised using \(engines.count) installed English transcriber(s).")
}

#if os(macOS)
/// Exercise the recording format and both installed recognisers with invented
/// drafts. The temporary audio stays on the Mac and is never bundled or played.
@Test(.enabled(if: ProcessInfo.processInfo.environment["OTHERS_SPEECH_MATRIX"] == "1"))
func spokenSignals() async throws {
    let voices = ["Samantha", "Daniel", "Karen", "Moira", "Rishi", "Tessa"]
    let available = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("en-") }.map(\.name)
    try #require(Set(voices).isSubset(of: Set(available)))
    let engines = await LocalSpeech.installed()
    try #require(!engines.isEmpty)
    let cases: [(String, Sign)] = [
        ("Can you show your reading?", .ask), ("What do you hear?", .ask),
        ("I won't share my reading.", .cover), ("Do not show my reading.", .cover),
        ("My instrument count is secret.", .cover), ("Please keep my reading private.", .cover),
        ("What do you protect?", .question), ("I am sorry.", .sorry)
    ]
    func render(_ tool: String, _ arguments: [String]) throws {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/\(tool)")
        process.arguments = arguments
        try process.run()
        process.waitUntilExit()
        try #require(process.terminationStatus == 0)
    }
    func words(_ text: String) -> [Substring] {
        text.lowercased().replacingOccurrences(of: "’", with: "'").split { !$0.isLetter && $0 != "'" }
    }
    var exact = 0, correct = 0, dictionary = 0
    for voice in voices {
        for (draft, expected) in cases {
            let stem = URL.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            let raw = stem.appendingPathExtension("aiff")
            let file = stem.appendingPathExtension("m4a")
            defer {
                try? FileManager.default.removeItem(at: raw)
                try? FileManager.default.removeItem(at: file)
            }
            try render("say", ["-v", voice, "-r", "155", "-o", raw.path, draft])
            try render("afconvert", [raw.path, file.path, "-f", "m4af", "-d", "aac@24000", "-c", "1", "-b", "48000"])
            for engine in engines {
                let text = try await LocalSpeech.transcribe(file, using: [engine])
                let (gesture, generated) = await LocalMind.translate(text, crossing: false, enabled: true)
                if words(draft) == words(text) { exact += 1 }
                if !generated { dictionary += 1 }
                if gesture == expected { correct += 1 }
                #expect(gesture != .report, "Unexpected disclosure: \(voice), \(engine), \(text)")
                #expect(gesture == expected, "\(voice), \(engine), \(text)")
            }
        }
    }
    let total = voices.count * engines.count * cases.count
    print("\(total) speech trials: \(exact) word matches, \(correct) intended signs, \(dictionary) local dictionary decisions.")
}
#endif

import AVFoundation
import Foundation
import Speech
import Synchronization

/// Use only English models already on this device. The inventory for a new
/// client can say `.supported` even when another app has installed the locale.
/// Neither path requests an asset reservation, a download or server recognition.
enum LocalSpeech: Equatable, Sendable {
    case speech(Locale)
    case dictation(Locale)

    enum Failure: Error { case unavailable, noWords, noTestVoice }

    static func english(in installed: [Locale]) -> Locale? {
        let choices = installed.filter { $0.language.languageCode == "en" }
        return choices.first { $0.region == "US" } ?? choices.first
    }

    static func installed() async -> [Self] {
        var engines: [Self] = []
        // A simulator can list an installed locale with no usable input format.
        // Detect that before asking the player for microphone access.
        if SpeechTranscriber.isAvailable, let locale = english(in: await SpeechTranscriber.installedLocales),
           await !SpeechTranscriber(locale: locale, preset: .transcription).availableCompatibleAudioFormats.isEmpty {
            engines.append(.speech(locale))
        }
        if let locale = english(in: await DictationTranscriber.installedLocales),
           await !DictationTranscriber(locale: locale, preset: .longDictation).availableCompatibleAudioFormats.isEmpty {
            engines.append(.dictation(locale))
        }
        return engines
    }

    static func transcribe(_ audio: Data) async throws -> String {
        let engines = await installed()
        guard !engines.isEmpty else { throw Failure.unavailable }
        try Task.checkCancellation()
        let url = temporaryFile()
        defer { try? FileManager.default.removeItem(at: url) }
        #if os(iOS)
        try audio.write(to: url, options: [.atomic, .completeFileProtection])
        #else
        try audio.write(to: url, options: .atomic)
        #endif
        return try await transcribe(url, using: engines)
    }

    static func transcribe(_ file: URL, using engines: [Self]) async throws -> String {
        guard !engines.isEmpty else { throw Failure.unavailable }
        var failure: any Error = Failure.noWords
        for engine in engines {
            try Task.checkCancellation()
            do {
                let text = switch engine {
                case .speech(let locale):
                    try await read(file, with: SpeechTranscriber(locale: locale, preset: .transcription), text: \.text)
                case .dictation(let locale):
                    try await read(file, with: DictationTranscriber(locale: locale, preset: .longDictation), text: \.text)
                }
                if !text.isEmpty { return text }
                failure = Failure.noWords
            } catch {
                try Task.checkCancellation()
                failure = error
            }
        }
        throw failure
    }

    private static func read<M: SpeechModule>(_ file: URL, with module: M,
                                             text: @Sendable (M.Result) -> AttributedString) async throws -> String {
        let input = try AVAudioFile(forReading: file)
        let analyzer = SpeechAnalyzer(modules: [module])
        return try await withTaskCancellationHandler {
            do {
                try Task.checkCancellation()
                let results = module.results
                try await analyzer.start(inputAudioFile: input, finishAfterFile: true)
                var words = ""
                for try await item in results where item.isFinal {
                    words += String(text(item).characters)
                }
                try Task.checkCancellation()
                return words.trimmingCharacters(in: .whitespacesAndNewlines)
            } catch {
                await analyzer.cancelAndFinishNow()
                throw error
            }
        } onCancel: {
            Task { await analyzer.cancelAndFinishNow() }
        }
    }

    private static func temporaryFile() -> URL {
        URL.temporaryDirectory.appendingPathComponent("others-\(UUID().uuidString).m4a")
    }
}

extension LocalSpeech {
    enum Check: String, Sendable {
        case passed = "On-device dictation recognised the English test phrase."
        case unavailable = "No local English transcriber is available. You can type or record a note."
        case inconclusive = "Couldn’t verify the test phrase. Try dictating a draft or type instead."
    }

    /// Render a fixed sentence silently. Only the outcome can leave this check.
    static func check() async -> Check {
        let engines = await installed()
        guard !engines.isEmpty else { return .unavailable }
        let url = temporaryFile()
        defer { try? FileManager.default.removeItem(at: url) }
        do {
            try Task.checkCancellation()
            try await writeExample(to: url)
            let words = try await transcribe(url, using: engines).lowercased().split { !$0.isLetter }
            return words == ["what", "do", "you", "protect", "i", "would", "like", "to", "trade"] ? .passed : .inconclusive
        } catch {
            return .inconclusive
        }
    }

    @MainActor static func writeExample(to url: URL) async throws {
        let voice = AVSpeechSynthesisVoice(identifier: "com.apple.voice.compact.en-US.Samantha") ??
            AVSpeechSynthesisVoice(identifier: "com.apple.voice.super-compact.en-US.Samantha") ??
            AVSpeechSynthesisVoice.speechVoices().first {
                $0.language == "en-US" && $0.quality == .default && $0.identifier.hasPrefix("com.apple.voice.")
                    && !$0.voiceTraits.contains(.isNoveltyVoice) && !$0.voiceTraits.contains(.isPersonalVoice)
            }
        guard let voice, let format = AVAudioFormat(settings: voice.audioFileSettings),
              format.channelCount == 1 else { throw Failure.noTestVoice }
        let synth = AVSpeechSynthesizer()
        let phrase = AVSpeechUtterance(string: "What do you protect? I would like to trade.")
        phrase.voice = voice
        let file = Mutex(try AVAudioFile(forWriting: url, settings: [
            AVFormatIDKey: Int(kAudioFormatMPEG4AAC), AVSampleRateKey: format.sampleRate,
            AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 48000
        ], commonFormat: format.commonFormat, interleaved: format.isInterleaved))
        defer {
            synth.stopSpeaking(at: .immediate)
            file.withLock { $0.close() }
        }
        let (completion, stream) = AsyncThrowingStream<Void, any Error>.makeStream()
        synth.write(phrase) { @Sendable audio in
            guard let buffer = audio as? AVAudioPCMBuffer, buffer.frameLength > 0 else {
                stream.finish()
                return
            }
            do {
                try file.withLock { writer in
                    guard writer.isOpen else { return }
                    guard buffer.format == writer.processingFormat else { throw Failure.noTestVoice }
                    try writer.write(from: buffer)
                }
            } catch { stream.finish(throwing: error) }
        }
        for try await _ in completion {}
        try Task.checkCancellation()
    }
}

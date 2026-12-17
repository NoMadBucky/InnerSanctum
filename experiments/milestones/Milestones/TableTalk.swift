import AVFoundation
import Observation
import Speech

@MainActor @Observable
final class TableTalk {
    struct Message: Identifiable {
        let id = UUID()
        let sender, text: String
        let mine: Bool
    }

    private(set) var messages: [Message] = []
    var draft = ""
    var muted = false {
        didSet {
            if muted {
                speaker.stopSpeaking(at: .immediate)
                messages.removeAll { !$0.mine }
            }
        }
    }
    var speak = false {
        didSet { if !speak { speaker.stopSpeaking(at: .immediate) } }
    }
    var voiceID = ""
    var speed = AVSpeechUtteranceDefaultSpeechRate
    private(set) var recording = false
    private(set) var requesting = false
    private(set) var finishing = false
    var busy: Bool { recording || requesting || finishing }
    private(set) var problem: String?
    private let speaker = AVSpeechSynthesizer()
    private var engine: AVAudioEngine?
    private var recognition: SFSpeechRecognitionTask?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var timeout: Task<Void, Never>?
    private var generation = 0

    func receive(_ text: String, from name: String, mine: Bool) {
        guard mine || !muted else { return }
        messages.append(Message(sender: name, text: text, mine: mine))
        if messages.count > 40 { messages.removeFirst() }
        guard !mine, speak, !busy else { return }
        let utterance = AVSpeechUtterance(string: text)
        if !voiceID.isEmpty { utterance.voice = AVSpeechSynthesisVoice(identifier: voiceID) }
        utterance.rate = speed
        speaker.speak(utterance)
    }

    // Permission prompts, recognition callbacks and the audio tap can all
    // outlive the sheet. Never let an old callback change a new draft.
    func dictate() async {
        guard !busy else { return }
        problem = nil
        guard let recognizer = SFSpeechRecognizer(), recognizer.supportsOnDeviceRecognition else {
            problem = "On-device dictation isn’t available for this language. Type a message instead."
            return
        }
        generation += 1
        let id = generation
        requesting = true
        let status = await withCheckedContinuation { continuation in
            SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0) }
        }
        guard generation == id else { return }
        let allowed = status == .authorized ? await AVAudioApplication.requestRecordPermission() : false
        guard generation == id else { return }
        requesting = false
        guard allowed else {
            problem = "Allow microphone and speech recognition in Settings, or type a message."
            return
        }
        speaker.stopSpeaking(at: .immediate)
        let audio = AVAudioSession.sharedInstance()
        do {
            try audio.setCategory(.record, mode: .measurement)
            try audio.setActive(true)
            let engine = AVAudioEngine()
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else { throw CocoaError(.featureUnsupported) }
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.requiresOnDeviceRecognition = true
            request.shouldReportPartialResults = true
            self.request = request
            self.engine = engine
            Self.capture(input, format: format, request: request)
            let prefix = draft.isEmpty ? "" : draft + " "
            recognition = recognizer.recognitionTask(with: request) { [weak self] result, error in
                let text = result?.bestTranscription.formattedString
                let final = result?.isFinal == true
                Task { @MainActor in
                    guard let self, self.generation == id else { return }
                    if let text { self.draft = String((prefix + text).prefix(240)) }
                    if final || error != nil {
                        self.stop()
                        if error != nil { self.problem = "Dictation stopped. Check your message or type instead." }
                    }
                }
            }
            try engine.start()
            recording = true
            timeout = Task { [weak self] in
                do { try await Task.sleep(for: .seconds(30)) } catch { return }
                self?.finishDictation()
            }
        } catch {
            stop()
            try? audio.setActive(false, options: .notifyOthersOnDeactivation)
            try? audio.setCategory(.ambient)
            problem = "Couldn’t start the microphone. Type a message instead."
        }
    }

    // AVAudioEngine calls its tap on an audio thread. Keep that closure
    // outside the main actor; only recognition results touch the UI.
    private nonisolated static func capture(_ input: AVAudioInputNode, format: AVAudioFormat,
                                            request: SFSpeechAudioBufferRecognitionRequest) {
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            request.append(buffer)
        }
    }

    // Stop the microphone immediately, but let the recognizer deliver the
    // last words before handing the draft back for editing.
    func finishDictation() {
        guard recording else { return }
        finishing = true
        stopMicrophone()
        timeout?.cancel()
        timeout = Task { [weak self] in
            do { try await Task.sleep(for: .seconds(3)) } catch { return }
            self?.stop()
        }
    }

    private func stopMicrophone() {
        recording = false
        guard let engine else { return }
        engine.stop()
        engine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        request = nil
        self.engine = nil
        let audio = AVAudioSession.sharedInstance()
        try? audio.setActive(false, options: .notifyOthersOnDeactivation)
        try? audio.setCategory(.ambient)
    }

    func stop() {
        generation += 1
        requesting = false
        finishing = false
        timeout?.cancel()
        timeout = nil
        stopMicrophone()
        recognition?.cancel()
        recognition = nil
    }

    func clear() {
        stop()
        speaker.stopSpeaking(at: .immediate)
        messages = []
        draft = ""
        problem = nil
    }
}

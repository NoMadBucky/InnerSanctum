import SwiftUI
import PencilKit
import AVFoundation

enum Sketch {
    static let width = 760.0
    static let height = 300.0
    static func summary(_ data: Data) -> String? {
        guard let drawing = try? PKDrawing(data: data), !drawing.strokes.isEmpty else { return nil }
        let bounds = drawing.bounds
        let shape = bounds.width > bounds.height * 2 ? "wide" : bounds.height > bounds.width * 2 ? "upright" : "compact"
        let count = drawing.strokes.count
        return "\(count) \(shape) \(count == 1 ? "stroke" : "strokes")"
    }
    static func stamp(_ type: Int, on data: Data) -> Data {
        var a = (try? PKDrawing(data: data)) ?? PKDrawing()
        let offset = CGFloat(a.strokes.count % 3 - 1) * 175
        let entries: [PKStrokePoint] = (0...42).map { i in
            let t = CGFloat(i) / 42
            let pos: CGPoint
            switch type {
            case 0: pos = CGPoint(x: 380 + offset + 95 * cos(2 * .pi * t), y: 150 + 95 * sin(2 * .pi * t))
            case 1: pos = CGPoint(x: 380 + offset + 95 * cos(.pi * t), y: 178 - 85 * sin(.pi * t))
            default: pos = CGPoint(x: 300 + offset + 160 * t, y: 150 + 34 * sin(2 * .pi * t))
            }
            return PKStrokePoint(location: pos, timeOffset: Double(t), size: CGSize(width: 6, height: 6),
                                 opacity: 1, force: 1, azimuth: 0, altitude: .pi / 2)
        }
        let stroke = PKStroke(ink: PKInk(.pen, color: .systemTeal),
                              path: PKStrokePath(controlPoints: entries, creationDate: Date()))
        a.strokes.append(stroke)
        return a.dataRepresentation()
    }
    static func undo(_ data: Data) -> Data {
        guard var a = try? PKDrawing(data: data), !a.strokes.isEmpty else { return Data() }
        a.strokes.removeLast()
        return a.strokes.isEmpty ? Data() : a.dataRepresentation()
    }
}

struct MarkPad: UIViewRepresentable {
    @Binding var data: Data
    let displayWidth: CGFloat
    let erasing: Bool
    func makeCoordinator() -> Handler { Handler(self) }
    func makeUIView(context: Context) -> PKCanvasView {
        let canvas = PKCanvasView()
        canvas.delegate = context.coordinator
        canvas.isOpaque = false
        canvas.backgroundColor = .clear
        canvas.drawingPolicy = .anyInput
        canvas.isScrollEnabled = false
        canvas.overrideUserInterfaceStyle = .dark
        canvas.accessibilityLabel = "Draw a sign with a finger or Apple Pencil. Shape buttons are below."
        return canvas
    }

    func updateUIView(_ canvas: PKCanvasView, context: Context) {
        let handler = context.coordinator
        handler.parent = self
        let scale = max(0.01, displayWidth / Sketch.width)
        canvas.tool = erasing ? PKEraserTool(.vector) : PKInkingTool(.pen, color: .systemTeal, width: 6 * scale)
        guard !handler.drawing, handler.stored != data || handler.scale != scale else { return }
        handler.scale = scale
        handler.stored = data
        let source = (try? PKDrawing(data: data)) ?? PKDrawing()
        handler.render = source.transformed(using: CGAffineTransform(scaleX: scale, y: scale))
        canvas.drawing = handler.render
    }

    final class Handler: NSObject, PKCanvasViewDelegate {
        var parent: MarkPad
        var scale = 1.0
        var drawing = false
        var stored = Data()
        var render = PKDrawing()
        init(_ parent: MarkPad) { self.parent = parent }
        func canvasViewDidBeginUsingTool(_ canvasView: PKCanvasView) { drawing = true }
        func canvasViewDidEndUsingTool(_ canvasView: PKCanvasView) {
            drawing = false
            canvasViewDrawingDidChange(canvasView)
        }
        func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) {
            let now = canvasView.drawing
            guard now != render else { return }
            render = now
            stored = now.strokes.isEmpty ? Data() :
                now.transformed(using: CGAffineTransform(scaleX: 1 / scale, y: 1 / scale)).dataRepresentation()
            parent.data = stored
        }
    }
}

struct SketchView: View {
    var data: Data
    var body: some View {
        if let sketch = try? PKDrawing(data: data), let summary = Sketch.summary(data) {
            Image(uiImage: sketch.image(from: CGRect(x: 0, y: 0, width: Sketch.width, height: Sketch.height), scale: 1))
                .resizable().scaledToFit().frame(maxHeight: 150)
                .accessibilityLabel(summary)
        }
    }
}

// Non-musical feedback: a short damped glass resonance with a text equivalent.
@MainActor final class Chime {
    enum Shape { case one, two, settled }
    static let shared = Chime()
    private var player: AVAudioPlayer?
    func stop() { player?.stop() }
    func play(_ shape: Shape) {
        stop()
        let sampleRate = 24000
        let samples = shape == .settled ? 26000 : 14400
        let size = UInt32(samples * 2)
        var data = Data("RIFF".utf8)
        func put<T: FixedWidthInteger>(_ value: T) {
            var val = value.littleEndian
            withUnsafeBytes(of: &val) { data.append(contentsOf: $0) }
        }
        put(size + 36)
        data.append(contentsOf: "WAVEfmt ".utf8)
        put(UInt32(16)); put(UInt16(1)); put(UInt16(1)); put(UInt32(sampleRate))
        put(UInt32(sampleRate * 2)); put(UInt16(2)); put(UInt16(16))
        data.append(contentsOf: "data".utf8); put(size)
        for index in 0..<samples {
            let t = Double(shape == .two ? index % (samples / 2) : index) / Double(sampleRate)
            let decay = shape == .two ? 23.0 : shape == .one ? 10.0 : 6.0
            let phase = 2 * Double.pi * t * (shape == .settled ? 412 : 664)
            let wave = sin(phase) + 0.29 * sin(phase * 2.624) + 0.14 * sin(phase * 4.27)
            put(Int16(3640 * wave * exp(-decay * t) * min(t * 250, 1)))
        }
        player = try? AVAudioPlayer(data: data, fileTypeHint: AVFileType.wav.rawValue)
        player?.play()
    }
}

@MainActor @Observable final class Voice {
    var active = false
    var playing = false
    var working = false
    var issue: String?
    var started = Date()
    var audio: Data?
    private var recorder: AVAudioRecorder?
    private var player: AVAudioPlayer?
    private var transcription: Task<Void, Never>?
    var transcribing: Bool { transcription != nil }
    private var generation = UUID()

    private func releaseSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        try? session.setCategory(.ambient)
    }
    func start(forDictation: Bool) async {
        guard !working, !active else { return }
        let ticket = UUID()
        generation = ticket
        working = true
        defer { if generation == ticket { working = false } }
        issue = nil
        if forDictation {
            let engines = await LocalSpeech.installed()
            guard generation == ticket, !Task.isCancelled else { return }
            guard !engines.isEmpty else {
                issue = LocalSpeech.Check.unavailable.rawValue
                return
            }
        }
        let allowed = await AVAudioApplication.requestRecordPermission()
        guard generation == ticket, !Task.isCancelled else { return }
        guard allowed else {
            issue = "Microphone access is off. You can still type, or grant access in Settings."
            return
        }
        stopPlayback()
        Chime.shared.stop()
        let session = AVAudioSession.sharedInstance()
        let url = URL.temporaryDirectory.appendingPathComponent("others-\(UUID().uuidString).m4a")
        do {
            try session.setCategory(.record, mode: .default)
            try session.setActive(true)
            let r = try AVAudioRecorder(url: url, settings: [
                AVFormatIDKey: Int(kAudioFormatMPEG4AAC), AVSampleRateKey: 24000, AVNumberOfChannelsKey: 1,
                AVEncoderBitRateKey: 48000
            ])
            guard r.prepareToRecord() else { throw CocoaError(.fileWriteUnknown) }
            try FileManager.default.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: url.path)
            guard r.record() else { throw CocoaError(.fileWriteUnknown) }
            recorder = r
            audio = nil
            started = Date()
            active = true
        } catch {
            try? FileManager.default.removeItem(at: url)
            releaseSession()
            issue = "Couldn’t start the microphone. Check the audio input or type your draft."
        }
    }
    func stop() {
        guard let r = recorder else { return }
        r.stop()
        recorder = nil
        active = false
        releaseSession()
        do { audio = try Data(contentsOf: r.url) }
        catch { issue = "The recording was interrupted. Please check it or type instead." }
        try? FileManager.default.removeItem(at: r.url)
    }
    func listen() async {
        guard let audio, !active else { return }
        do {
            let playback = try AVAudioPlayer(data: audio)
            player = playback
            playing = playback.play()
            try? await Task.sleep(for: .seconds(playback.duration + 0.1))
            if playback === player { stopPlayback() }
        } catch { issue = "Can’t play this recording." }
    }
    func stopPlayback() { player?.stop(); player = nil; playing = false }
    func end() {
        generation = UUID()
        transcription?.cancel()
        transcription = nil
        working = false
        stop()
        stopPlayback()
    }
    func transcribe(append: @escaping @MainActor (String) -> Void) {
        guard let audio, !active, !working else { return }
        let ticket = UUID()
        generation = ticket
        stopPlayback()
        working = true
        issue = nil
        transcription = Task { [weak self] in
            defer {
                if let self, generation == ticket {
                    transcription = nil
                    working = false
                }
            }
            do {
                let text = try await LocalSpeech.transcribe(audio)
                guard self?.generation == ticket, !Task.isCancelled else { return }
                append(text)
            } catch {
                guard let self, generation == ticket, !Task.isCancelled else { return }
                switch error {
                case LocalSpeech.Failure.unavailable: issue = LocalSpeech.Check.unavailable.rawValue
                case LocalSpeech.Failure.noWords: issue = "No words recognised. Try again or type."
                default: issue = "Couldn’t transcribe locally. Edit the text or try another recording."
                }
            }
        }
    }
}

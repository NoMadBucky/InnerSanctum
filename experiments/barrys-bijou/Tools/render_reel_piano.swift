// Last car to the Bijou, performed on the macOS General MIDI acoustic piano.
// Built with the animator and its cue sheet by Tools/render_opening_reel.sh.
import AVFoundation
import Foundation

func renderPiano(to url: URL) throws {
    let rate = 44100.0, beat = ReelCue.beat
    struct Event { let frame: Int; let key, velocity: UInt8 }
    var notes: [Event] = []
    func strike(_ time: Double, _ pitch: Int, _ duration: Double, _ velocity: Int) {
        notes.append(Event(frame: Int((time*rate).rounded()), key: UInt8(pitch), velocity: UInt8(velocity)))
        notes.append(Event(frame: Int(((time+duration)*rate).rounded()), key: UInt8(pitch), velocity: 0))
    }
    func chord(_ time: Double, _ pitches: [Int], _ duration: Double, _ velocity: Int) {
        for (i, key) in pitches.enumerated() { strike(time+Double(i)*0.008, key, duration, velocity) }
    }
    // Unfurl the studio credit, then tumble down the skyline in triplets.
    for (i, key) in [36,55,64,69,74,79,84].enumerated() {
        strike(0.02 + Double(i)*beat/6, key, 1.08, 48 + 4*i)
    }
    chord(2*beat, [41,56,62,65,80], 0.8, 58)
    strike(3.5*beat, 79, 0.19, 65)
    chord(ReelCue.tilt, [40,55,59], 0.78, 63)
    for (i, key) in [83,79,76,74,71,67,64,61,58].enumerated() {
        strike(ReelCue.tilt + Double(i)*beat/3, key, 0.19, 72-i*2)
    }
    // Two bars of stride as the streetcar rolls through.
    for (i, bass) in [38,43].enumerated() {
        let t = ReelCue.street + Double(i)*2*beat
        strike(t, bass, 0.32, 68)
        chord(t+beat, i == 0 ? [53,60,65] : [53,59,65], 0.22, 58)
        let tune = i == 0 ? [69,72,74] : [71,74,77]
        strike(t, tune[0], 0.29, 76)
        strike(t+0.34, tune[1], 0.25, 70)
        strike(t+0.75, tune[2], 0.18, 67)
    }
    // Five notes, five letters. A high pickup catches the glint on the crown.
    for (i, keys) in [[36,55,64,76],[60,67,79],[41,57,65,81],[42,60,69,84],[43,59,65,86]].enumerated() {
        chord(ReelCue.title + Double(i)*beat, keys, 0.36, 66 + 2*i)
    }
    strike(ReelCue.lastChord - beat/2, 83, 0.16, 73)
    chord(ReelCue.lastChord, [36,48,55,64,69,72,84,91], 0.85, 76)
    notes.sort { $0.frame < $1.frame }

    let engine = AVAudioEngine(), piano = AVAudioUnitSampler()
    let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 2)!
    engine.attach(piano)
    piano.overallGain = 8
    if #available(macOS 27, *) { try engine.connectNode(piano, to: engine.mainMixerNode, format: format) }
    else { engine.connect(piano, to: engine.mainMixerNode, format: format) }
    let bank = URL(fileURLWithPath: "/System/Library/Components/CoreAudio.component/Contents/Resources/gs_instruments.dls")
    try piano.loadSoundBankInstrument(at: bank, program: 0, bankMSB: UInt8(kAUSampler_DefaultMelodicBankMSB), bankLSB: 0)
    try engine.enableManualRenderingMode(.offline, format: format, maximumFrameCount: 1024)
    try engine.start()
    var settings = format.settings
    settings[AVLinearPCMIsNonInterleaved] = false
    let file = try AVAudioFile(forWriting: url, settings: settings)
    defer { file.close(); engine.stop() }
    let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 1024)!
    let end = Int(ReelCue.end*rate)
    var index = 0, frame = 0
    while frame < end {
        while index < notes.count && notes[index].frame == frame {
            let e = notes[index]
            if e.velocity == 0 { piano.stopNote(e.key, onChannel: 0) }
            else { piano.startNote(e.key, withVelocity: e.velocity, onChannel: 0) }
            index += 1
        }
        let next = index < notes.count ? notes[index].frame : end
        let count = min(1024, next-frame)
        guard try engine.renderOffline(AVAudioFrameCount(count), to: buffer) == .success else { fatalError("Piano render failed") }
        for i in 0..<count where end-frame-i < 11025 {
            for channel in 0..<2 { buffer.floatChannelData![channel][i] *= Float(end-frame-i)/11025 }
        }
        try file.write(from: buffer)
        frame += count
    }
}

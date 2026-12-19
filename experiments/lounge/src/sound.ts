const modemRate = 48000

// ggwave-js decodes at 48 kHz even when sampleRateInp is set. Keep the
// fractional sample position across worklet frames, including at 44.1 kHz.
function inputConverter(rate: number) {
  let previous = 0
  let phase = rate
  return (frame: Float32Array) => {
    if (rate === modemRate) return frame
    const output = new Float32Array(Math.ceil(frame.length * modemRate / rate))
    let count = 0
    for (const sample of frame) {
      while (phase <= modemRate) {
        output[count++] = previous + (sample - previous) * phase / modemRate
        phase += rate
      }
      phase -= modemRate
      previous = sample
    }
    return output.subarray(0, count)
  }
}

export async function modem(rate = modemRate) {
  const { GGWave, getDefaultParameters, ProtocolId } = await import('ggwave-js')
  const codec = new GGWave(getDefaultParameters())
  const convert = inputConverter(rate)
  return {
    encode(packet: Uint8Array, high = false) {
      const protocol = high ? ProtocolId.GGWAVE_PROTOCOL_ULTRASOUND_FAST : ProtocolId.GGWAVE_PROTOCOL_AUDIBLE_FAST
      const samples = codec.initTx(packet, protocol, 15) && codec.encode()
      if (!samples) throw new Error('Couldn’t encode this message.')
      return samples
    },
    decode(frame: Float32Array) {
      codec.decode(convert(frame))
      return codec.rxTakeData()
    },
  }
}

// A 20-byte discovery packet lasts ~2.09 s. Fixed four-second repeats
// would leave too little room to hear a whole reply between our own bursts.
// Stagger the first send as well as subsequent gaps for two simultaneous taps.
export function signalTimes(duplex: boolean, seconds: number) {
  const times = []
  let at = duplex ? Math.random() * 4.5 : 0
  while (at + 2.2 <= seconds) {
    times.push(at)
    at += duplex ? 5.5 + Math.random() * 4 : 4
  }
  return times
}

export async function transmit(audio: AudioContext, signal: AbortSignal, packet: Uint8Array,
  high = false, times = [0]) {
  const radio = await modem()
  if (signal.aborted) return
  const pcm = radio.encode(packet, high)
  const buffer = audio.createBuffer(1, pcm.length, modemRate)
  buffer.getChannelData(0).set(pcm)
  const at = audio.currentTime + .05
  const sources = times.map(offset => {
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.connect(audio.destination)
    source.start(at + offset)
    return source
  })
  if (!sources.length) return
  await new Promise<void>(resolve => {
    signal.addEventListener('abort', () => resolve(), { once: true })
    sources.at(-1)!.onended = () => resolve()
  })
}

export async function listen(audio: AudioContext, signal: AbortSignal, receive: (packet: Uint8Array) => void) {
  const radio = await modem(audio.sampleRate)
  if (signal.aborted) return
  await microphone(audio, signal, frame => {
    const packet = radio.decode(frame)
    if (packet) receive(packet)
  })
}

export async function microphone(audio: AudioContext, signal: AbortSignal,
  receive: (frame: Float32Array) => void, voice = false) {
  await audio.resume()
  await audio.audioWorklet.addModule('/mic.js')
  signal.throwIfAborted()
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: voice, autoGainControl: voice, noiseSuppression: voice, channelCount: 1 },
  })
  const stop = () => stream.getTracks().forEach(t => t.stop())
  if (signal.aborted) return stop()
  signal.addEventListener('abort', stop, { once: true })
  const node = new AudioWorkletNode(audio, 'microphone')
  signal.addEventListener('abort', () => node.port.close(), { once: true })
  node.port.onmessage = e => { if (!signal.aborted) receive(e.data) }
  audio.createMediaStreamSource(stream).connect(node).connect(audio.destination)
}

export function chime(audio: AudioContext, notes: number[], step = .16) {
  notes.forEach((hz, i) => {
    const at = audio.currentTime + i * step
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.value = hz
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(.18, at + .012)
    gain.gain.exponentialRampToValueAtTime(.055, at + step * .88)
    gain.gain.exponentialRampToValueAtTime(.0001, at + step * 1.45)
    osc.connect(gain).connect(audio.destination)
    osc.start(at)
    osc.stop(at + step * 1.5)
  })
}

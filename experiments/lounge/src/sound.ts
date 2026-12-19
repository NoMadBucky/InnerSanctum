import { GGWave, getDefaultParameters, ProtocolId } from 'ggwave-js'

const modemRate = 48000
export class AudioProblem extends Error {}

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

// Load the codec with the controls. A tap should never have to fetch a
// second JS bundle before starting playback or asking for the microphone.
export function modem(rate = modemRate) {
  const codec = new GGWave(getDefaultParameters())
  const convert = inputConverter(rate)
  return {
    encode(packet: Uint8Array, high = false) {
      const protocol = high ? ProtocolId.GGWAVE_PROTOCOL_ULTRASOUND_FAST : ProtocolId.GGWAVE_PROTOCOL_AUDIBLE_FAST
      const samples = codec.initTx(packet, protocol, 15) && codec.encode()
      if (!samples) throw new AudioProblem('Couldn’t encode this sound. Try again.')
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
  if (signal.aborted) return
  const pcm = modem().encode(packet, high)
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
  const radio = modem(audio.sampleRate)
  if (signal.aborted) return
  await microphone(audio, signal, frame => {
    const packet = radio.decode(frame)
    if (packet) receive(packet)
  })
}

export async function microphone(audio: AudioContext, signal: AbortSignal, receive: (frame: Float32Array) => void) {
  if (signal.aborted) return
  if (!navigator.mediaDevices?.getUserMedia || !audio.audioWorklet || !window.AudioWorkletNode) {
    throw new AudioProblem('Microphone input is unavailable. Open the HTTPS page directly in Safari or Chrome.')
  }
  // Permission prompts cannot be cancelled. Settle the caller immediately
  // on Stop, but still release any stream granted afterwards.
  let problem = 'No microphone input. Allow access when prompted, check your microphone and try again.'
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => fail(new AudioProblem(problem)), 12_000)
    function cleanup() {
      clearTimeout(timer)
      signal.removeEventListener('abort', ready)
    }
    function ready() { cleanup(); resolve() }
    function fail(error: unknown) { cleanup(); reject(error) }
    signal.addEventListener('abort', ready)
    async function connect() {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: false, channelCount: 1 },
      })
      const stop = () => stream.getTracks().forEach(t => t.stop())
      if (signal.aborted) return stop()
      signal.addEventListener('abort', stop, { once: true })
      problem = 'Couldn’t load the microphone processor. Check your connection and reload this page.'
      try {
        await audio.audioWorklet.addModule('/mic.js')
      } catch { throw new AudioProblem(problem) }
      if (signal.aborted) return
      problem = 'No audio received. Check your microphone and try again.'
      const node = new AudioWorkletNode(audio, 'microphone')
      signal.addEventListener('abort', () => node.port.close(), { once: true })
      node.onprocessorerror = () => fail(new AudioProblem('Microphone processing failed. Reload this page and try again.'))
      // Don't report "listening" until the processor delivers its first frame.
      const frame = (e: MessageEvent<Float32Array>) => { if (!signal.aborted) receive(e.data) }
      node.port.onmessage = e => {
        node.port.onmessage = frame
        ready()
        frame(e)
      }
      audio.createMediaStreamSource(stream).connect(node).connect(audio.destination)
    }
    void connect().catch(fail)
  })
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

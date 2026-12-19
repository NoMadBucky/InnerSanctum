declare module 'ggwave-js' {
  export const ProtocolId: { GGWAVE_PROTOCOL_AUDIBLE_FAST: number; GGWAVE_PROTOCOL_ULTRASOUND_FAST: number }
  export function getDefaultParameters(): { sampleRate: number }
  export class GGWave {
    constructor(parameters: ReturnType<typeof getDefaultParameters>)
    initTx(data: Uint8Array, protocol: number, volume: number): boolean
    encode(): Float32Array | null
    decode(samples: Float32Array): boolean
    rxTakeData(): Uint8Array | null
  }
}

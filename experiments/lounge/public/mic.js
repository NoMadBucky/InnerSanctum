// Batch the microphone's short render quanta into 1024-sample frames.
class Microphone extends AudioWorkletProcessor {
  frame = new Float32Array(1024)
  index = 0
  process(inputs) {
    const input = inputs[0]?.[0]
    if (input) for (const sample of input) {
      this.frame[this.index++] = sample
      if (this.index === this.frame.length) {
        this.port.postMessage(this.frame)
        this.index = 0
      }
    }
    return true
  }
}
registerProcessor('microphone', Microphone)

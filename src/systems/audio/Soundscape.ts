// Gesture-started synthesis keeps the test scene self-contained.
export class Soundscape {
  private ctx?: AudioContext
  private volume?: GainNode
  private motor?: OscillatorNode
  private noise?: AudioBufferSourceNode
  async enable() {
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext())
      this.volume = ctx.createGain()
      this.volume.gain.value = 0.12
      this.volume.connect(ctx.destination)
      this.motor = ctx.createOscillator()
      this.motor.type = 'triangle'
      this.motor.frequency.value = 39
      const engine = ctx.createGain()
      engine.gain.value = 0.24
      this.motor.connect(engine).connect(this.volume)
      this.motor.start()
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      const wind = ctx.createBiquadFilter()
      wind.type = 'lowpass'
      wind.frequency.value = 620
      this.noise = ctx.createBufferSource()
      this.noise.buffer = buffer
      this.noise.loop = true
      this.noise.connect(wind).connect(this.volume)
      this.noise.start()
    }
    await this.ctx.resume()
  }
  update(speed: number, audible: boolean) {
    if (!this.ctx || !this.volume || !this.motor) return
    this.volume.gain.setTargetAtTime(audible ? 0.12 : 0, this.ctx.currentTime, 0.06)
    this.motor.frequency.setTargetAtTime(38 + Math.abs(speed) * 2.9, this.ctx.currentTime, 0.12)
  }
  dispose() {
    this.motor?.stop()
    this.noise?.stop()
    void this.ctx?.close()
  }
}

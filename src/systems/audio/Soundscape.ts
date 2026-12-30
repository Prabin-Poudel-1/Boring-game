import type { SurfaceKind } from '../../engine/vehicle/types'

export interface AudioSample {
  speed: number
  rpm?: number
  throttle?: number
  slip?: number
  surface?: SurfaceKind
  absActive?: boolean
}

export class Soundscape {
  private ctx?: AudioContext
  private volume?: GainNode
  private motor?: OscillatorNode
  private motorHarmonic?: OscillatorNode
  private motorGain?: GainNode
  private wind?: BiquadFilterNode
  private windGain?: GainNode
  private scrubFilter?: BiquadFilterNode
  private scrubGain?: GainNode
  private noise?: AudioBufferSourceNode
  private scrubNoise?: AudioBufferSourceNode

  async enable() {
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext())
      this.volume = ctx.createGain()
      this.volume.gain.value = 0.14
      this.volume.connect(ctx.destination)

      this.motor = ctx.createOscillator()
      this.motor.type = 'sawtooth'
      this.motor.frequency.value = 34
      this.motorHarmonic = ctx.createOscillator()
      this.motorHarmonic.type = 'triangle'
      this.motorHarmonic.frequency.value = 68
      const motorFilter = ctx.createBiquadFilter()
      motorFilter.type = 'lowpass'
      motorFilter.frequency.value = 260
      this.motorGain = ctx.createGain()
      this.motorGain.gain.value = 0.16
      this.motor.connect(motorFilter)
      this.motorHarmonic.connect(motorFilter)
      motorFilter.connect(this.motorGain).connect(this.volume)
      this.motor.start()
      this.motorHarmonic.start()

      const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

      this.wind = ctx.createBiquadFilter()
      this.wind.type = 'lowpass'
      this.wind.frequency.value = 540
      this.windGain = ctx.createGain()
      this.windGain.gain.value = 0.22
      this.noise = ctx.createBufferSource()
      this.noise.buffer = buffer
      this.noise.loop = true
      this.noise.connect(this.wind).connect(this.windGain).connect(this.volume)
      this.noise.start()

      this.scrubFilter = ctx.createBiquadFilter()
      this.scrubFilter.type = 'bandpass'
      this.scrubFilter.frequency.value = 720
      this.scrubFilter.Q.value = 1.4
      this.scrubGain = ctx.createGain()
      this.scrubGain.gain.value = 0
      this.scrubNoise = ctx.createBufferSource()
      this.scrubNoise.buffer = buffer
      this.scrubNoise.loop = true
      this.scrubNoise.connect(this.scrubFilter).connect(this.scrubGain).connect(this.volume)
      this.scrubNoise.start()
    }
    await this.ctx.resume()
    return this.ctx
  }

  update(sample: number | AudioSample, audible: boolean) {
    if (!this.ctx || !this.volume || !this.motor) return
    const speed = typeof sample === 'number' ? sample : sample.speed
    const rpm = typeof sample === 'number' ? 850 + Math.abs(speed) * 140 : (sample.rpm ?? 850)
    const throttle = typeof sample === 'number' ? 0.3 : (sample.throttle ?? 0)
    const slip = typeof sample === 'number' ? 0 : (sample.slip ?? 0)
    const surface = typeof sample === 'number' ? 'asphalt' : (sample.surface ?? 'asphalt')
    const absActive = typeof sample === 'number' ? false : Boolean(sample.absActive)
    const now = this.ctx.currentTime

    this.volume.gain.setTargetAtTime(audible ? 0.14 : 0, now, 0.06)
    const fundamental = 26 + rpm * 0.022
    this.motor.frequency.setTargetAtTime(fundamental, now, 0.08)
    this.motorHarmonic?.frequency.setTargetAtTime(fundamental * 2.02, now, 0.08)
    this.motorGain?.gain.setTargetAtTime(0.11 + throttle * 0.16, now, 0.09)

    const speedAbs = Math.abs(speed)
    this.wind?.frequency.setTargetAtTime(420 + speedAbs * 36, now, 0.15)
    this.windGain?.gain.setTargetAtTime(0.1 + Math.min(0.32, speedAbs * 0.012), now, 0.15)

    const loose = surface === 'gravel' || surface === 'dirt' || surface === 'rock'
    const scrubFreq = absActive ? 1150 : loose ? 420 : 1480
    const scrubLevel =
      Math.min(1, slip * 1.15) * Math.min(1, speedAbs / 6) * (loose ? 0.28 : 0.16) +
      (loose ? Math.min(0.14, speedAbs * 0.008) : 0)
    this.scrubFilter?.frequency.setTargetAtTime(scrubFreq, now, 0.06)
    this.scrubGain?.gain.setTargetAtTime(scrubLevel, now, 0.06)
  }

  dispose() {
    this.motor?.stop()
    this.motorHarmonic?.stop()
    this.noise?.stop()
    this.scrubNoise?.stop()
    void this.ctx?.close()
  }
}

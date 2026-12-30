import type { Line, Voice } from '../../gameplay/characters/lines'
import { voiceCues } from './voiceCues'

// One audio sprite shared by all residents. Only a sound opt-in triggers a
// download. Short cues share the engine's unlocked context on phones.
export class ResidentSpeech {
  private loading?: Promise<AudioBuffer>
  private context?: AudioContext
  private buffer?: AudioBuffer
  private current?: { source: AudioBufferSourceNode; gain: GainNode }
  private pending?: { line: Line; voice: Voice; at: number }
  private generation = 0

  async enable(ctx: AudioContext, status: (value: string) => void, greet: () => void) {
    this.context = ctx
    const generation = ++this.generation
    status('Loading Nepali voices…')
    try {
      this.loading ??= fetch('/audio/roadside-ne-2.mp3').then(async response => {
        if (!response.ok) throw new Error('Dialogue unavailable')
        return ctx.decodeAudioData(await response.arrayBuffer())
      }).catch(error => {
        this.loading = undefined
        throw error
      })
      const buffer = await this.loading
      if (this.generation !== generation) return
      this.buffer = buffer
      status('Nepali · Male and female voices')
      const queued = this.pending
      this.pending = undefined
      if (queued && ctx.currentTime - queued.at < 1) this.play(queued.line, queued.voice)
      else greet()
    } catch {
      if (this.generation === generation) {
        this.pending = undefined
        this.context = undefined
        status('Voices unavailable · Captions only')
      }
    }
  }

  play(line: Line, voice: Voice) {
    const ctx = this.context
    if (!ctx) return
    this.stop()
    if (!this.buffer) {
      this.pending = { line, voice, at: ctx.currentTime }
      return
    }
    const [offset, duration] = voiceCues[voice][line.id]
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = this.buffer
    gain.gain.value = 0.78
    source.connect(gain).connect(ctx.destination)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      if (this.current?.source === source) this.current = undefined
    }
    this.current = { source, gain }
    source.start(ctx.currentTime, offset, duration)
  }

  stop() {
    this.pending = undefined
    if (!this.current || !this.context) return
    const { source, gain } = this.current
    this.current = undefined
    const now = this.context.currentTime
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + 0.025)
    source.stop(now + 0.025)
  }

  dispose() {
    this.stop()
    this.generation++
    this.context = undefined
    this.buffer = undefined
  }
}

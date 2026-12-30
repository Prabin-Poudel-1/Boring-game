import type { Line } from '../../gameplay/characters/lines'

type Engine = Pick<SpeechSynthesis, 'getVoices' | 'speak' | 'cancel' | 'addEventListener' | 'removeEventListener'>

export function selectVoice(voices: SpeechSynthesisVoice[]) {
  // Language takes precedence over locality. Never fall back to an English
  // reader for Devanagari when a device doesn't expose a suitable voice.
  for (const language of ['ne', 'hi']) {
    const matches = voices.filter(v => v.lang.toLowerCase().split(/[-_]/)[0] === language)
    if (matches.length) return matches.find(v => v.localService) ?? matches[0]
  }
}

export class ResidentSpeech {
  private engine?: Engine
  private voice?: SpeechSynthesisVoice
  private current?: SpeechSynthesisUtterance
  private onReady?: () => void
  private status?: (message: string) => void

  // Some browsers enumerate system voices asynchronously on the first read.
  // Warm that list during loading without starting any audio.
  prepare() {
    try {
      window.speechSynthesis?.getVoices()
    } catch {
      // Optional speech support must never block renderer startup.
    }
  }

  enable(status: (message: string) => void, onReady: () => void) {
    this.onReady = onReady
    this.status = status
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      status('This browser supports captions only.')
      return
    }
    if (!this.engine) {
      this.engine = window.speechSynthesis
      this.engine.addEventListener('voiceschanged', this.refresh)
    }
    this.refresh()
  }

  private refresh = () => {
    if (!this.engine) return
    this.voice = selectVoice(this.engine.getVoices())
    if (!this.voice) {
      this.status?.('No compatible voice found. Enable a Nepali system voice for spoken dialogue.')
      return
    }
    this.status?.(/^ne/i.test(this.voice.lang) ? 'Nepali voice' :
      'Nepali dialogue read by a Hindi voice. No Nepali voice was found on this device.')
    // Choose a new on-screen speaker when ready, even after a slow first
    // enumeration. Never play a queued line from a resident left behind.
    this.onReady?.()
    this.onReady = undefined
  }

  play(line: Line) {
    if (!this.engine || !this.voice) return
    this.stop()
    const speech = new SpeechSynthesisUtterance(line.spoken)
    speech.voice = this.voice
    speech.lang = this.voice.lang
    speech.volume = 0.92
    speech.pitch = line.id === 'driver' ? 1.12 : 1
    speech.rate = line.id === 'slow' ? 1.03 : 0.94
    speech.onend = () => {
      if (this.current === speech) this.current = undefined
    }
    speech.onerror = () => {
      if (this.current !== speech) return
      this.current = undefined
      this.status?.('Voice playback failed. Check your system speech settings.')
    }
    this.current = speech
    try {
      this.engine.speak(speech)
    } catch {
      this.current = undefined
      this.status?.('Voice playback is unavailable in this browser.')
    }
  }

  stop() {
    if (!this.current) return
    this.current = undefined
    this.engine?.cancel()
  }

  dispose() {
    this.stop()
    this.engine?.removeEventListener('voiceschanged', this.refresh)
    this.engine = undefined
    this.voice = undefined
    this.onReady = undefined
    this.status = undefined
  }
}

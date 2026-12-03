import type { Quality } from '../../state/game'
export class FrameMonitor {
  ms = 0
  fps = 0
  private samples = 0
  private elapsed = 0
  private stable = 0
  private adaptive = 1.25
  reset() {
    this.samples = this.elapsed = this.stable = 0
  }
  sample(dt: number) {
    this.elapsed += dt
    this.samples++
    if (this.elapsed < 0.45) return false
    this.ms = (1000 * this.elapsed) / this.samples
    this.fps = 1000 / this.ms
    this.stable += this.elapsed
    if (this.stable > 3) {
      if (this.ms > 21) this.adaptive = Math.max(0.65, this.adaptive - 0.12)
      if (this.ms < 17.6) this.adaptive = Math.min(1.75, this.adaptive + 0.06)
      this.stable = 0
    }
    this.samples = this.elapsed = 0
    return true
  }
  pixelRatio(quality: Quality) {
    const cap = { Adaptive: this.adaptive, High: 1.75, Balanced: 1.15, Low: 0.75 }[quality]
    return Math.min(devicePixelRatio || 1, cap)
  }
}

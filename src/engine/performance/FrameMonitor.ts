import { touchDevice } from '../../config/device'
import type { Quality } from '../../state/game'
export class FrameMonitor {
  ms = 0
  fps = 0
  private samples = 0
  private elapsed = 0
  private stable = 0
  private steadyFrames = 0
  private adaptive = touchDevice ? 1.1 : 1.25
  reset() {
    this.samples = this.elapsed = this.stable = this.steadyFrames = 0
  }
  sample(dt: number) {
    // Battery-saving browsers can cap requestAnimationFrame at 30 Hz even
    // on a blank page. Preserve detail while cadence is steady, and still
    // reduce resolution when frames start missing that budget.
    this.steadyFrames = dt >= 0.032 && dt <= 0.0347 ? this.steadyFrames + 1 : 0
    this.elapsed += dt
    this.samples++
    if (this.elapsed < 0.45) return false
    this.ms = (1000 * this.elapsed) / this.samples
    this.fps = 1000 / this.ms
    this.stable += this.elapsed
    if (this.stable > (touchDevice && this.ms > 23 ? 1.25 : 3)) {
      if (touchDevice && this.steadyFrames >= 30) {
        this.adaptive = Math.max(this.adaptive, Math.min(1.1, this.adaptive + 0.06))
      } else if (this.ms > 21) this.adaptive = Math.max(0.65, this.adaptive - 0.12)
      if (this.ms < 17.6) this.adaptive = Math.min(touchDevice ? 1.55 : 1.75, this.adaptive + 0.06)
      this.stable = 0
    }
    this.samples = this.elapsed = 0
    return true
  }
  pixelRatio(quality: Quality) {
    const cap = { Adaptive: this.adaptive, High: 1.75, Balanced: 1.15, Low: 0.75 }[quality]
    // Bound the framebuffer on high-density tablets, even after rotation.
    const budget = touchDevice && quality === 'Adaptive'
      ? Math.sqrt(1_100_000 / Math.max(1, window.innerWidth * window.innerHeight))
      : Infinity
    return Math.min(devicePixelRatio || 1, cap, budget)
  }
}

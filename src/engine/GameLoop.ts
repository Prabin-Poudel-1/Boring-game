import { FIXED_STEP, MAX_STEPS } from '../config/simulation'
export class GameLoop {
  private id = 0
  private previous = 0
  private accumulator = 0
  constructor(
    private step: () => void,
    private draw: (dt: number, alpha: number, wallDt: number) => void,
  ) {}
  start() {
    if (this.id || document.hidden) return
    this.previous = performance.now()
    this.accumulator = 0
    this.id = requestAnimationFrame(this.tick)
  }
  stop() {
    cancelAnimationFrame(this.id)
    this.id = this.accumulator = 0
  }
  private tick = (now: number) => {
    const wallDt = Math.max(0, (now - this.previous) / 1000)
    const dt = Math.min(wallDt, FIXED_STEP * MAX_STEPS)
    this.previous = now
    this.accumulator += dt
    while (this.accumulator >= FIXED_STEP) {
      this.step()
      this.accumulator -= FIXED_STEP
    }
    this.draw(dt, this.accumulator / FIXED_STEP, wallDt)
    this.id = requestAnimationFrame(this.tick)
  }
}

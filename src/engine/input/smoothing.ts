export interface SmoothedDriveInput {
  forward: number
  steer: number
  brake: number
  handbrake: boolean
  boost: boolean
}

function moveToward(current: number, target: number, rate: number, dt: number): number {
  const step = rate * dt
  if (Math.abs(target - current) <= step) return target
  return current + Math.sign(target - current) * step
}

export class InputSmoother {
  private forward = 0
  private steer = 0
  private brake = 0

  step(
    raw: { forward: number; steer: number; brake: boolean; handbrake?: boolean; boost: boolean },
    dt: number,
  ): SmoothedDriveInput {
    const fwdRate = Math.abs(raw.forward) > Math.abs(this.forward) ? 6.5 : 9.0
    const steerRate = Math.abs(raw.steer) > Math.abs(this.steer) ? 7.5 : 11.0
    const brakeTarget = raw.brake ? 1 : 0
    const brakeRate = brakeTarget > this.brake ? 10.5 : 12.0
    this.forward = moveToward(this.forward, Math.max(-1, Math.min(1, raw.forward)), fwdRate, dt)
    this.steer = moveToward(this.steer, Math.max(-1, Math.min(1, raw.steer)), steerRate, dt)
    this.brake = moveToward(this.brake, brakeTarget, brakeRate, dt)
    return {
      forward: this.forward,
      steer: this.steer,
      brake: this.brake,
      handbrake: Boolean(raw.handbrake),
      boost: raw.boost,
    }
  }

  reset() {
    this.forward = 0
    this.steer = 0
    this.brake = 0
  }
}

import { Vector3, type Camera } from 'three'
import type { GroundPoint } from '../../world/region'
import { greetings, warnings, type Line } from './lines'

export interface Speaker extends GroundPoint { id: number }

// Keep one speaker for the full line, then let a different local speak.
// Faster drivers hear a warning from farther ahead to give time to read.
export class Chatter {
  private readonly projected = new Vector3()
  private active = -1
  private previous = -1
  private nextGreeting = 0
  private nextWarning = 0
  private until = 0
  private next = 0.55
  private lastWarning = -Infinity
  private time = 0
  private readonly lastSpoke = new Map<number,number>()
  left = 0
  top = 0
  line: Line = greetings[0]
  sequence = 0
  get text() { return this.line.caption }

  // A player who unmutes after reading silent captions should hear a
  // complete greeting from a visible speaker on the next driving frame.
  greetOnEnable() {
    this.active = this.previous = -1
    this.lastSpoke.clear()
    this.next = this.time
    this.until = this.lastWarning = -Infinity
    this.nextGreeting = this.nextWarning = 0
  }

  update(dt:number, speakers: Speaker[], camera: Camera, vehicle: GroundPoint, speed: number, free: boolean) {
    this.time += dt
    const fast = Math.abs(speed) > 9
    const warning = fast && this.time-this.lastWarning > 12
    if (this.time >= this.until || free) this.active = -1
    if (free) return false
    if (this.active === -1) {
      if (fast && (!warning || this.time < this.until + 0.5)) return false
      if (!fast && this.time < this.next) return false
    }
    let best = Infinity, chosen = -1
    for (const s of speakers) {
      if (s.id < 0) continue
      const talking = this.active === s.id
      if (!talking && this.active !== -1) continue
      if (!talking && this.time-(this.lastSpoke.get(s.id) ?? -Infinity) < 32) continue
      const distance = Math.hypot(s.x-vehicle.x,s.z-vehicle.z)
      if (distance > (talking ? 44 : warning ? 35 : 16) || Math.abs(s.y-vehicle.y)>7) continue
      const p = this.projected.set(s.x,s.y,s.z).project(camera)
      if (p.z < -1 || p.z > 1 || Math.abs(p.x)>0.92 || p.y < -0.52 || p.y > 0.56) continue
      const score = distance + (s.id === this.previous ? 8 : 0)
      if (score >= best) continue
      best = score
      chosen = s.id
      this.left = 50*(1+p.x)
      this.top = 50*(1-p.y)
    }
    if (chosen === -1) {
      this.active = -1
      return false
    }
    if (this.active === -1) {
      this.line = warning ? warnings[this.nextWarning++ % warnings.length] :
        greetings[this.nextGreeting++ % greetings.length]
      this.sequence++
      if (warning) this.lastWarning = this.time
      this.active = this.previous = chosen
      this.lastSpoke.set(chosen,this.time)
      this.until = this.time + 3.15
      this.next = this.time + 8
    }
    return true
  }
}

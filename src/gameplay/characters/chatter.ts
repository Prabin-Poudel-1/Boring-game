import { Vector3, type Camera } from 'three'
import type { GroundPoint } from '../../world/region'
import { greetings, lift, warnings, type Line, type Voice } from './lines'

export interface Speaker extends GroundPoint { id: number; rider?: Voice }

// Keep one speaker for the full line, then let a different local speak.
// Faster drivers hear a warning from farther ahead to give time to read.
export class Chatter {
  private readonly projected = new Vector3()
  private active = -1
  private previous = -1
  private nextGreeting = 0
  private nextWarning = 0
  private cabinUntil = 0
  private until = 0
  private next = 0.55
  private lastWarning = -Infinity
  private time = 0
  private readonly lastSpoke = new Map<number,number>()
  left = 0
  top = 0
  voice: Voice = 'woman'
  line: Line = greetings[0]
  sequence = 0
  get text() { return this.line.caption }

  // A player who unmutes after reading silent captions should hear a
  // complete greeting from a visible speaker on the next driving frame.
  greetOnEnable() {
    if (this.time < this.cabinUntil) return
    this.active = this.previous = -1
    this.lastSpoke.clear()
    this.next = this.time
    this.until = this.lastWarning = -Infinity
    this.nextGreeting = this.nextWarning = 0
  }

  passenger(line: Line, voice: Voice) {
    this.active = -1
    this.sequence++
    this.line = line
    this.voice = voice
    this.left = 50
    this.top = 39
    this.cabinUntil = this.until = this.time + 3
    this.next = this.until + 2
  }

  reset() {
    this.active = -1
    this.cabinUntil = 0
    this.next = this.time + 0.45
  }

  update(dt:number, speakers: Speaker[], camera: Camera, vehicle: GroundPoint, speed: number, free: boolean) {
    this.time += dt
    if (this.time < this.cabinUntil) return !free
    const fast = Math.abs(speed) > 9
    const warning = fast && this.time-this.lastWarning > 12
    if (this.time >= this.until || free) this.active = -1
    if (free) return false
    if (this.active === -1) {
      if (fast && (!warning || this.time < this.until + 0.5)) return false
      if (!fast && this.time < this.next) return false
    }
    let best = Infinity, chosen = -1
    let rider: Voice | undefined
    for (const s of speakers) {
      if (s.id < 0) continue
      const talking = this.active === s.id
      if (!talking && this.active !== -1) continue
      if (!talking && this.time-(this.lastSpoke.get(s.id) ?? -Infinity) < 32) continue
      const distance = Math.hypot(s.x-vehicle.x,s.z-vehicle.z)
      if (distance > (talking ? 44 : warning ? 35 : 16) || Math.abs(s.y-vehicle.y)>7) continue
      const p = this.projected.set(s.x,s.y,s.z).project(camera)
      if (p.z < -1 || p.z > 1 || Math.abs(p.x)>0.92 || p.y < -0.52 || p.y > 0.56) continue
      // Let the waiting passenger make the second call at a pickup.
      const priority = s.rider && !fast ? (this.nextGreeting > 0 ? -20 : 10) : 0
      const score = distance + (s.id === this.previous ? 8 : 0) + priority
      if (score >= best) continue
      best = score
      chosen = s.id
      rider = s.rider
      this.left = 50*(1+p.x)
      this.top = 50*(1-p.y)
    }
    if (chosen === -1) {
      this.active = -1
      return false
    }
    if (this.active === -1) {
      this.voice = rider ?? (chosen % 2 === 0 ? 'man' : 'woman')
      this.line = warning ? warnings[this.nextWarning++ % warnings.length] :
        rider ? lift : greetings[this.nextGreeting++ % greetings.length]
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

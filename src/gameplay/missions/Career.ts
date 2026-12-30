import { stops, type StopId } from '../activities/stops'
import { solved, type Attempt } from '../activities/challenges'
import { FIXED_STEP } from '../../config/simulation'
import {
  atPlatform, nearbyRide, destination, jobFor, jobs, HOLD_SECONDS, STOP_RADIUS, STOP_SPEED,
  type Assignment, type JobId,
} from './routes'
import type { GroundPoint } from '../../world/region'

export interface Progress {
  cash: number
  fuel: number
  damage: number
  tank: boolean
  stamps: StopId[]
  completed: number
  active: Assignment | null
}

export function initialProgress(): Progress {
  return { cash: 300, fuel: 5, damage: 0, tank: false, stamps: [], completed: 0, active: null }
}

export function capacity(progress: Progress) {
  return progress.tank ? 8 : 5
}

export function validateProgress(value: Progress): Progress {
  if (!value || typeof value.tank !== 'boolean' ||
      !Number.isSafeInteger(value.cash) || value.cash < 0 ||
      !Number.isInteger(value.completed) || value.completed < 0 || value.completed > jobs.length ||
      !Number.isFinite(value.fuel) || value.fuel < 0 || value.fuel > capacity(value) ||
      !Number.isFinite(value.damage) || value.damage < 0 || value.damage > 100)
    throw new Error('Invalid career')
  const { cash, fuel, damage, tank, completed, active, stamps } = value
  if (!Array.isArray(stamps) || new Set(stamps).size !== stamps.length ||
      stamps.some(id => !stops.some(stop => stop.id === id))) throw new Error('Invalid stamps')
  if (active !== null) {
    const job = active && jobFor(active.id)
    if (!job || (job.kind !== 'Passenger' && jobs.indexOf(job) > completed) || !Number.isInteger(active.stage) ||
        active.stage < 0 || active.stage >= job.stops.length) throw new Error('Invalid job')
  }
  return { stamps: [...stamps], cash, fuel, damage, tank, completed, active: active && { id: active.id, stage: active.stage } }
}

export function engineOutput(damage: number) {
  return 1 - damage * 0.006
}

// A field repair spends up to Rs 100, always at the full repair rate.
const repairRate = 4
export function prices(p: Progress) {
  const repair = Math.ceil(p.damage * repairRate)
  return {
    fuel: Math.round((capacity(p) - p.fuel) * 80),
    repair,
    patch: Math.min(100, p.cash, repair),
    tank: 650,
  }
}

export type Command = JobId | 'cancel' | 'fuel' | 'repair' | 'patch' | 'tank' | 'reserve'

export class Career {
  private progress = initialProgress()
  private dwell = 0
  private impactCooldown = 0
  message = ''

  get assignment() {
    return this.progress.active
  }

  get waypoint() {
    const active = this.progress.active
    return active ? destination(active) : undefined
  }

  get power() {
    const p = this.progress
    return p.fuel > 0 ? engineOutput(p.damage) : 0
  }

  snapshot(): Progress {
    const p = this.progress
    return { ...p, stamps: [...p.stamps], active: p.active && { ...p.active } }
  }

  restore(progress: Progress) {
    this.progress = validateProgress(progress)
    this.resetMotion()
    this.message = ''
  }

  resetMotion() {
    this.dwell = 0
    this.impactCooldown = 0
  }

  finishStop(id: StopId, attempt: Attempt) {
    const site = stops.find(stop => stop.id === id)
    if (!site || !solved(site, attempt)) return
    const p = this.progress
    if (p.stamps.includes(id)) return 0
    p.stamps.push(id)
    p.cash += site.reward
    this.message = site.name + ' · +Rs ' + site.reward
    return site.reward
  }

  command(command: Command) {
    const p = this.progress
    const job = jobFor(command)
    if (job) {
      if (p.active || (job.kind !== 'Passenger' && jobs.indexOf(job) > p.completed)) return false
      p.active = { id: job.id, stage: 0 }
      this.message = ''
      this.dwell = 0
    } else if (command === 'cancel') {
      if (!p.active) return false
      p.active = null
      this.message = 'Job cancelled'
      this.dwell = 0
    } else if (command === 'reserve') {
      if (p.fuel > 0) return false
      p.fuel = 1
      this.message = 'Emergency fuel added'
    } else if (command === 'fuel' || command === 'repair' || command === 'patch' || command === 'tank') {
      const cost = prices(p)[command]
      if (!cost || cost > p.cash || (command === 'tank' && p.tank)) return false
      p.cash -= cost
      if (command === 'tank') p.tank = true
      if (command === 'fuel') p.fuel = capacity(p)
      if (command === 'repair' || command === 'patch') {
        p.damage = Math.max(0, p.damage - cost / repairRate)
        this.message = (p.damage ? 'Field repair' : 'Fully repaired') + ' · Paid Rs ' + cost
        return true
      }
      this.message = 'Service complete'
    } else return false
    return true
  }

  // Both keyboard and touch use this authoritative position check. Only a
  // stopped, occupied trip at its own destination can issue a fare.
  passenger(position: GroundPoint, speed: number) {
    const p = this.progress
    const ride = nearbyRide(position, p.active)
    const stage = p.active?.stage ?? 0
    if (!ride || !Number.isFinite(speed) || Math.abs(speed) > STOP_SPEED ||
        !atPlatform(position, ride.stops[stage])) return
    this.dwell = 0
    if (stage === 0) {
      p.active = { id: ride.id, stage: 1 }
      this.message = ride.passenger + ' on board'
      return { ride, boarded: true }
    }
    p.active = null
    p.cash += ride.reward
    this.message = ride.passenger + ' paid Rs ' + ride.reward
    return { ride, boarded: false }
  }

  // Only called for live driving. Distances are metres and velocities are m/s.
  tick(position: GroundPoint, speed: number, metres: number, effort: number, deltaV: number) {
    const p = this.progress
    // Consumption is compressed to the scale of the 4 km region.
    p.fuel = Math.max(0, p.fuel - metres * (0.00038 + effort * 0.00022) - effort * FIXED_STEP * 0.002)
    this.impactCooldown = Math.max(0, this.impactCooldown - FIXED_STEP)
    if (deltaV > 3 && !this.impactCooldown) {
      p.damage = Math.min(100, p.damage + (deltaV - 3) * 3)
      this.impactCooldown = 0.5
    }
    if (!p.active) return
    const job = jobFor(p.active.id)!
    if (job.kind === 'Passenger') return
    const target = destination(p.active)
    if (Math.hypot(position.x - target.x, position.z - target.z) > STOP_RADIUS ||
        Math.abs(position.y - target.y) > 5 || speed > STOP_SPEED) {
      this.dwell = 0
      return
    }
    this.dwell += FIXED_STEP
    if (this.dwell < HOLD_SECONDS) return
    this.dwell = 0
    if (++p.active.stage < job.stops.length) return
    p.active = null
    p.cash += job.reward
    p.completed = Math.max(p.completed, jobs.indexOf(job) + 1)
    this.message = job.title + ' complete · +Rs ' + job.reward
  }
}

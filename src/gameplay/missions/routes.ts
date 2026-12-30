import { nearestRoad, roads, sampleRoad, type Point, type Road, type GroundPoint } from '../../world/region'

function route(id: string) {
  const road = roads.find(r => r.id === id)
  if (!road) throw new Error('Missing mission road ' + id)
  return road
}

function stop(road: Road, metres: number, name: string, action: string) {
  return { ...sampleRoad(road, metres), name, action }
}

const valley = route('baglung-kagbeni')
const pass = route('kagbeni-marpha')

export const jobs = [
  {
    id: 'post', kind: 'Delivery', title: 'Morning post', reward: 450, road: valley,
    stops: [
      stop(valley, 0, 'Baglung Bazaar', 'Collect the mail'),
      stop(valley, 240, 'Terrace bend', 'Deliver the mail'),
    ],
  },
  {
    id: 'shuttle', kind: 'Transport', title: 'The ridge shuttle', reward: 1250, road: valley,
    stops: [
      stop(valley, 240, 'Terrace bend', 'Pick up two hikers'),
      stop(valley, valley.length, 'Kagbeni Ridge', 'Drop off the hikers'),
    ],
  },
  {
    id: 'survey', kind: 'Exploration', title: 'Marpha survey', reward: 1600, road: pass,
    stops: [
      stop(pass, 0, 'Kagbeni Ridge', 'Collect survey gear'),
      stop(pass, pass.length * 0.48, 'Pass overlook', 'Record the elevation'),
      stop(pass, pass.length - 15, 'Marpha Ridge', 'File the survey'),
    ],
  },
] as const

function ride<Id extends string>(
  id: Id, passenger: string, voice: 'woman' | 'man', road: Road,
  start: number, from: string, end: number, to: string,
) {
  return {
    id, passenger, voice, road, kind: 'Passenger' as const, title: passenger + ' → ' + to,
    reward: 80 + Math.round(Math.abs(end-start) * 0.42 / 10) * 10,
    stops: [stop(road, start, from, 'Pick up ' + passenger), stop(road, end, to, 'Drop off ' + passenger)],
  }
}

const loop = route('valley-loop'), ridge = route('ridge-link')
const trail = route('north-lookout'), track = route('marpha-track')

// The first fare is a short straight drive. Subsequent customers wait at
// village pull-ins, with return journeys along both sides of the valley.
export const rides = [
  ride('ride-asha', 'Asha', 'woman', valley, 0, 'Baglung Bazaar', 240, 'Terrace Bend'),
  ride('ride-suman', 'Suman', 'man', valley, 240, 'Terrace Bend', valley.length*0.35, 'River Mill'),
  ride('ride-rina', 'Rina', 'woman', valley, valley.length*0.35, 'River Mill', valley.length-15, 'Kagbeni Ridge'),
  ride('ride-nabin', 'Nabin', 'man', pass, pass.length*0.02, 'Kagbeni Ridge', pass.length*0.94, 'Marpha Ridge'),
  ride('ride-tara', 'Tara', 'woman', pass, pass.length*0.94, 'Marpha Ridge', pass.length*0.02, 'Kagbeni Ridge'),
  ride('ride-bimal', 'Bimal', 'man', loop, loop.length*0.51, 'Phewa Terraces', loop.length*0.96, 'Seti Bend'),
  ride('ride-maiya', 'Maiya', 'woman', loop, loop.length*0.96, 'Seti Bend', 10, 'Baglung Bazaar'),
  ride('ride-biren', 'Biren', 'man', ridge, ridge.length*0.43, 'Kali Ridge', ridge.length-12, 'Seti Bend'),
  ride('ride-anu', 'Anu', 'woman', trail, trail.length*0.48, 'Dhaulagiri Trail', 12, 'Kagbeni Ridge'),
  ride('ride-kiran', 'Kiran', 'man', track, track.length*0.48, 'High Pastures', 14, 'Marpha Ridge'),
] as const

export type Ride = (typeof rides)[number]
export type Job = (typeof jobs)[number] | Ride
export type JobId = Job['id']
export interface Assignment { id: JobId; stage: number }

export function jobFor(id: string) {
  return jobs.find(job => job.id === id) ?? rides.find(ride => ride.id === id)
}

export function nearbyRide(position: GroundPoint, active: Assignment | null) {
  if (active) {
    const job = jobFor(active.id)
    return job?.kind === 'Passenger' ? job : undefined
  }
  return rides.find(({ stops: [p] }) => Math.hypot(p.x-position.x,p.z-position.z) <= 30 &&
    Math.abs(p.y-position.y) < 5)
}

export function atPlatform(position: GroundPoint, target: GroundPoint) {
  return Math.hypot(position.x-target.x,position.z-target.z) <= STOP_RADIUS &&
    Math.abs(position.y-target.y) <= 5
}

export function destination(active: Assignment) {
  return jobFor(active.id)!.stops[active.stage]
}

export const STOP_RADIUS = 14
export const STOP_SPEED = 0.8
export const HOLD_SECONDS = 1

// Use road chainage on the assigned route. Off route the arrow points to the objective.
export function directions(active: Assignment, position: Point, heading: number) {
  const job = jobFor(active.id)!
  const target = destination(active)
  const near = nearestRoad(position.x, position.z, 18, job.road)
  const onRoute = near?.road === job.road
  const direct = Math.hypot(target.x - position.x, target.z - position.z)
  const remaining = onRoute ? target.s - near.s : 0
  const aim = onRoute && Math.abs(remaining) > 25
    ? sampleRoad(job.road, near.s + Math.sign(remaining) * 25)
    : target
  return {
    target,
    angle: Math.atan2(aim.x - position.x, position.z - aim.z) - heading,
    metres: Math.max(direct, Math.abs(remaining)),
    close: direct <= STOP_RADIUS,
    onRoute,
  }
}

import { nearestRoad, roads, sampleRoad, type Point, type Road } from '../../world/region'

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

export type Job = (typeof jobs)[number]
export type JobId = Job['id']
export interface Assignment { id: JobId; stage: number }

export function jobFor(id: string) {
  return jobs.find(job => job.id === id)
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
  const near = nearestRoad(position.x, position.z, 18)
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

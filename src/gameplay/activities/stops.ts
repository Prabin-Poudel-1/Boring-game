import { roads, sampleRoad, type GroundPoint } from '../../world/region'

export const activities = {
  archery: 'Mountain archery',
  water: 'Irrigate the fields',
  market: 'Pack the caravan',
}

export type Activity = keyof typeof activities
export type Level = 1 | 2 | 3

function stop<Id extends string>(
  id: Id, name: string, kind: Activity, level: Level, roadId: string, fraction: number, side = 1,
) {
  const road = roads.find(r => r.id === roadId)!
  const position = sampleRoad(road, road.length * fraction)
  const ahead = sampleRoad(road, position.s + 2)
  const heading = Math.atan2(ahead.x - position.x, position.z - ahead.z)
  // Put the stall ahead of the pull-in, so the chase camera can see it on arrival.
  const verge = sampleRoad(road, position.s + 12)
  const offset = side * (road.width / 2 + 3.5)
  const stall = {
    x: verge.x + Math.cos(heading) * offset,
    z: verge.z + Math.sin(heading) * offset,
    yaw: -heading - side * Math.PI * 0.35,
  }
  return { id, name, kind, level, heading, position, stall, reward: 75 + level * 50 }
}

export const stops = [
  stop('baglung', 'Baglung Bazaar', 'archery', 1, 'baglung-kagbeni', 0),
  stop('phewa', 'Phewa Terraces', 'water', 1, 'valley-loop', 0.51, -1),
  stop('seti', 'Seti Bend', 'market', 1, 'valley-loop', 0.96),
  stop('kali', 'Kali Ridge', 'archery', 2, 'ridge-link', 0.43),
  stop('kagbeni', 'Kagbeni Ridge', 'market', 2, 'kagbeni-marpha', 0.02, -1),
  stop('mill', 'River Mill', 'water', 2, 'baglung-kagbeni', 0.35),
  stop('lookout', 'Dhaulagiri Trail', 'archery', 3, 'north-lookout', 0.48, -1),
  stop('switchback', 'High Pastures', 'water', 3, 'marpha-track', 0.48),
  stop('marpha', 'Marpha Ridge', 'market', 3, 'kagbeni-marpha', 0.94),
] as const

export type Stop = (typeof stops)[number]
export type StopId = Stop['id']

export function nearbyStop(position: GroundPoint) {
  return stops.find(({ position: p }) => Math.hypot(position.x - p.x, position.z - p.z) < 24 &&
    Math.abs(position.y - p.y) < 6)
}

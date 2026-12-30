import { roads, sampleRoad, type Road } from '../../world/region'

export type LanePoint = {
  x: number; y: number; z: number
  limit: number
  s: number
}

type Leg = { road: Road; sign: number }
const leg = (id: string, sign = 1): Leg => ({ road: roads.find(r => r.id === id)!, sign })

function lanePoint({road, sign}: Leg, distance: number): LanePoint {
  const s = sign > 0 ? distance : road.length - distance
  const p = sampleRoad(road, s)
  const a = sampleRoad(road, s - 2), b = sampleRoad(road, s + 2)
  const dx = b.x - a.x, dz = b.z - a.z
  // Use the graded verge on the inside of the Baglung bend so that a
  // long bus clears a parked rover as its rear overhang swings around.
  const inside = road.id === 'valley-loop' && sign > 0
  const width = road.kind === 'asphalt' ? 2.57 : road.width * 0.26
  const lane = inside ? width + 1.54 * Math.max(0, Math.min(1, (22-s)/13)) : width
  const offset = lane * sign / Math.hypot(dx,dz)
  const end = Math.min(s, road.length - s)
  const limit = road.kind === 'asphalt' ? 12.5 : road.kind === 'gravel' ? 9 : 6.5
  return {
    x: p.x + dz * offset, z: p.z - dx * offset,
    y: p.y + (road.kind === 'asphalt' ? 0.103 : 0.071),
    limit: Math.min(limit, 4 + end * 0.24), s: 0,
  }
}

// Bake a closed, left-hand lane at load time. Short cubic links ease the
// heading change at junctions and form the two motorbike hairpins.
export function lane(legs: Leg[]) {
  const points: LanePoint[] = []
  let length = 0
  function add(point: LanePoint) {
    const prev = points.at(-1)
    if (prev) length += Math.hypot(point.x-prev.x, point.z-prev.z)
    point.s = length
    points.push(point)
  }
  for (let i = 0; i < legs.length; i++) {
    const current = legs[i], next = legs[(i+1) % legs.length]
    const end = current.road.length - 5
    for (let s = 5; s < end - 0.2; s += 2) add(lanePoint(current,s))
    const a = lanePoint(current,end), b = lanePoint(current,end+4)
    const c = lanePoint(next,1), d = lanePoint(next,5)
    const bend = current.road === next.road ? 0.37 : 1
    for (let j = 0; j < 12; j++) {
      const t = j/12, u = 1-t
      const k = t*t*(3-2*t)
      const ab = 3*u*u*t*bend, dc = 3*u*t*t*bend
      add({
        x: a.x + (d.x-a.x)*k + ab*(b.x-a.x) + dc*(c.x-d.x),
        z: a.z + (d.z-a.z)*k + ab*(b.z-a.z) + dc*(c.z-d.z),
        y: a.y + (d.y-a.y)*t, limit: bend < 1 ? 2 : 4, s: 0,
      })
    }
  }
  add({ ...points[0] })
  return { points, length }
}

export type Lane = ReturnType<typeof lane>
export function makeRoutes() {
  const valley = [leg('baglung-kagbeni'), leg('ridge-link'), leg('valley-loop',-1)]
  const pass = [leg('kagbeni-marpha'), leg('marpha-track')]
  const reverse = (legs: Leg[]) => legs.slice().reverse().map(l => ({road:l.road, sign:-l.sign}))
  return [
    lane(valley), lane(reverse(valley)), lane(pass), lane(reverse(pass)),
    lane([leg('north-lookout'), leg('north-lookout',-1)]),
  ]
}

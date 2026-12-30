import { rides, type Ride } from '../missions/routes'
import { stops, type StopId } from '../activities/stops'
import { bridges, buildings, heightAt, inBuilding, nearestRoad, roads, sampleRoad } from '../../world/region'

export const hosts: Record<StopId, [name: string, advice: string]> = {
  baglung: ['Sita', 'Welcome to Baglung! Watch the sight swing once before you shoot. You get three arrows.'],
  phewa: ['Bikash', 'Our spring feeds the top left tile from the west. Turn that one first, then follow the blue water.'],
  seti: ['Mina', 'My packers always start with rice. Salt is cheap and adds three kilos.'],
  kali: ['Tashi', 'Up here the sight drifts vertically too. Save your arrow if it passes too high.'],
  kagbeni: ['Pema', 'I have rice and apples ready. That leaves three kilos and sixty rupees for the last crate.'],
  mill: ['Hari', 'Follow the blue channel from the mill. If you get stuck, work backwards from the last terrace.'],
  lookout: ['Nima', 'See how the sight traces a loop? Wait for a low crossing near the centre. Four points per shot will do it.'],
  switchback: ['Laxmi', 'These pastures need water from the west. At the far bottom corner, leave an opening to the east.'],
  marpha: ['Asha', 'Copper is heavy but expensive. Rice and millet together get you to thirteen kilos for two hundred rupees.'],
}

type Road = (typeof roads)[number]
type Point = { x: number; y: number; z: number }
export type Resident = {
  role: 'walker' | 'neighbor' | 'host' | 'rider'
  ride?: Ride
  path: Point[]
  yaw: number
  seed: number
  stop?: StopId
}

// Bake short paths on the graded shoulder. Never query the terrain per joint
// or depend on the lifetime of individual streamed meshes.
function shoulder(road: Road, s: number, side: number): Point | undefined {
  if (s < 0 || s > road.length || bridges.some(b =>
    b.roadId === road.id && s > b.startS - 6 && s < b.endS + 6)) return
  const a = sampleRoad(road, s - 2), b = sampleRoad(road, s + 2), p = sampleRoad(road, s)
  const yaw = Math.atan2(b.x - a.x, a.z - b.z)
  const offset = (road.width / 2 + 1.55) * side
  const x = p.x + Math.cos(yaw) * offset, z = p.z + Math.sin(yaw) * offset
  if (inBuilding(x, z, 0.55) || stops.some(({ stall }) => Math.hypot(stall.x-x, stall.z-z) < 2.8)) return
  const near = nearestRoad(x, z, 12)
  if (!near || near.road !== road || near.distance < road.width / 2 + 1) return
  const y = heightAt(x, z)
  if (Math.abs(y - p.y) > 0.55) return
  return { x, y, z }
}

export function createResidents() {
  const people: Resident[] = []
  function walk(road: Road, start: number, side: number, length: number) {
    const path: Point[] = []
    for (let i = 0; i <= length; i++) {
      const point = shoulder(road, start + i, side)
      if (!point || (i && Math.abs(point.y - path[i - 1].y) > 0.28)) break
      path.push(point)
    }
    if (path.length >= 6) people.push({ role: 'walker', path, seed: people.length, yaw: 0 })
  }
  for (const site of stops) {
    const { stall, position, id } = site
    const { x, z, yaw } = stall
    const y = heightAt(x, z) + 0.4
    people.push({ role: 'host', stop: id, seed: people.length, yaw,
      path: [{ x: x - 1.06 * Math.cos(yaw), y, z: z + 1.06 * Math.sin(yaw) }] })
    const road = nearestRoad(position.x, position.z)!.road
    const side = Math.sign((stall.x-position.x)*Math.cos(site.heading) + (stall.z-position.z)*Math.sin(site.heading))
    const s = position.s
    walk(road, s + 3, -side, 10)
    walk(road, s + 26, side, 34)
    walk(road, s + 49, -side, 32)
    walk(road, s - 48, side, 32)
    // Face the pair towards one another just outside the booth.
    const a = shoulder(road, s + 5, side), b = shoulder(road, s + 6.55, side)
    if (a && b) {
      const facing = Math.atan2(b.x - a.x, b.z - a.z)
      people.push({ role: 'neighbor', path: [a], seed: people.length, yaw: facing })
      people.push({ role: 'neighbor', path: [b], seed: people.length, yaw: facing + Math.PI })
    }
  }
  for (const road of roads) {
    for (let s = 145; s < road.length; s += 215) {
      const p = sampleRoad(road, s)
      if (stops.some(({ position }) => Math.hypot(p.x-position.x, p.z-position.z) < 125)) continue
      walk(road, s, people.length % 2 ? 1 : -1, 45)
    }
  }
  // A few residents gather by shop entrances away from the main road.
  for (const shop of buildings) {
    if (!shop.shop) continue
    const c = Math.cos(shop.yaw), s = Math.sin(shop.yaw)
    const front = shop.depth / 2 + 1.7
    const pair = [-0.73, 0.73].map(dx => {
      const x = shop.x + front*s + c*dx, z = shop.z + front*c - s*dx
      return { x, z, y: heightAt(x, z) }
    })
    if (pair.some(p => {
      const near = nearestRoad(p.x, p.z, 16)
      return inBuilding(p.x, p.z, 0.5) || (near && near.distance < near.road.width/2 + 2.5)
        || stops.some(({ stall }) => Math.hypot(p.x - stall.x, p.z - stall.z) < 3)
    }) || Math.abs(pair[0].y - pair[1].y) > 0.4) continue
    pair.forEach((point, i) => people.push({
      role: 'neighbor', path: [point], seed: people.length, yaw: shop.yaw + (0.5 - i) * Math.PI,
    }))
  }
  return people
}

export function waitingPassengers(offset: number): Resident[] {
  return rides.map((ride, i) => {
    const { road, stops: [pickup] } = ride
    const side = i % 2 ? 1 : -1
    const point = shoulder(road, pickup.s + 1, side) ?? shoulder(road, pickup.s + 1, -side)
      ?? shoulder(road, pickup.s - 3, side)
    if (!point) throw new Error('No pickup point for ' + ride.id)
    return { role: 'rider', ride, seed: offset+i, path:[point],
      yaw: Math.atan2(pickup.x-point.x, pickup.z-point.z) }
  })
}

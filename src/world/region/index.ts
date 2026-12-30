import type {
  Bridge,
  Building,
  Landmark,
  NearestRoad,
  Road,
  RoadSample,
  RiverSection,
  Settlement,
  Spawn,
} from './types'
import { field, ramp } from '../tiles/field'

export * from './types'
export const DEFAULT_SEED = 21873
export const TILE_SIZE = 256
export const ROAD_GRID_STEP = 4
export const TILE_ORIGIN = -2048
export const TILE_COUNT = 16
export const WORLD_BOUNDS = { minX: -2048, maxX: 2048, minZ: -2048, maxZ: 2048 } as const

export function riverAt(z: number, seed = DEFAULT_SEED): RiverSection {
  const x = -300 + Math.sin(z * 0.0021 + seed * 0.00003) * 88 + Math.sin(z * 0.0067) * 23
  return { x, z, y: 34 - z * 0.004, halfWidth: 13 + 2 * Math.sin(z * 0.013 + 1.2) }
}
function rawHeight(x: number, z: number, seed: number) {
  const river = riverAt(z, seed),
    d = Math.abs(x - river.x)
  const continental =
    field(x / 1060, z / 980, seed + 1) * 83 +
    field(x / 440, z / 390, seed + 2) * 36 +
    field(x / 115, z / 128, seed + 3) * 9
  const bowl = Math.hypot((x - 230) / 1220, (z - 650) / 1170)
  let height = 65 + continental + 58 * ramp(0.3, 1.55, bowl)
  const peaks: [
    [number, number, number, number, number, number],
    ...Array<[number, number, number, number, number, number]>,
  ] = [
    [-1630, -1530, 565, 1.24, 1.08, 0.35],
    [-910, -1740, 465, 0.94, 1.12, 1.9],
    [-150, -1770, 580, 1.15, 1.07, 0.7],
    [820, -1740, 625, 0.95, 1.11, 2.5],
    [1660, -1530, 590, 1.1, 1.04, 0.6],
    [-1840, -870, 470, 1.03, 1.1, 1.4],
    [1750, -720, 485, 1.05, 1.02, 2.7],
    [-1770, 210, 450, 1.0, 1.12, 0.8],
    [1730, 330, 390, 0.9, 1.1, 2.1],
  ]
  for (const [px, pz, peak, sx, sz, aspect] of peaks) {
    const wx = 10 * field(x / 175, z / 195, seed + 19),
      wz = 9 * field(x / 191 + 21, z / 176, seed + 23)
    const dx = (x - px + wx) * sx,
      dz = (z - pz + wz) * sz,
      r = Math.hypot(dx, dz)
    const angle = Math.atan2(dz, dx) + aspect
    const ridge =
      0.7 + 0.26 * Math.abs(Math.sin(angle * 3)) + 0.12 * Math.abs(Math.sin(angle * 5 + 0.4))
    height = Math.max(height, peak - r * ridge + field(x / 34, z / 39, seed + 31) * 6)
  }
  // Cut a continuous glacial trough, with low floodplain benches on either bank.
  const floodplain = ramp(river.halfWidth + 10, river.halfWidth + 105, d)
  const cut = 37 * (1 - ramp(river.halfWidth, river.halfWidth + 93, d))
  height =
    height * floodplain +
    (river.y + 4 + Math.max(0, d - river.halfWidth) * 0.3) * (1 - floodplain) -
    cut
  return Math.max(-4, height)
}
const routeSpecs = [
  {
    id: 'baglung-kagbeni',
    name: 'Seti–Kali Gandaki Road',
    kind: 'asphalt' as const,
    width: 8.2,
    nodes: ['Baglung Bazaar', 'Kagbeni Ridge'],
    controls: [
      [650, 1350],
      [450, 1200],
      [210, 1040],
      [-80, 860],
      [-240, 720],
      [-530, 590],
      [-720, 360],
      [-850, 80],
    ],
  },
  {
    id: 'kagbeni-marpha',
    name: 'Marpha Pass Road',
    kind: 'asphalt' as const,
    width: 8.2,
    nodes: ['Kagbeni Ridge', 'Marpha Ridge'],
    controls: [
      [-850, 80],
      [-850, -180],
      [-1020, -390],
      [-1320, -520],
      [-1470, -750],
      [-1320, -970],
      [-1130, -1160],
    ],
  },
  {
    id: 'valley-loop',
    name: 'Phewa Terraces Road',
    kind: 'gravel' as const,
    width: 6.0,
    nodes: ['Baglung Bazaar', 'Seti Bend'],
    controls: [
      [650, 1350],
      [940, 1260],
      [1190, 1050],
      [1370, 770],
      [1510, 480],
      [1460, 200],
      [1260, 5],
      [960, -100],
    ],
  },
  {
    id: 'ridge-link',
    name: 'Kali Ridge Track',
    kind: 'gravel' as const,
    width: 5.3,
    nodes: ['Kagbeni Ridge', 'Seti Bend'],
    controls: [
      [-850, 80],
      [-640, -140],
      [-420, -240],
      [-160, -210],
      [110, -330],
      [380, -290],
      [650, -20],
      [960, -100],
    ],
  },
  {
    id: 'marpha-track',
    name: 'Marpha Switchback Track',
    kind: 'dirt' as const,
    width: 4.6,
    nodes: ['Marpha Ridge', 'Kagbeni Ridge'],
    controls: [
      [-1130, -1160],
      [-1320, -1030],
      [-1200, -860],
      [-1480, -760],
      [-1260, -620],
      [-1480, -490],
      [-1220, -350],
      [-1040, -190],
      [-850, 80],
    ],
  },
  {
    id: 'north-lookout',
    name: 'Dhaulagiri Viewpoint Trail',
    kind: 'dirt' as const,
    width: 4.2,
    nodes: ['Kagbeni Ridge', 'Dhaulagiri Outlook'],
    controls: [
      [-850, 80],
      [-680, 220],
      [-440, 370],
      [-200, 540],
      [-100, 680],
    ],
  },
]
function spline(points: number[][], steps: number): Point2[] {
  const result: Point2[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)],
      p1 = points[i],
      p2 = points[i + 1],
      p3 = points[Math.min(points.length - 1, i + 2)]
    for (let j = 0; j < steps; j++) {
      const t = j / steps,
        t2 = t * t,
        t3 = t2 * t
      const blend = (k: number) =>
        0.5 *
        (2 * p1[k] +
          (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
      result.push({ x: blend(0), z: blend(1) })
    }
  }
  result.push({ x: points.at(-1)![0], z: points.at(-1)![1] })
  return result
}
interface Point2 {
  x: number
  z: number
}
function createRoad(spec: (typeof routeSpecs)[number]): Road {
  const controls = spec.controls as number[][]
  const planar = spline(controls, 48),
    samples: RoadSample[] = []
  let s = 0
  for (let i = 0; i < planar.length; i++) {
    if (i) s += Math.hypot(planar[i].x - planar[i - 1].x, planar[i].z - planar[i - 1].z)
    samples.push({ ...planar[i], y: rawHeight(planar[i].x, planar[i].z, DEFAULT_SEED), s })
  }
  // Filter high-frequency terrain noise and cap local grade without straightening the switchbacks.
  for (let pass = 0; pass < 2; pass++) {
    const original = samples.map((p) => p.y)
    for (let i = 2; i < samples.length - 2; i++)
      samples[i].y =
        (original[i - 2] +
          2 * original[i - 1] +
          3 * original[i] +
          2 * original[i + 1] +
          original[i + 2]) /
        9
  }
  for (let i = 1; i < samples.length; i++) {
    const ds = samples[i].s - samples[i - 1].s,
      maxGrade = ds * 0.105
    samples[i].y = Math.max(
      samples[i - 1].y - maxGrade,
      Math.min(samples[i - 1].y + maxGrade, samples[i].y),
    )
  }
  for (let i = samples.length - 2; i >= 0; i--) {
    const ds = samples[i + 1].s - samples[i].s,
      maxGrade = ds * 0.105
    samples[i].y = Math.max(
      samples[i + 1].y - maxGrade,
      Math.min(samples[i + 1].y + maxGrade, samples[i].y),
    )
  }
  return {
    id: spec.id,
    name: spec.name,
    kind: spec.kind,
    width: spec.width,
    nodes: spec.nodes as [string, string],
    points: samples,
    length: s,
  }
}
export const roads: Road[] = routeSpecs.map(createRoad)

const SEARCH_MARGIN = 18
const roadGrid = new Map<string, { road: Road; a: RoadSample; b: RoadSample }[]>()
const bridgeRanges: { roadId: string; startS: number; endS: number }[] = []
function cellKey(x: number, z: number) {
  return `${x},${z}`
}
for (const road of roads)
  for (let i = 1; i < road.points.length; i++) {
    const a = road.points[i - 1],
      b = road.points[i],
      margin = road.width / 2 + SEARCH_MARGIN
    const minX = Math.floor((Math.min(a.x, b.x) - margin) / 64),
      maxX = Math.floor((Math.max(a.x, b.x) + margin) / 64)
    const minZ = Math.floor((Math.min(a.z, b.z) - margin) / 64),
      maxZ = Math.floor((Math.max(a.z, b.z) + margin) / 64)
    for (let x = minX; x <= maxX; x++)
      for (let z = minZ; z <= maxZ; z++) {
        const key = cellKey(x, z),
          list = roadGrid.get(key) ?? []
        list.push({ road, a, b })
        roadGrid.set(key, list)
      }
  }
export function nearestRoad(x: number, z: number, maxDistance = 80, route?: Road): NearestRoad | undefined {
  const cx = Math.floor(x / 64),
    cz = Math.floor(z / 64),
    reach = Math.ceil(Math.max(0, maxDistance - SEARCH_MARGIN) / 64)
  let best: NearestRoad | undefined
  for (let ix = cx - reach; ix <= cx + reach; ix++)
    for (let iz = cz - reach; iz <= cz + reach; iz++) {
      for (const segment of roadGrid.get(cellKey(ix, iz)) ?? []) {
        if (route && segment.road !== route) continue
        const { road, a, b } = segment,
          dx = b.x - a.x,
          dz = b.z - a.z,
          l2 = dx * dx + dz * dz
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2))
        const px = a.x + dx * t,
          pz = a.z + dz * t,
          distance = Math.hypot(x - px, z - pz)
        if (distance > maxDistance || (best && distance >= best.distance)) continue
        const length = Math.sqrt(l2),
          side = (dx * (z - pz) - dz * (x - px)) / length
        best = {
          x: px,
          y: a.y + (b.y - a.y) * t,
          z: pz,
          road,
          s: a.s + (b.s - a.s) * t,
          distance,
          dx: side,
          dz: Math.atan2(dx, -dz),
        }
      }
    }
  return best
}
export function heightAt(x: number, z: number, seed = DEFAULT_SEED) {
  const base = rawHeight(x, z, seed),
    near = nearestRoad(x, z, 82)
  if (!near) return base
  if (bridgeRanges.some((b) => b.roadId === near.road.id && near.s >= b.startS && near.s <= b.endS))
    return base
  // Any triangle touching the pavement can sample up to a grid diagonal
  // beyond it. Keep every one of those vertices at the road grade.
  const shoulder = near.road.width / 2 + 0.65 + Math.SQRT2 * ROAD_GRID_STEP
  if (near.distance <= shoulder) return near.y
  const offset = near.distance - shoulder
  const bank = base - near.y
  // Preserve the river trough under the bridge. Spread deep uphill cuts
  // farther than downhill fill so the road emerges into a sloping valley.
  const verge = ramp(0, 16, offset)
  if (bank <= 1) return near.y + bank * verge
  const run = 52 + 18 * field(x / 90, z / 90, seed + 73)
  return near.y + verge + (bank - 1) * ramp(0, run, offset)
}
export function sampleRoad(road: Road, s: number): RoadSample {
  const points = road.points,
    at = Math.min(road.length, Math.max(0, s))
  let lo = 0,
    hi = points.length - 1
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (points[mid].s < at) lo = mid
    else hi = mid
  }
  const a = points[lo],
    b = points[hi],
    t = (at - a.s) / (b.s - a.s || 1)
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, s: at }
}

const river = riverAt(700)
const crossing = nearestRoad(river.x, 700, 160)!
const bridgeRangesValue = {
  roadId: crossing.road.id,
  startS: crossing.s - 44,
  endS: crossing.s + 44,
}
bridgeRanges.push(bridgeRangesValue)
export const settlements: Settlement[] = [
  {
    id: 'baglung',
    name: 'Baglung Bazaar',
    kind: 'valley',
    x: 650,
    z: 1350,
    y: heightAt(650, 1350),
  },
  { id: 'kagbeni', name: 'Kagbeni Ridge', kind: 'mountain', x: -850, z: 80, y: heightAt(-850, 80) },
  {
    id: 'marpha',
    name: 'Marpha Ridge',
    kind: 'highland',
    x: -1130,
    z: -1160,
    y: heightAt(-1130, -1160),
  },
]
export const buildings: Building[] = []
for (const town of settlements) {
  const count = town.kind === 'valley' ? 28 : town.kind === 'mountain' ? 23 : 17
  for (let i = 0; i < count; i++) {
    const angle = i * 2.399963229728653,
      ring = 40 + Math.sqrt(i) * 22
    // Search either side of the original site. Keep even the corners of a
    // rotated house clear of the widest road and its two-metre shoulder.
    const width = town.kind === 'valley' ? 12 : 10
    const depth = town.kind === 'highland' ? 8 : 9
    const radius = Math.hypot(width, depth) / 2
    const setback = radius + Math.max(...roads.map(road => road.width)) / 2 + 2
    let site: { x: number; z: number; yaw: number } | undefined
    for (let attempt = 0; attempt < 100; attempt++) {
      const bearing = angle + Math.ceil(attempt / 2) * (attempt % 2 ? 0.065 : -0.065)
      const x = town.x + Math.cos(bearing) * ring
      const z = town.z + Math.sin(bearing) * ring
      const near = nearestRoad(x, z, 100)
      if (near && near.distance < setback) continue
      if (buildings.some(b => Math.hypot(x - b.x, z - b.z) < radius + Math.hypot(b.width, b.depth) / 2 + 1))
        continue
      site = { x, z, yaw: near ? Math.atan2(x - near.x, z - near.z) : bearing }
      break
    }
    if (!site) throw new Error('No clear house site in ' + town.name)
    const { x, z, yaw } = site
    buildings.push({
      id: `${town.id}-house-${i + 1}`,
      settlementId: town.id,
      kind: town.kind,
      shop: i < 3,
      x,
      z,
      y: heightAt(x, z),
      width,
      depth,
      height: town.kind === 'valley' ? 7.4 : 6.4,
      yaw,
    })
  }
}
export const landmarks: Landmark[] = [
  { id: 'baglung-lookout', name: 'Seti River Viewpoint', x: 810, z: 1460, y: heightAt(810, 1460) },
  { id: 'kagbeni-stupa', name: 'Kagbeni Stupa', x: -700, z: 265, y: heightAt(-700, 265) },
  { id: 'marpha-gate', name: 'Dhaulagiri Viewpoint', x: -300, z: 680, y: heightAt(-300, 680) },
]
export const bridges: Bridge[] = [
  (() => {
    const a = sampleRoad(crossing.road, bridgeRangesValue.startS),
      b = sampleRoad(crossing.road, bridgeRangesValue.endS)
    return {
      id: 'seti-bridge',
      roadId: crossing.road.id,
      startS: bridgeRangesValue.startS,
      endS: bridgeRangesValue.endS,
      width: crossing.road.width + 2,
      a,
      b,
    }
  })(),
]
export const spawns: Spawn[] = roads.flatMap((road, index) =>
  [0, 0.5, 0.98].map((fraction, i) => {
    const p = sampleRoad(road, road.length * fraction),
      a = sampleRoad(road, Math.max(0, road.length * fraction - 2)),
      b = sampleRoad(road, Math.min(road.length, road.length * fraction + 2))
    return {
      id: `${road.id}-spawn-${i}`,
      name: i === 0 ? 'Route start' : i === 1 ? 'Scenic turnout' : 'Village approach',
      ...p,
      heading: Math.atan2(b.x - a.x, -(b.z - a.z)),
    }
  }),
)
export const START_SPAWN = spawns.find((s) => s.id === 'baglung-kagbeni-spawn-0')!
export function inBuilding(x: number, z: number, padding = 0) {
  return buildings.some((b) => {
    const dx = x - b.x,
      dz = z - b.z,
      c = Math.cos(b.yaw),
      s = Math.sin(b.yaw)
    return (
      Math.abs(dx * c - dz * s) < b.width / 2 + padding &&
      Math.abs(dx * s + dz * c) < b.depth / 2 + padding
    )
  })
}

import {
  heightAt,
  DEFAULT_SEED,
  riverAt,
  nearestRoad,
  inBuilding,
  roads,
  sampleRoad,
  bridges,
  ROAD_GRID_STEP,
  TILE_ORIGIN,
  TILE_SIZE,
} from '../region'
import { field, ramp, woodland } from './field'
import { groundColor } from './surfaceColor'
import { TILE_COUNT, TILE_LAYERS, type TileData, type TileLod, type VegetationData } from './types'
const EDGE_STEP = ROAD_GRID_STEP

function seeded(seed: number) {
  return () => {
    let x = (seed += 0x6d2b79f5)
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
function addIndex(indices: number[], positions: number[], a: number, b: number, c: number) {
  const abx = positions[b * 3] - positions[a * 3],
    aby = positions[b * 3 + 1] - positions[a * 3 + 1],
    abz = positions[b * 3 + 2] - positions[a * 3 + 2]
  const acx = positions[c * 3] - positions[a * 3],
    acy = positions[c * 3 + 1] - positions[a * 3 + 1],
    acz = positions[c * 3 + 2] - positions[a * 3 + 2]
  if (abz * acx - abx * acz < 0) indices.push(a, c, b)
  else indices.push(a, b, c)
}
function buildTerrain(ix: number, iz: number, lod: TileLod) {
  const size = TILE_SIZE,
    step = TILE_LAYERS[lod],
    n = size / step,
    x0 = TILE_ORIGIN + ix * size,
    z0 = TILE_ORIGIN + iz * size
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    uvs: number[] = [],
    indices: number[] = []
  const lookup = new Map<number, number>()
  function vertex(x: number, z: number) {
    const key = (z - z0) * (size + 1) + x - x0,
      existing = lookup.get(key)
    if (existing !== undefined) return existing
    const y = heightAt(x, z),
      dx = heightAt(x + 2, z) - heightAt(x - 2, z),
      dz = heightAt(x, z + 2) - heightAt(x, z - 2)
    const inverse = 1 / Math.hypot(dx / 4, 1, dz / 4),
      nx = (-dx / 4) * inverse,
      ny = inverse,
      nz = (-dz / 4) * inverse
    positions.push(x, y, z)
    normals.push(nx, ny, nz)
    const river = riverAt(z),
      waterEdge = Math.abs(x - river.x) - river.halfWidth
    // Give steep banks texture space along their height. This is a world-space
    // shear, so adjacent tiles and all three detail levels agree at their edges.
    const bank = Math.sign(x - river.x) * (1 - ramp(16, 96, waterEdge))
    uvs.push((x + bank * (y - river.y) * 0.82) * 0.04, z * 0.04)
    // Normalized bytes must occupy a full unorm8x4 vertex in WebGPU.
    colors.push(...groundColor(x, y, z, ny, nx, waterEdge, DEFAULT_SEED), 255)
    const id = positions.length / 3 - 1
    lookup.set(key, id)
    return id
  }
  // Refine only cells that can intersect the road. A shared four-metre
  // boundary keeps collision and rendering watertight at every LOD.
  const fine = new Uint8Array(n * n)
  if (step > EDGE_STEP) {
    const radius = step * Math.SQRT1_2 + 6
    for (let z = 0; z < n; z++) {
      for (let x = 0; x < n; x++) {
        if (nearestRoad(x0 + (x + 0.5) * step, z0 + (z + 0.5) * step, radius))
          fine[z * n + x] = 1
      }
    }
  }
  function quad(x: number, z: number, span: number) {
    const a = vertex(x, z), b = vertex(x + span, z)
    const c = vertex(x, z + span), d = vertex(x + span, z + span)
    addIndex(indices, positions, a, c, b)
    addIndex(indices, positions, c, d, b)
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * step, z = z0 + j * step, k = j * n + i
      if (step === EDGE_STEP || fine[k]) {
        for (let dz = 0; dz < step; dz += EDGE_STEP)
          for (let dx = 0; dx < step; dx += EDGE_STEP) quad(x + dx, z + dz, EDGE_STEP)
        continue
      }
      const north = j === 0 || fine[k - n], east = i === n - 1 || fine[k + 1]
      const south = j === n - 1 || fine[k + n], west = i === 0 || fine[k - 1]
      if (!(north || east || south || west)) {
        quad(x, z, step)
        continue
      }
      // A transition cell adds samples only on edges shared with a finer
      // neighbour or the tile perimeter. Adjacent coarse edges stay intact.
      const ring: number[] = []
      for (let t = 0; t < step; t += north ? EDGE_STEP : step) ring.push(vertex(x + t, z))
      for (let t = 0; t < step; t += east ? EDGE_STEP : step) ring.push(vertex(x + step, z + t))
      for (let t = 0; t < step; t += south ? EDGE_STEP : step) ring.push(vertex(x + step - t, z + step))
      for (let t = 0; t < step; t += west ? EDGE_STEP : step) ring.push(vertex(x, z + step - t))
      const center = vertex(x + step * 0.5, z + step * 0.5)
      for (let t = 0; t < ring.length; t++)
        addIndex(indices, positions, center, ring[t], ring[(t + 1) % ring.length])
    }
  }
  return { positions, normals, colors, uvs, indices }
}
function buildVegetation(ix: number, iz: number, lod: TileLod): VegetationData {
  const rand = seeded(
    Math.imul(ix + 1024, 0x9e3779b1) ^ Math.imul(iz + 2048, 0x85ebca6b) ^ DEFAULT_SEED,
  )
  const output: { pine: number[]; shrub: number[]; grass: number[]; rock: number[] } = {
    pine: [],
    shrub: [],
    grass: [],
    rock: [],
  }
  const x0 = TILE_ORIGIN + ix * TILE_SIZE,
    z0 = TILE_ORIGIN + iz * TILE_SIZE
  const candidateSpacing = lod === 0 ? 10 : lod === 1 ? 20 : 40
  const margin = lod === 0 ? 0 : Math.floor(rand() * candidateSpacing)
  for (let z = z0 + margin + 8; z < z0 + TILE_SIZE - 8; z += candidateSpacing)
    for (let x = x0 + margin + 8; x < x0 + TILE_SIZE - 8; x += candidateSpacing) {
      const px = x + (rand() - 0.5) * candidateSpacing * 0.72,
        pz = z + (rand() - 0.5) * candidateSpacing * 0.72,
        y = heightAt(px, pz)
      if (nearestRoad(px, pz, 15) || inBuilding(px, pz, 6) || y < 2 || y > 400) continue
      const river = riverAt(pz),
        distanceWater = Math.abs(px - river.x) - river.halfWidth
      if (distanceWater < 12 || field(px / 210, pz / 180, DEFAULT_SEED + 77) < 0.17) continue
      const slope =
        Math.hypot(
          heightAt(px + 4, pz) - heightAt(px - 4, pz),
          heightAt(px, pz + 4) - heightAt(px, pz - 4),
        ) / 8
      if (slope > 0.72) {
        if (rand() < 0.018 && lod < 2)
          output.rock.push(
            px,
            y,
            pz,
            1.2 + rand() * 2.2,
            rand() * Math.PI * 2,
            0.72 + rand() * 0.42,
          )
        continue
      }
      const forest = woodland(px, pz, y, DEFAULT_SEED),
        choice = rand()
      if (choice < forest * (lod === 0 ? 0.36 : lod === 1 ? 0.5 : 0.77))
        output.pine.push(
          px,
          y,
          pz,
          (4 + Math.pow(rand(), 0.8) * 10) * (1 - 0.18 * lod),
          rand() * Math.PI * 2,
          0.75 + rand() * 0.5,
        )
      else if (choice < 0.56 && distanceWater < 46)
        output.shrub.push(px, y, pz, 0.8 + rand() * 1.8, rand() * Math.PI * 2, 0.7 + rand() * 0.6)
      else if (choice < 0.7 && lod === 0)
        output.grass.push(px, y, pz, 0.5 + rand() * 0.9, rand() * Math.PI * 2, 0.6 + rand() * 0.8)
      else if (choice > 0.965)
        output.rock.push(
          px,
          y,
          pz,
          0.35 + rand() * (lod === 0 ? 2.2 : 1),
          rand() * Math.PI * 2,
          0.6 + rand() * 0.9,
        )
    }
  if (lod === 0) {
    // Road-relative samples keep the verge continuous across tile boundaries.
    for (const road of roads) {
      for (let s = 1; s < road.length; s += 2) {
        const p = sampleRoad(road, s)
        if (p.x < x0 - 15 || p.x > x0 + TILE_SIZE + 15 ||
            p.z < z0 - 15 || p.z > z0 + TILE_SIZE + 15) continue
        if (bridges.some(b => b.roadId === road.id && s > b.startS - 9 && s < b.endS + 9)) continue
        const ahead = sampleRoad(road, s + 1)
        const yaw = Math.atan2(ahead.x - p.x, p.z - ahead.z)
        const local = seeded(DEFAULT_SEED + s * 337 + road.id.length)
        for (const side of [-1, 1]) {
          const choice = local(), arc = local() * Math.PI * 2, scale = local()
          const offset = side * (road.width / 2 + 0.96 + local() ** 2 * 3.6)
          const x = p.x + Math.cos(yaw) * offset, z = p.z + Math.sin(yaw) * offset
          if (x < x0 || x >= x0 + TILE_SIZE || z < z0 || z >= z0 + TILE_SIZE) continue
          if (nearestRoad(x, z, 4.88) || inBuilding(x, z, 1)) continue
          const y = heightAt(x, z)
          if (choice < 0.14) output.rock.push(x, y, z, 0.13 + scale * 0.52, arc, 0.67 + scale * 0.38)
          else if (choice < 0.22) output.shrub.push(x, y, z, 0.48 + scale * 0.85, arc, 0.61 + scale * 0.44)
          else output.grass.push(x, y, z, 0.22 + scale * 0.48, arc, 0.83 + scale * 0.53)
        }
      }
    }
  }
  return {
    pine: Float32Array.from(output.pine),
    shrub: Float32Array.from(output.shrub),
    grass: Float32Array.from(output.grass),
    rock: Float32Array.from(output.rock),
  }
}
export function generateTile(ix: number, iz: number, lod: TileLod): TileData {
  if (
    !Number.isInteger(ix) ||
    !Number.isInteger(iz) ||
    ix < 0 ||
    ix >= TILE_COUNT ||
    iz < 0 ||
    iz >= TILE_COUNT
  )
    throw new RangeError('Terrain tile is outside the world grid')
  const start = performance.now(),
    terrain = buildTerrain(ix, iz, lod),
    vegetation = buildVegetation(ix, iz, lod)
  const vegetationCount = Object.values(vegetation).reduce((n, array) => n + array.length / 6, 0)
  const positions = Float32Array.from(terrain.positions)
  const normals = Float32Array.from(terrain.normals)
  const colors = Uint8Array.from(terrain.colors)
  const uvs = Float32Array.from(terrain.uvs)
  const indices = Uint32Array.from(terrain.indices)
  const arrays = [positions, normals, colors, uvs, indices, ...Object.values(vegetation)]
  const byteLength = arrays.reduce((sum, array) => sum + array.byteLength, 0)
  return {
    ix,
    iz,
    lod,
    positions,
    normals,
    colors,
    uvs,
    indices,
    vegetation,
    vegetationCount,
    generationMs: performance.now() - start,
    byteLength,
  }
}
export function segmentAtBoundary(ix: number, iz: number) {
  return { x: TILE_ORIGIN + ix * TILE_SIZE, z: TILE_ORIGIN + iz * TILE_SIZE }
}

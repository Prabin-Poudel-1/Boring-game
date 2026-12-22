import {
  heightAt,
  DEFAULT_SEED,
  riverAt,
  nearestRoad,
  inBuilding,
  roads,
  sampleRoad,
  bridges,
  TILE_ORIGIN,
  TILE_SIZE,
} from '../region'
import { field, ramp, woodland } from './field'
import { groundColor } from './surfaceColor'
import { TILE_COUNT, TILE_LAYERS, type TileData, type TileLod, type VegetationData } from './types'
const EDGE_STEP = 4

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
  const lookup = new Map<string, number>()
  function vertex(x: number, z: number) {
    const key = `${x.toFixed(3)},${z.toFixed(3)}`,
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
    uvs.push(x * 0.04, z * 0.04)
    const river = riverAt(z),
      waterEdge = Math.abs(x - river.x) - river.halfWidth
    // Normalized bytes must occupy a full unorm8x4 vertex in WebGPU.
    colors.push(...groundColor(x, y, z, ny, nx, waterEdge, DEFAULT_SEED), 255)
    const id = positions.length / 3 - 1
    lookup.set(key, id)
    return id
  }
  const grid: number[][] = []
  for (let z = 0; z <= n; z++) {
    grid[z] = []
    for (let x = 0; x <= n; x++) grid[z][x] = vertex(x0 + x * step, z0 + z * step)
  }
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      if (step > EDGE_STEP && (x === 0 || x === n - 1 || z === 0 || z === n - 1)) continue
      const a = grid[z][x],
        b = grid[z][x + 1],
        c = grid[z + 1][x],
        d = grid[z + 1][x + 1]
      addIndex(indices, positions, a, c, b)
      addIndex(indices, positions, c, d, b)
    }
  if (step > EDGE_STEP) {
    function stitch(outer: number[], inner: number[]) {
      const outerSegments = outer.length - 1
      const innerSegments = inner.length - 1
      let i = 0,
        j = 0
      while (i < outerSegments || j < innerSegments) {
        const fineNext = i < outerSegments ? (i + 1) / outerSegments : Infinity
        const coarseNext = j < innerSegments ? (j + 1) / innerSegments : Infinity
        if (Math.abs(fineNext - coarseNext) < 1e-8) {
          addIndex(indices, positions, outer[i], inner[j], outer[i + 1])
          addIndex(indices, positions, outer[i + 1], inner[j], inner[j + 1])
          i++
          j++
        } else if (fineNext < coarseNext) {
          addIndex(indices, positions, outer[i], inner[j], outer[i + 1])
          i++
        } else {
          addIndex(indices, positions, outer[i], inner[j], inner[j + 1])
          j++
        }
      }
    }
    const coarseUnits = step / EDGE_STEP
    const innerTop = grid[1].slice(1, n)
    const innerBottom = grid[n - 1].slice(1, n)
    const innerLeft = grid.slice(1, n).map((row) => row[1])
    const innerRight = grid.slice(1, n).map((row) => row[n - 1])
    const top: number[] = [],
      bottom: number[] = [],
      left: number[] = [],
      right: number[] = []
    for (let i = coarseUnits; i <= size / EDGE_STEP - coarseUnits; i++) {
      const f = i * EDGE_STEP
      top.push(vertex(x0 + f, z0))
      bottom.push(vertex(x0 + f, z0 + size))
      left.push(vertex(x0, z0 + f))
      right.push(vertex(x0 + size, z0 + f))
    }
    stitch(top, innerTop)
    stitch(bottom, innerBottom)
    stitch(left, innerLeft)
    stitch(right, innerRight)

    // Fan each corner into the surrounding 4 m border samples. This keeps
    // every tile edge identical across LOD changes without cracks or skirts.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const cx = sx > 0 ? x0 : x0 + size
        const cz = sz > 0 ? z0 : z0 + size
        const corner: number[] = []
        for (let i = 0; i <= coarseUnits; i++) corner.push(vertex(cx + sx * i * EDGE_STEP, cz))
        corner.push(vertex(cx + sx * step, cz + sz * step))
        corner.push(vertex(cx, cz + sz * step))
        for (let i = coarseUnits - 1; i >= 1; i--) corner.push(vertex(cx, cz + sz * i * EDGE_STEP))
        const center = vertex(cx + sx * step * 0.5, cz + sz * step * 0.5)
        for (let i = 0; i < corner.length; i++)
          addIndex(indices, positions, center, corner[i], corner[(i + 1) % corner.length])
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

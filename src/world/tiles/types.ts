export type TileLod = 0 | 1 | 2
export const TILE_SIZE = 256
export const TILE_ORIGIN = -2048
export const TILE_COUNT = 16
export const EDGE_SEGMENTS = 64
export const TILE_LAYERS: Record<TileLod, number> = { 0: 4, 1: 16, 2: 32 }
export const INSTANCE_STRIDE = 6

export const species = ['pine', 'shrub', 'grass', 'rock'] as const
export type Species = (typeof species)[number]
export type VegetationData = Record<Species, Float32Array>

/** All vertex and instance positions are in world metres, including collision vertices. */
export interface TileData {
  ix: number
  iz: number
  lod: TileLod
  positions: Float32Array
  normals: Float32Array
  /** Linear RGBA8, one opaque four-byte value per terrain vertex. */
  colors: Uint8Array
  uvs: Float32Array
  indices: Uint32Array
  /** x, y, z, size in metres, yaw in radians, tint multiplier. */
  vegetation: VegetationData
  vegetationCount: number
  generationMs: number
  byteLength: number
}

export interface TileRequest {
  id: number
  ix: number
  iz: number
  lod: TileLod
}
export type TileResponse = { id: number; data: TileData } | { id: number; error: string }

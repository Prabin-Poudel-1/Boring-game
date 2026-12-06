import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import {
  TILE_COUNT,
  TILE_ORIGIN,
  TILE_SIZE,
  type TileData,
  type TileLod,
  type TileRequest,
  type TileResponse,
} from './types'
import { generateTile } from './generate'
import { makeTileVisual, disposeTileAssets } from './visual'

export interface StreamStats {
  activeTiles: number
  pendingTiles: number
  triangles: number
  vegetation: number
  generatedMs: number
  memoryMB: number
  colliders: number
  drawCalls: number
}
interface LiveTile {
  lod: TileLod
  collider: RAPIER.Collider
  release: () => void
  group: THREE.Group
  data: TileData
  gpuBytes: number
}
type AssignedWorker = Worker & { __himalayaTask?: number; __failed?: boolean }
export const MAX_ACTIVE_TILES = 81
const maxActive = MAX_ACTIVE_TILES,
  workerCount = 2
export class TileManager {
  private readonly workers: AssignedWorker[] = []
  private readonly pending: TileRequest[] = []
  private readonly inFlight = new Map<number, TileRequest>()
  private readonly tiles = new Map<string, LiveTile>()
  private desired = new Map<string, TileLod>()
  private sequence = 0
  private disposed = false
  private workerReady = true
  private fallbackTimer = 0
  private generationMs = 0
  private generated = 0
  constructor(
    private scene: THREE.Scene,
    private world: RAPIER.World,
    private readonly center: THREE.Vector3,
  ) {
    for (let i = 0; i < workerCount; i++) {
      const worker = new Worker(new URL('./tile.worker.ts', import.meta.url), {
        type: 'module',
      }) as AssignedWorker
      worker.onmessage = (event) => this.receive(event.data as TileResponse)
      worker.onerror = () => {
        worker.__failed = true
        worker.terminate()
        const id = worker.__himalayaTask
        const request = id === undefined ? undefined : this.inFlight.get(id)
        if (id !== undefined) this.inFlight.delete(id)
        worker.__himalayaTask = undefined
        if (request) this.pending.unshift(request)
        this.workerReady = this.workers.some((candidate) => !candidate.__failed)
        this.update(this.center.x, this.center.z)
      }
      this.workers.push(worker)
    }
  }
  get ready() {
    const key = this.key(...this.positionTile(this.center.x, this.center.z))
    return this.tiles.get(key)?.lod === this.desired.get(key)
  }
  get activeCount() {
    return this.tiles.size
  }
  hasTileAt(x: number, z: number) {
    const key = this.key(...this.positionTile(x, z))
    return this.tiles.get(key)?.lod === this.desired.get(key)
  }
  update(x: number, z: number) {
    if (this.disposed) return
    const [cx, cz] = this.positionTile(x, z),
      wanted = new Map<string, TileLod>()
    for (let dz = -4; dz <= 4; dz++)
      for (let dx = -4; dx <= 4; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) > 4) continue
        const ix = cx + dx,
          iz = cz + dz
        if (ix < 0 || iz < 0 || ix >= TILE_COUNT || iz >= TILE_COUNT) continue
        const ring = Math.max(Math.abs(dx), Math.abs(dz)),
          lod: TileLod = ring <= 1 ? 0 : ring <= 3 ? 1 : 2
        wanted.set(this.key(ix, iz), lod)
      }
    this.desired = wanted
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const request = this.pending[i]
      if (wanted.get(this.key(request.ix, request.iz)) !== request.lod) this.pending.splice(i, 1)
    }
    for (const [key, tile] of this.tiles) if (!wanted.has(key)) this.unload(key, tile)
    const requests: { ix: number; iz: number; lod: TileLod; distance: number }[] = []
    for (const [key, lod] of wanted)
      if (
        this.tiles.get(key)?.lod !== lod &&
        !this.pending.some((t) => this.key(t.ix, t.iz) === key && t.lod === lod) &&
        ![...this.inFlight.values()].some((t) => this.key(t.ix, t.iz) === key && t.lod === lod)
      ) {
        const [ix, iz] = key.split(',').map(Number)
        requests.push({ ix, iz, lod, distance: Math.hypot(ix - cx, iz - cz) })
      }
    requests.sort((a, b) => a.distance - b.distance)
    for (const item of requests) {
      const request = { id: ++this.sequence, ix: item.ix, iz: item.iz, lod: item.lod }
      this.pending.push(request)
    }
    const transitions = [...wanted].filter(
      ([key, lod]) => this.tiles.has(key) && this.tiles.get(key)!.lod !== lod,
    ).length
    const tileBudget = maxActive + Math.min(16, transitions)
    while (
      this.tiles.size + this.inFlight.size < tileBudget &&
      this.inFlight.size < Math.max(1, this.workers.filter((worker) => !worker.__failed).length) &&
      this.pending.length
    ) {
      const request = this.pending.shift()!
      this.dispatch(request)
    }
  }
  private dispatch(request: TileRequest) {
    if (this.workerReady) {
      const worker = this.workers.find((w) => !w.__failed && w.__himalayaTask === undefined)
      if (worker) {
        ;(worker as AssignedWorker).__himalayaTask = request.id
        this.inFlight.set(request.id, request)
        worker.postMessage(request)
        return
      }
    }
    this.inFlight.set(request.id, request)
    // Time-slice generation in fallback browsers where module workers are blocked.
    requestAnimationFrame(() => {
      if (!this.disposed) {
        const data = generateTile(request.ix, request.iz, request.lod)
        this.receive({ id: request.id, data })
      }
    })
  }
  private receive(response: TileResponse) {
    if (this.disposed) return
    const request = response.id === -1 ? this.pending.shift() : this.inFlight.get(response.id)
    if (!request) return
    this.inFlight.delete(response.id)
    for (const worker of this.workers)
      if ((worker as AssignedWorker).__himalayaTask === response.id)
        (worker as AssignedWorker).__himalayaTask = undefined
    if ('error' in response) {
      console.warn('Tile generation failed', response.error)
      return
    }
    const data = response.data,
      key = this.key(data.ix, data.iz)
    if (this.desired.get(key) !== data.lod) {
      this.update(this.center.x, this.center.z)
      return
    }
    const previous = this.tiles.get(key)
    if (previous) this.unload(key, previous)
    const visual = makeTileVisual(data),
      colliderDesc = RAPIER.ColliderDesc.trimesh(data.positions, data.indices)
    const collider = this.world.createCollider(colliderDesc.setFriction(0.12).setRestitution(0.02))
    this.scene.add(visual.group)
    this.tiles.set(key, {
      lod: data.lod,
      collider,
      data,
      group: visual.group,
      release: visual.dispose,
      gpuBytes: visual.gpuBytes,
    })
    this.generated++
    this.generationMs += data.generationMs
    // If a player crossed a boundary while this tile was being generated, immediately reconcile.
    if (!this.desired.has(key)) {
      const tile = this.tiles.get(key)
      if (tile) this.unload(key, tile)
    }
    this.update(this.center.x, this.center.z)
  }
  private unload(key: string, tile: LiveTile) {
    this.world.removeCollider(tile.collider, true)
    this.scene.remove(tile.group)
    tile.release()
    this.tiles.delete(key)
  }
  stats(drawCalls: number): StreamStats {
    let triangles = 0,
      vegetation = 0,
      bytes = 0
    for (const tile of this.tiles.values()) {
      triangles += tile.data.indices.length / 3
      vegetation += tile.data.vegetationCount
      bytes += tile.data.byteLength + tile.gpuBytes
    }
    return {
      activeTiles: this.tiles.size,
      pendingTiles: this.pending.length + this.inFlight.size,
      triangles,
      vegetation,
      generatedMs: this.generated ? this.generationMs / this.generated : 0,
      memoryMB: bytes / 1048576,
      colliders: this.tiles.size,
      drawCalls,
    }
  }
  private key(ix: number, iz: number) {
    return `${ix},${iz}`
  }
  private positionTile(x: number, z: number) {
    return [
      Math.floor((x - TILE_ORIGIN) / TILE_SIZE),
      Math.floor((z - TILE_ORIGIN) / TILE_SIZE),
    ] as const
  }
  dispose() {
    this.disposed = true
    for (const worker of this.workers) worker.terminate()
    for (const [key, tile] of [...this.tiles]) this.unload(key, tile)
    this.pending.length = 0
    this.inFlight.clear()
    this.desired.clear()
    disposeTileAssets()
  }
}

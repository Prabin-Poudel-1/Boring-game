import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { FIXED_STEP } from '../../config/simulation'
import {
  START_SPAWN,
  WORLD_BOUNDS,
  DEFAULT_SEED,
  heightAt,
  nearestRoad,
  bridges,
  sampleRoad,
  roads,
  spawns,
  type Spawn,
} from '../../world/region'
import { createWorldFeatures, type WorldCollider } from '../../world/features'
import { TileManager, type StreamStats } from '../../world/tiles/TileManager'

export interface DriveInput {
  forward: number
  steer: number
  boost: boolean
  brake: boolean
}
export interface Pose {
  x: number
  y: number
  z: number
  heading: number
  distance: number
}
const CLEARANCE = 0.46
const IDLE: DriveInput = { forward: 0, steer: 0, boost: false, brake: false }
let wasm: Promise<void> | undefined
export class TestWorld {
  readonly world: RAPIER.World
  readonly body: RAPIER.RigidBody
  readonly previous = new Vector3()
  readonly position = new Vector3()
  readonly stream: TileManager
  readonly start: Spawn = START_SPAWN
  readonly colliderStats: WorldCollider[]
  heading = 0
  previousHeading = 0
  pitch = 0
  previousPitch = 0
  speed = 0
  distance = 0
  private freeCamera = false
  private features: ReturnType<typeof createWorldFeatures>
  static async create(scene: import('three').Scene, spawn = START_SPAWN) {
    await (wasm ??= RAPIER.init())
    return new TestWorld(scene, spawn)
  }
  private constructor(scene: import('three').Scene, spawn: Spawn) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    this.world.timestep = FIXED_STEP
    const bounds = WORLD_BOUNDS,
      width = bounds.maxX - bounds.minX,
      depth = bounds.maxZ - bounds.minZ
    for (const x of [bounds.minX, bounds.maxX])
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.6, 600, depth / 2).setTranslation(
          x,
          0,
          (bounds.minZ + bounds.maxZ) / 2,
        ),
      )
    for (const z of [bounds.minZ, bounds.maxZ])
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(width / 2, 600, 0.6).setTranslation(
          (bounds.minX + bounds.maxX) / 2,
          0,
          z,
        ),
      )
    this.features = createWorldFeatures(scene)
    this.colliderStats = this.features.colliders
    for (const collider of this.colliderStats) {
      const halfYaw = collider.yaw / 2,
        halfPitch = (collider.pitch ?? 0) / 2,
        rotation = {
          x: Math.cos(halfYaw) * Math.sin(halfPitch),
          y: Math.sin(halfYaw) * Math.cos(halfPitch),
          z: -Math.sin(halfYaw) * Math.sin(halfPitch),
          w: Math.cos(halfYaw) * Math.cos(halfPitch),
        }
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(collider.hx, collider.hy, collider.hz)
          .setTranslation(collider.x, collider.y, collider.z)
          .setRotation(rotation)
          .setFriction(collider.kind === 'bridge' ? 0.12 : 0.75),
      )
    }
    this.position.set(spawn.x, spawn.y + CLEARANCE + 0.12, spawn.z)
    this.previous.copy(this.position)
    this.heading = spawn.heading
    this.previousHeading = this.heading
    this.body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true),
    )
    this.world.createCollider(
      RAPIER.ColliderDesc.roundCuboid(0.79, 0.33, 1.44, 0.13)
        .setMass(1200)
        .setFriction(0.12)
        .setRestitution(0),
      this.body,
    )
    this.stream = new TileManager(scene, this.world, this.position)
    this.stream.update(this.position.x, this.position.z)
    this.restore(this.snapshot())
  }
  async waitForSpawnTile() {
    await this.waitForTileAt(this.position.x, this.position.z)
  }
  async waitForTileAt(x: number, z: number) {
    this.stream.update(x, z)
    while (!this.stream.hasTileAt(x, z)) {
      if (this.disposed) throw new Error('World initialization cancelled')
      await new Promise((resolve) => setTimeout(resolve, 16))
    }
  }
  get disposed() {
    return this.isDisposed
  }
  private isDisposed = false
  snapshot(): Pose {
    const { x, y, z } = this.position
    return { x, y, z, heading: this.heading, distance: this.distance }
  }
  restore(p: Pose) {
    this.body.setTranslation(p, true)
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    this.heading = this.previousHeading = p.heading
    this.pitch = this.previousPitch = this.surfacePitch(p.x, p.z, p.heading)
    this.body.setRotation(
      this.rotation(p.heading, this.pitch),
      true,
    )
    this.previous.set(p.x, p.y, p.z)
    this.position.copy(this.previous)
    this.speed = 0
    this.distance = p.distance
    this.stream?.update(p.x, p.z)
  }
  resetToSpawn(spawn: Spawn = this.start) {
    this.freeCamera = false
    this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
    this.restore({
      x: spawn.x,
      y: spawn.y + CLEARANCE + 0.12,
      z: spawn.z,
      heading: spawn.heading,
      distance: 0,
    })
  }
  setFreeCamera(enabled: boolean) {
    if (enabled === this.freeCamera) return
    this.freeCamera = enabled
    if (enabled) {
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
      this.body.setBodyType(RAPIER.RigidBodyType.Fixed, true)
    } else this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
  }
  step(input: DriveInput = IDLE) {
    if (this.freeCamera) {
      this.features.update(FIXED_STEP)
      return
    }
    this.previous.copy(this.position)
    this.previousHeading = this.heading
    this.previousPitch = this.pitch
    const v = this.body.linvel(),
      longitudinal = v.x * Math.sin(this.heading) - v.z * Math.cos(this.heading)
    const target = input.brake ? 0 : input.forward * (input.forward < 0 ? 5 : input.boost ? 24 : 15)
    const rate = input.brake ? 20 : input.forward ? 7 : 2.8
    const speed =
      longitudinal +
      Math.max(-rate * FIXED_STEP, Math.min(rate * FIXED_STEP, target - longitudinal))
    this.heading +=
      input.steer * Math.sign(speed) * Math.min(1.16, Math.abs(speed) * 0.17) * FIXED_STEP
    this.pitch = this.surfacePitch(this.position.x, this.position.z, this.heading)
    this.body.setRotation(this.rotation(this.heading, this.pitch), true)
    this.body.setLinvel(
      { x: Math.sin(this.heading) * speed, y: v.y, z: -Math.cos(this.heading) * speed },
      true,
    )
    this.world.step()
    const p = this.body.translation()
    this.position.set(p.x, p.y, p.z)
    this.pitch = this.surfacePitch(p.x, p.z, this.heading)
    this.distance += Math.hypot(p.x - this.previous.x, p.z - this.previous.z)
    const actual = this.body.linvel()
    this.speed = actual.x * Math.sin(this.heading) - actual.z * Math.cos(this.heading)
    this.stream.update(this.position.x, this.position.z)
    this.features.update(FIXED_STEP)
  }
  private rotation(heading: number, pitch: number) {
    const halfYaw = -heading / 2,
      halfPitch = pitch / 2
    return {
      x: Math.cos(halfYaw) * Math.sin(halfPitch),
      y: Math.sin(halfYaw) * Math.cos(halfPitch),
      z: -Math.sin(halfYaw) * Math.sin(halfPitch),
      w: Math.cos(halfYaw) * Math.cos(halfPitch),
    }
  }
  private surfacePitch(x: number, z: number, heading: number) {
    const dx = Math.sin(heading),
      dz = -Math.cos(heading),
      near = nearestRoad(x, z, 30)
    if (near && bridges.some((bridge) => bridge.roadId === near.road.id && near.s >= bridge.startS - 10 && near.s <= bridge.endS + 10)) {
      const a = sampleRoad(near.road, Math.max(0, near.s - 1.4)),
        b = sampleRoad(near.road, Math.min(near.road.length, near.s + 1.4)),
        roadX = b.x - a.x,
        roadZ = b.z - a.z,
        alignment = (roadX * dx + roadZ * dz) / (Math.hypot(roadX, roadZ) || 1)
      if (Math.abs(alignment) > 0.7)
        return Math.atan2((b.y - a.y) * Math.sign(alignment), Math.hypot(roadX, roadZ))
    }
    const a = heightAt(x - dx * 1.4, z - dz * 1.4),
      b = heightAt(x + dx * 1.4, z + dz * 1.4)
    return Math.atan2(b - a, 2.8)
  }
  updateExploration(x: number, z: number, dt: number) {
    this.stream.update(x, z)
    this.features.update(dt)
  }
  cameraDistance(start: Vector3, direction: Vector3, distance: number) {
    const hit = this.world.castRay(
      new RAPIER.Ray(start, direction),
      distance,
      true,
      undefined,
      undefined,
      undefined,
      this.body,
    )
    return hit ? Math.max(0.25, hit.timeOfImpact - 0.32) : distance
  }
  stats(drawCalls: number): StreamStats {
    const stats = this.stream.stats(drawCalls)
    return { ...stats, colliders: stats.colliders + this.colliderStats.length + 5 }
  }
  dispose() {
    if (this.isDisposed) return
    this.isDisposed = true
    this.stream.dispose()
    this.features.dispose()
    this.world.free()
  }
}
export const BODY_CLEARANCE = CLEARANCE
export const REGION_SEED = DEFAULT_SEED
export const REGION_ROADS = roads
export { heightAt }

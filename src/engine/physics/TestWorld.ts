import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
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
  type Spawn,
} from '../../world/region'
import { createWorldFeatures, type WorldCollider } from '../../world/features'
import { TileManager, type StreamStats } from '../../world/tiles/TileManager'
import { VehicleController, VEHICLE_SUBSTEPS } from '../vehicle/vehicle'
import { BODY_RIDE_HEIGHT } from '../vehicle/spec'
import type {
  DriveMode,
  VehicleControlInput,
  VehiclePresetId,
  VehicleTelemetry,
} from '../vehicle/types'

export interface DriveInput {
  forward: number
  steer: number
  boost: boolean
  brake: boolean
  handbrake?: boolean
}
export interface Pose {
  x: number
  y: number
  z: number
  heading: number
  distance: number
  driveMode?: DriveMode
  presetId?: VehiclePresetId
}
const CLEARANCE = BODY_RIDE_HEIGHT
const IDLE: DriveInput = { forward: 0, steer: 0, boost: false, brake: false, handbrake: false }
let wasm: Promise<void> | undefined

export class TestWorld {
  readonly world: RAPIER.World
  readonly vehicle: VehicleController
  readonly body: RAPIER.RigidBody
  readonly previous = new Vector3()
  readonly position = new Vector3()
  readonly previousQuaternion = new Quaternion()
  readonly quaternion = new Quaternion()
  readonly stream: TileManager
  readonly start: Spawn = START_SPAWN
  readonly colliderStats: WorldCollider[]
  heading = 0
  previousHeading = 0
  pitch = 0
  previousPitch = 0
  roll = 0
  previousRoll = 0
  speed = 0
  distance = 0
  private freeCamera = false
  private features: ReturnType<typeof createWorldFeatures>
  private isDisposed = false

  static async create(
    scene: import('three').Scene,
    spawn = START_SPAWN,
    preset: VehiclePresetId = 'utility',
  ) {
    await (wasm ??= RAPIER.init())
    return new TestWorld(scene, spawn, preset)
  }

  private constructor(
    scene: import('three').Scene,
    spawn: Spawn,
    preset: VehiclePresetId,
  ) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    this.world.timestep = FIXED_STEP / VEHICLE_SUBSTEPS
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
      const friction = collider.kind === 'bridge' ? 0.85 : collider.kind === 'barrier' ? 0.35 : 0.72
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(collider.hx, collider.hy, collider.hz)
          .setTranslation(collider.x, collider.y, collider.z)
          .setRotation(rotation)
          .setFriction(friction),
      )
    }
    this.vehicle = new VehicleController(
      this.world,
      preset,
      spawn.x,
      spawn.y + CLEARANCE + 0.08,
      spawn.z,
      spawn.heading,
    )
    this.body = this.vehicle.body
    this.syncFromVehicle()
    this.stream = new TileManager(scene, this.world, this.position)
    this.stream.update(this.position.x, this.position.z)
    this.restore(this.snapshot())
  }

  private syncFromVehicle() {
    this.previous.copy(this.vehicle.previousPosition)
    this.position.copy(this.vehicle.position)
    this.previousQuaternion.copy(this.vehicle.previousQuaternion)
    this.quaternion.copy(this.vehicle.quaternion)
    this.previousHeading = this.vehicle.previousHeading
    this.heading = this.vehicle.heading
    this.previousPitch = this.vehicle.previousPitch
    this.pitch = this.vehicle.pitch
    this.previousRoll = this.vehicle.previousRoll
    this.roll = this.vehicle.roll
    this.speed = this.vehicle.speed
    this.distance = this.vehicle.distance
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

  get driveMode(): DriveMode {
    return this.vehicle.driveMode
  }

  get presetId(): VehiclePresetId {
    return this.vehicle.presetId
  }

  setDriveMode(mode: DriveMode) {
    this.vehicle.setDriveMode(mode)
  }

  cycleDriveMode(): DriveMode {
    return this.vehicle.cycleDriveMode()
  }

  setPreset(presetId: VehiclePresetId) {
    this.vehicle.setPreset(presetId)
  }

  recoverVehicle() {
    // An overturned chassis on the bank can roll straight back over if
    // lifted in place. Keep the trip and the driver's direction of travel.
    const near = nearestRoad(this.position.x, this.position.z, 12)
    if (near && Math.abs(this.roll) > Math.PI / 3) {
      const reverse = Math.cos(this.heading - near.dz) < 0
      this.restore({
        ...this.snapshot(),
        x: near.x,
        y: near.y + CLEARANCE + 0.18,
        z: near.z,
        heading: near.dz + (reverse ? Math.PI : 0),
      })
      return
    }
    this.vehicle.recoverUpright(0.75)
    this.syncFromVehicle()
  }

  vehicleTelemetry(): VehicleTelemetry {
    return this.vehicle.telemetry()
  }

  snapshot(): Pose {
    const snap = this.vehicle.snapshot()
    return {
      x: snap.x,
      y: snap.y,
      z: snap.z,
      heading: snap.heading,
      distance: snap.distance,
      driveMode: snap.driveMode,
      presetId: snap.presetId,
    }
  }

  restore(p: Pose) {
    const pitch = this.surfacePitch(p.x, p.z, p.heading)
    this.vehicle.restore({
      x: p.x,
      y: p.y,
      z: p.z,
      heading: p.heading,
      pitch,
      roll: 0,
      distance: p.distance,
      driveMode: p.driveMode,
      presetId: p.presetId,
    })
    this.syncFromVehicle()
    this.stream?.update(p.x, p.z)
  }

  async restoreCheckpoint(pose: Pose) {
    // Worker completions reconcile the stream against the vehicle position.
    // Move that anchor before waiting, while the simulation clock is stopped.
    this.setFreeCamera(false)
    this.restore(pose)
    await this.waitForSpawnTile()
  }

  resetToSpawn(spawn: Spawn = this.start) {
    this.freeCamera = false
    this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
    this.restore({
      x: spawn.x,
      y: spawn.y + CLEARANCE + 0.08,
      z: spawn.z,
      heading: spawn.heading,
      distance: 0,
      driveMode: this.vehicle.driveMode,
      presetId: this.vehicle.presetId,
    })
  }

  setFreeCamera(enabled: boolean) {
    if (enabled === this.freeCamera) return
    this.freeCamera = enabled
    if (enabled) {
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
      this.body.setBodyType(RAPIER.RigidBodyType.Fixed, true)
    } else this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
  }

  private mapInput(input: DriveInput): VehicleControlInput {
    const forward = Math.max(-1, Math.min(1, input.forward))
    const wantsReverse = !input.brake && forward < 0
    return {
      throttle: input.brake ? 0 : forward > 0 ? forward : 0,
      brake: input.brake ? 1 : wantsReverse ? -forward : 0,
      reverse: wantsReverse,
      steer: Math.max(-1, Math.min(1, input.steer)),
      handbrake: Boolean(input.handbrake),
      boost: input.boost,
    }
  }

  step(input: DriveInput = IDLE) {
    if (this.freeCamera) {
      this.features.update(FIXED_STEP)
      return
    }
    this.vehicle.step(this.mapInput(input), FIXED_STEP)
    this.syncFromVehicle()
    this.stream.update(this.position.x, this.position.z)
    this.features.update(FIXED_STEP)
  }

  private surfacePitch(x: number, z: number, heading: number) {
    const dx = Math.sin(heading),
      dz = -Math.cos(heading),
      near = nearestRoad(x, z, 30)
    if (
      near &&
      bridges.some(
        (bridge) =>
          bridge.roadId === near.road.id && near.s >= bridge.startS - 10 && near.s <= bridge.endS + 10,
      )
    ) {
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

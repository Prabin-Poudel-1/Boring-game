import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { FIXED_STEP } from '../../config/simulation'
import { heightAt, roadCenter, START_Z, WORLD_BOUNDS } from '../../world/landscape'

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
  heading = 0
  previousHeading = 0
  speed = 0
  distance = 0
  static async create() {
    await (wasm ??= RAPIER.init())
    return new TestWorld()
  }
  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    this.world.timestep = FIXED_STEP
    const { minX, maxX, minZ, maxZ } = WORLD_BOUNDS
    const width = maxX - minX,
      depth = maxZ - minZ
    const nx = Math.ceil(width / 2),
      nz = Math.ceil(depth / 2)
    const heights = new Float32Array((nx + 1) * (nz + 1))
    for (let ix = 0; ix <= nx; ix++)
      for (let iz = 0; iz <= nz; iz++) {
        heights[ix * (nz + 1) + iz] = heightAt(minX + (width * ix) / nx, minZ + (depth * iz) / nz)
      }
    const ground = RAPIER.ColliderDesc.heightfield(nz, nx, heights, { x: width, y: 1, z: depth })
    this.world.createCollider(
      ground.setTranslation((minX + maxX) / 2, 0, (minZ + maxZ) / 2).setFriction(0.08),
    )
    for (const x of [minX, maxX])
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.5, 300, depth / 2).setTranslation(x, 0, (minZ + maxZ) / 2),
      )
    for (const z of [minZ, maxZ])
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(width / 2, 300, 0.5).setTranslation((minX + maxX) / 2, 0, z),
      )
    this.body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true),
    )
    this.world.createCollider(
      RAPIER.ColliderDesc.roundCuboid(0.79, 0.33, 1.44, 0.13)
        .setMass(1200)
        .setFriction(0.1)
        .setRestitution(0),
      this.body,
    )
    this.restore(this.spawn())
  }
  spawn(): Pose {
    const z = START_Z,
      x = roadCenter(z)
    return {
      x,
      z,
      y: heightAt(x, z) + CLEARANCE + 0.12,
      heading: Math.atan2(roadCenter(z - 1) - x, 1),
      distance: 0,
    }
  }
  snapshot(): Pose {
    const { x, y, z } = this.position
    return { x, y, z, heading: this.heading, distance: this.distance }
  }
  restore(p: Pose) {
    this.body.setTranslation(p, true)
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    this.heading = this.previousHeading = p.heading
    this.body.setRotation(
      { x: 0, y: -Math.sin(p.heading / 2), z: 0, w: Math.cos(p.heading / 2) },
      true,
    )
    this.previous.set(p.x, p.y, p.z)
    this.position.copy(this.previous)
    this.speed = 0
    this.distance = p.distance
  }
  step(input: DriveInput = IDLE) {
    this.previous.copy(this.position)
    this.previousHeading = this.heading
    const v = this.body.linvel()
    const longitudinal = v.x * Math.sin(this.heading) - v.z * Math.cos(this.heading)
    const target = input.brake ? 0 : input.forward * (input.forward < 0 ? 5 : input.boost ? 24 : 15)
    const rate = input.brake ? 20 : input.forward ? 7 : 2.8
    const speed =
      longitudinal +
      Math.max(-rate * FIXED_STEP, Math.min(rate * FIXED_STEP, target - longitudinal))
    this.heading +=
      input.steer * Math.sign(speed) * Math.min(1.16, Math.abs(speed) * 0.17) * FIXED_STEP
    this.body.setRotation(
      { x: 0, y: -Math.sin(this.heading / 2), z: 0, w: Math.cos(this.heading / 2) },
      true,
    )
    this.body.setLinvel(
      { x: Math.sin(this.heading) * speed, y: v.y, z: -Math.cos(this.heading) * speed },
      true,
    )
    this.world.step()
    const p = this.body.translation()
    this.position.set(p.x, p.y, p.z)
    this.distance += Math.hypot(p.x - this.previous.x, p.z - this.previous.z)
    const actual = this.body.linvel()
    this.speed = actual.x * Math.sin(this.heading) - actual.z * Math.cos(this.heading)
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
  dispose() {
    this.world.free()
  }
}
export const BODY_CLEARANCE = CLEARANCE

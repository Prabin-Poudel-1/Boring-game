import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { heightAt, WORLD_BOUNDS } from '../../world/landscape'
import type { CameraMode } from '../../state/game'
import type { Controls } from '../input/Controls'
import type { TestWorld } from '../physics/TestWorld'

export class CameraRig {
  readonly camera = new PerspectiveCamera(56, 1, 0.12, 2200)
  private mode: CameraMode = 'Follow'
  private yaw = -0.2
  private pitch = 0.28
  private distance = 8.9
  private freeYaw = 0
  private freePitch = 0
  private freeFov = 56
  private focus = new Vector3()
  private desired = new Vector3()
  private direction = new Vector3()
  private eye = new Vector3()
  viewHeading = 0
  update(
    dt: number,
    mode: CameraMode,
    position: Vector3,
    heading: number,
    input: Controls,
    physics: TestWorld,
    snap = false,
  ) {
    if (mode !== this.mode) {
      this.camera.getWorldDirection(this.direction)
      this.freeYaw = Math.atan2(this.direction.x, -this.direction.z)
      this.freePitch = Math.asin(this.direction.y)
      this.mode = mode
      this.camera.fov = mode === 'Follow' ? 56 : this.freeFov
      this.camera.updateProjectionMatrix()
    }
    const blend = snap ? 1 : 1 - Math.exp(-dt * 9)
    const { minX, maxX, minZ, maxZ } = WORLD_BOUNDS
    if (mode === 'Follow') {
      this.yaw -= input.orbitX * 0.005
      this.pitch = MathUtils.clamp(this.pitch + input.orbitY * 0.004, -0.1, 1.15)
      this.distance = MathUtils.clamp(this.distance + input.zoom * 0.6, 3, 19)
      const angle = heading + this.yaw
      this.focus.copy(position)
      this.focus.y += 0.9
      this.direction.set(
        -Math.sin(angle) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(angle) * Math.cos(this.pitch),
      )
      this.desired
        .copy(this.focus)
        .addScaledVector(
          this.direction,
          physics.cameraDistance(this.focus, this.direction, this.distance),
        )
      this.camera.position.lerp(this.desired, blend)
      // Recheck the interpolated segment as the camera swings around slopes.
      this.direction.subVectors(this.camera.position, this.focus)
      const length = this.direction.length()
      if (length > 0.001) {
        this.direction.divideScalar(length)
        this.camera.position
          .copy(this.focus)
          .addScaledVector(
            this.direction,
            physics.cameraDistance(this.focus, this.direction, length),
          )
      }
      this.camera.position.y = Math.max(
        heightAt(this.camera.position.x, this.camera.position.z) + 0.35,
        this.camera.position.y,
      )
      this.desired
        .copy(this.focus)
        .addScaledVector(this.direction.set(Math.sin(angle), 0, -Math.cos(angle)), 2.8)
      this.desired.y += 0.75
      this.eye.lerp(this.desired, blend)
      this.camera.lookAt(this.eye)
    } else {
      this.freeYaw += input.orbitX * 0.004
      this.freePitch = MathUtils.clamp(this.freePitch - input.orbitY * 0.004, -1.4, 1.4)
      this.freeFov = MathUtils.clamp(this.freeFov + input.zoom * 3, 28, 85)
      if (this.freeFov !== this.camera.fov) {
        this.camera.fov = this.freeFov
        this.camera.updateProjectionMatrix()
      }
      this.direction.set(
        Math.sin(this.freeYaw) * Math.cos(this.freePitch),
        Math.sin(this.freePitch),
        -Math.cos(this.freeYaw) * Math.cos(this.freePitch),
      )
      const travel = input.brake
        ? 0
        : ((input.boost ? 27 : 10) * dt) / Math.max(1, Math.hypot(input.forward, input.steer))
      this.camera.position.addScaledVector(this.direction, input.forward * travel)
      this.camera.position.x += Math.cos(this.freeYaw) * input.steer * travel
      this.camera.position.z += Math.sin(this.freeYaw) * input.steer * travel
      const p = this.camera.position
      p.x = MathUtils.clamp(p.x, minX + 1, maxX - 1)
      p.z = MathUtils.clamp(p.z, minZ + 1, maxZ - 1)
      p.y = MathUtils.clamp(p.y, heightAt(p.x, p.z) + 0.65, 350)
      this.camera.lookAt(this.desired.copy(p).add(this.direction))
    }
    this.camera.getWorldDirection(this.direction)
    this.viewHeading = Math.atan2(this.direction.x, -this.direction.z)
    input.orbitX = input.orbitY = input.zoom = 0
  }
}

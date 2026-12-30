import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { heightAt, WORLD_BOUNDS } from '../../world/region'
import type { CameraMode } from '../../state/game'
import type { Controls } from '../input/Controls'
import type { TestWorld } from '../physics/TestWorld'
import { CAMERA_PRESETS } from './modes'

export class CameraRig {
  readonly camera = new PerspectiveCamera(56, 1, 0.12, 3600)
  private mode: CameraMode = 'Follow'
  private yaw = -0.18
  private pitch = 0.27
  private distance = 8.6
  private freeYaw = 0
  private freePitch = 0
  private freeFov = 56
  private focus = new Vector3()
  private desired = new Vector3()
  private direction = new Vector3()
  private eye = new Vector3()
  private forward = new Vector3()
  private right = new Vector3()
  private up = new Vector3()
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
      this.freePitch = Math.asin(Math.max(-1, Math.min(1, this.direction.y)))
      this.mode = mode
      if (mode === 'Free') {
        this.camera.fov = this.freeFov
      } else {
        const preset = CAMERA_PRESETS[mode]
        this.pitch = preset.pitch
        this.distance = preset.distance
        this.yaw = mode === 'Wheel' ? Math.PI * 0.52 : -0.18
        this.camera.fov = preset.fov
      }
      this.camera.updateProjectionMatrix()
    }
    const blend = snap ? 1 : 1 - Math.exp(-dt * 9)
    const { minX, maxX, minZ, maxZ } = WORLD_BOUNDS
    const speedAbs = Math.abs(physics.speed)

    if (mode === 'Follow' || mode === 'ChaseFar') {
      const preset = CAMERA_PRESETS[mode]
      this.yaw -= input.orbitX * 0.005
      this.pitch = MathUtils.clamp(this.pitch + input.orbitY * 0.004, -0.08, 1.15)
      this.distance = MathUtils.clamp(
        this.distance + input.zoom * 0.65,
        preset.minDistance,
        preset.maxDistance,
      )
      const portrait = MathUtils.clamp(1 - this.camera.aspect, 0, 0.65)
      const targetFov = Math.min(72, preset.fov + speedAbs * preset.speedFovGain) + 32 * portrait
      if (Math.abs(targetFov - this.camera.fov) > 0.05) {
        this.camera.fov = MathUtils.lerp(this.camera.fov, targetFov, blend)
        this.camera.updateProjectionMatrix()
      }
      const turnLead = MathUtils.clamp(input.steer * 0.16 * Math.min(1, speedAbs / 12), -0.18, 0.18)
      const angle = heading + this.yaw - turnLead
      this.focus.copy(position)
      this.focus.y += preset.focusHeight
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
        .addScaledVector(this.direction.set(Math.sin(angle), 0, -Math.cos(angle)), preset.lookAhead)
      this.desired.y += 0.65
      this.eye.lerp(this.desired, blend)
      this.camera.lookAt(this.eye)
    } else if (mode === 'Hood') {
      const preset = CAMERA_PRESETS.Hood
      const targetFov = MathUtils.clamp(preset.fov + speedAbs * preset.speedFovGain, preset.fov, 76)
      if (Math.abs(targetFov - this.camera.fov) > 0.05) {
        this.camera.fov = MathUtils.lerp(this.camera.fov, targetFov, blend)
        this.camera.updateProjectionMatrix()
      }
      this.forward.set(0, 0, -1).applyQuaternion(physics.quaternion)
      this.right.set(1, 0, 0).applyQuaternion(physics.quaternion)
      this.up.set(0, 1, 0).applyQuaternion(physics.quaternion)
      const headBob = Math.sin(physics.distance * 1.4) * Math.min(0.015, speedAbs * 0.0012)
      this.desired
        .copy(position)
        .addScaledVector(this.forward, 0.35)
        .addScaledVector(this.right, -0.32)
        .addScaledVector(this.up, preset.focusHeight + headBob)
      this.camera.position.copy(this.desired)
      this.eye.copy(this.desired).addScaledVector(this.forward, preset.lookAhead)
      this.eye.y -= 1.0
      this.camera.lookAt(this.eye)
    } else if (mode === 'Wheel') {
      const preset = CAMERA_PRESETS.Wheel
      this.yaw -= input.orbitX * 0.004
      this.pitch = MathUtils.clamp(this.pitch + input.orbitY * 0.003, -0.05, 0.65)
      this.distance = MathUtils.clamp(
        this.distance + input.zoom * 0.3,
        preset.minDistance,
        preset.maxDistance,
      )
      this.forward.set(0, 0, -1).applyQuaternion(physics.quaternion)
      this.right.set(1, 0, 0).applyQuaternion(physics.quaternion)
      this.focus
        .copy(position)
        .addScaledVector(this.forward, 0.85)
        .addScaledVector(this.right, -0.82)
      this.focus.y -= 0.15
      const angle = heading + this.yaw
      this.direction.set(
        -Math.sin(angle) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(angle) * Math.cos(this.pitch),
      )
      this.desired
        .copy(this.focus)
        .addScaledVector(this.direction, physics.cameraDistance(this.focus, this.direction, this.distance))
      this.camera.position.lerp(this.desired, blend)
      this.camera.position.y = Math.max(
        heightAt(this.camera.position.x, this.camera.position.z) + 0.28,
        this.camera.position.y,
      )
      this.eye.copy(this.focus).addScaledVector(this.forward, 0.35)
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

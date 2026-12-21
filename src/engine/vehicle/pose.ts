import { Quaternion, Vector3 } from 'three'
import type { VehicleController } from './vehicle'

export interface InterpolatedPose {
  position: Vector3
  quaternion: Quaternion
  heading: number
  pitch: number
  roll: number
}

function lerpAngle(a: number, b: number, t: number): number {
  const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a))
  return a + delta * t
}

export function interpolateVehiclePose(
  vehicle: VehicleController,
  alpha: number,
  outPosition: Vector3,
  outQuaternion: Quaternion,
): InterpolatedPose {
  const clamped = Math.max(0, Math.min(1, alpha))
  outPosition.lerpVectors(vehicle.previousPosition, vehicle.position, clamped)
  outQuaternion.slerpQuaternions(vehicle.previousQuaternion, vehicle.quaternion, clamped)
  return {
    position: outPosition,
    quaternion: outQuaternion,
    heading: lerpAngle(vehicle.previousHeading, vehicle.heading, clamped),
    pitch: lerpAngle(vehicle.previousPitch, vehicle.pitch, clamped),
    roll: lerpAngle(vehicle.previousRoll, vehicle.roll, clamped),
  }
}

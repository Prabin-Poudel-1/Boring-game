import type { VehiclePresetId, VehicleSpec, WheelSpec } from './types'

export const BODY_RIDE_HEIGHT = 0.72
export const WHEEL_RADIUS = 0.402
export const WHEEL_HALF_TRACK = 0.8
export const FRONT_AXLE_Z = -1.08
export const REAR_AXLE_Z = 1.09
export const SUSPENSION_REST_LENGTH = 0.31
export const STATIC_WHEEL_LOCAL_Y = WHEEL_RADIUS - BODY_RIDE_HEIGHT
export const CHASSIS_COLLIDER_OFFSET_Y = 0.16

export function createWheelSpecs(
  frontSpring: number,
  rearSpring: number,
  bumpDamping: number,
  reboundDamping: number,
): WheelSpec[] {
  const staticSagFront = (1520 * 9.81 * 0.26) / frontSpring
  const staticSagRear = (1520 * 9.81 * 0.24) / rearSpring
  const frontHardpointY = STATIC_WHEEL_LOCAL_Y + SUSPENSION_REST_LENGTH - staticSagFront
  const rearHardpointY = STATIC_WHEEL_LOCAL_Y + SUSPENSION_REST_LENGTH - staticSagRear
  const base = {
    radius: WHEEL_RADIUS,
    width: 0.255,
    restLength: SUSPENSION_REST_LENGTH,
    maxJounce: 0.24,
    maxDroop: SUSPENSION_REST_LENGTH,
    bumpDamping,
    reboundDamping,
    bumpStopRate: 120000,
    bumpStopStart: 0.19,
    inertia: 1.45,
  }
  return [
    {
      ...base,
      id: 'fl',
      axle: 'front',
      side: -1,
      steerable: true,
      hardpoint: { x: -WHEEL_HALF_TRACK, y: frontHardpointY, z: FRONT_AXLE_Z },
      springRate: frontSpring,
    },
    {
      ...base,
      id: 'fr',
      axle: 'front',
      side: 1,
      steerable: true,
      hardpoint: { x: WHEEL_HALF_TRACK, y: frontHardpointY, z: FRONT_AXLE_Z },
      springRate: frontSpring,
    },
    {
      ...base,
      id: 'rl',
      axle: 'rear',
      side: -1,
      steerable: false,
      hardpoint: { x: -WHEEL_HALF_TRACK, y: rearHardpointY, z: REAR_AXLE_Z },
      springRate: rearSpring,
    },
    {
      ...base,
      id: 'rr',
      axle: 'rear',
      side: 1,
      steerable: false,
      hardpoint: { x: WHEEL_HALF_TRACK, y: rearHardpointY, z: REAR_AXLE_Z },
      springRate: rearSpring,
    },
  ]
}

export const TRAIL_SCOUT_SUSPENSION = {
  frontSpringRate: 35000,
  rearSpringRate: 32500,
  bumpDamping: 2650,
  reboundDamping: 4250,
  antiRollFront: 14500,
  antiRollRear: 10500,
} as const

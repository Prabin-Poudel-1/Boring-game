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

export const TRAIL_SCOUT_SPEC: VehicleSpec = {
  id: "utility",
  label: "Trail Scout",
  description: "Balanced Himalayan 4x4 utility SUV tuned for steep gravel switchbacks.",
  massKg: 1520,
  inertiaScale: { x: 1.05, y: 1.15, z: 1.0 },
  cgOffset: { x: 0, y: -0.06, z: -0.04 },
  chassisHalfExtents: { x: 0.78, y: 0.32, z: 1.68 },
  chassisCornerRadius: 0.12,
  wheelbase: REAR_AXLE_Z - FRONT_AXLE_Z,
  trackWidth: WHEEL_HALF_TRACK * 2,
  antiRollFront: TRAIL_SCOUT_SUSPENSION.antiRollFront,
  antiRollRear: TRAIL_SCOUT_SUSPENSION.antiRollRear,
  maxSteerAngle: 0.58,
  steerRate: 2.8,
  steerReturnRate: 4.2,
  steerSpeedFalloff: 0.036,
  counterSteerGain: 0.14,
  idleRpm: 850,
  redlineRpm: 4800,
  maxRpm: 5200,
  engineBrakeNm: 68,
  torqueCurve: [
    { rpm: 800, torqueNm: 145 },
    { rpm: 1400, torqueNm: 225 },
    { rpm: 2200, torqueNm: 278 },
    { rpm: 3000, torqueNm: 288 },
    { rpm: 3800, torqueNm: 264 },
    { rpm: 4500, torqueNm: 220 },
    { rpm: 5200, torqueNm: 155 },
  ],
  gearRatios: [3.75, 2.22, 1.48, 1.05, 0.82],
  reverseRatio: 3.45,
  finalDrive: 4.1,
  lowRangeRatio: 2.25,
  drivetrainEfficiency: 0.86,
  shiftUpRpm: 4200,
  shiftDownRpm: 1650,
  centerLockBias: 0.5,
  rearDiffLock: 0.35,
  maxBrakeTorqueNm: 2450,
  handbrakeTorqueNm: 3200,
  brakeBiasFront: 0.65,
  absSlipThreshold: 0.22,
  absMinFactor: 0.38,
  brakeHeatGain: 0.018,
  brakeCoolRate: 14,
  brakeFadeStartTemp: 320,
  brakeFadeMaxLoss: 0.22,
  aeroDragArea: 1.05,
  aeroDownforceCoeff: 0.12,
  tireLoadSensitivity: 0.045,
  tireLoadRefN: 3800,
  tirePacejkaLongB: 9.2,
  tirePacejkaLongC: 1.48,
  tirePacejkaLatB: 7.4,
  tirePacejkaLatC: 1.38,
  wheels: createWheelSpecs(
    TRAIL_SCOUT_SUSPENSION.frontSpringRate,
    TRAIL_SCOUT_SUSPENSION.rearSpringRate,
    TRAIL_SCOUT_SUSPENSION.bumpDamping,
    TRAIL_SCOUT_SUSPENSION.reboundDamping,
  ),
}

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

export const EXPEDITION_SPEC: VehicleSpec = {
  ...TRAIL_SCOUT_SPEC,
  id: "expedition",
  label: "Mustang Hauler",
  description: "Heavier long-travel setup with softer springs and extra low-end torque.",
  massKg: 1740,
  antiRollFront: 12000,
  antiRollRear: 9000,
  maxSteerAngle: 0.56,
  finalDrive: 4.35,
  lowRangeRatio: 2.55,
  rearDiffLock: 0.6,
  torqueCurve: [
    { rpm: 800, torqueNm: 175 },
    { rpm: 1400, torqueNm: 265 },
    { rpm: 2200, torqueNm: 322 },
    { rpm: 3000, torqueNm: 330 },
    { rpm: 3800, torqueNm: 295 },
    { rpm: 4500, torqueNm: 242 },
    { rpm: 5200, torqueNm: 170 },
  ],
  maxBrakeTorqueNm: 2780,
  wheels: createWheelSpecs(37000, 35500, 2900, 4650).map((wheel) => ({
    ...wheel,
    restLength: 0.34,
    maxJounce: 0.27,
    maxDroop: 0.34,
    bumpStopStart: 0.22,
  })),
}

export const RALLY_SPEC: VehicleSpec = {
  ...TRAIL_SCOUT_SPEC,
  id: "rally",
  label: "Annapurna Rally",
  description: "Lighter, stiffer chassis with quicker steering and high-rev gravel response.",
  massKg: 1380,
  antiRollFront: 21000,
  antiRollRear: 16500,
  maxSteerAngle: 0.62,
  steerRate: 3.7,
  steerReturnRate: 5.2,
  steerSpeedFalloff: 0.028,
  counterSteerGain: 0.2,
  redlineRpm: 5800,
  maxRpm: 6200,
  shiftUpRpm: 5200,
  shiftDownRpm: 2100,
  finalDrive: 3.9,
  rearDiffLock: 0.5,
  torqueCurve: [
    { rpm: 800, torqueNm: 120 },
    { rpm: 1800, torqueNm: 210 },
    { rpm: 2800, torqueNm: 270 },
    { rpm: 3800, torqueNm: 305 },
    { rpm: 4800, torqueNm: 296 },
    { rpm: 5600, torqueNm: 262 },
    { rpm: 6200, torqueNm: 205 },
  ],
  maxBrakeTorqueNm: 2650,
  tirePacejkaLongB: 10.2,
  tirePacejkaLatB: 8.6,
  aeroDownforceCoeff: 0.28,
  wheels: createWheelSpecs(42000, 39500, 3150, 4950),
}

export const VEHICLE_PRESETS: Record<VehiclePresetId, VehicleSpec> = {
  utility: TRAIL_SCOUT_SPEC,
  expedition: EXPEDITION_SPEC,
  rally: RALLY_SPEC,
}

export function getVehicleSpec(id: VehiclePresetId): VehicleSpec {
  return VEHICLE_PRESETS[id]
}

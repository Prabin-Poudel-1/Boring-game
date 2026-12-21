export type WheelId = 'fl' | 'fr' | 'rl' | 'rr'

export type AxleId = 'front' | 'rear'

export type DriveMode = '2WD' | '4WD' | '4L'

export type GearState = 'R' | 'N' | '1' | '2' | '3' | '4' | '5'

export type SurfaceKind =
  | 'asphalt'
  | 'gravel'
  | 'dirt'
  | 'bridge'
  | 'grass'
  | 'rock'
  | 'snow'
  | 'mud'

export type VehiclePresetId = 'utility' | 'expedition' | 'rally'

export type VehicleCameraMode = 'Follow' | 'ChaseFar' | 'Hood' | 'Wheel' | 'Free'

export interface Vec3Like {
  x: number
  y: number
  z: number
}

export interface SurfaceProperties {
  kind: SurfaceKind
  muPeak: number
  muSlide: number
  optimalSlipRatio: number
  optimalSlipAngle: number
  rollingResistance: number
  bumpAmplitude: number
  bumpFrequency: number
  sinkageDrag: number
  dustColor: string
}

export interface WheelSpec {
  id: WheelId
  axle: AxleId
  side: -1 | 1
  steerable: boolean
  hardpoint: Vec3Like
  radius: number
  width: number
  restLength: number
  maxJounce: number
  maxDroop: number
  springRate: number
  bumpDamping: number
  reboundDamping: number
  bumpStopRate: number
  bumpStopStart: number
  inertia: number
}

export interface EngineTorquePoint {
  rpm: number
  torqueNm: number
}

export interface VehicleSpec {
  id: VehiclePresetId
  label: string
  description: string
  massKg: number
  inertiaScale: Vec3Like
  cgOffset: Vec3Like
  chassisHalfExtents: Vec3Like
  chassisCornerRadius: number
  wheelbase: number
  trackWidth: number
  antiRollFront: number
  antiRollRear: number
  maxSteerAngle: number
  steerRate: number
  steerReturnRate: number
  steerSpeedFalloff: number
  counterSteerGain: number
  idleRpm: number
  redlineRpm: number
  maxRpm: number
  engineBrakeNm: number
  torqueCurve: EngineTorquePoint[]
  gearRatios: number[]
  reverseRatio: number
  finalDrive: number
  lowRangeRatio: number
  drivetrainEfficiency: number
  shiftUpRpm: number
  shiftDownRpm: number
  centerLockBias: number
  rearDiffLock: number
  maxBrakeTorqueNm: number
  handbrakeTorqueNm: number
  brakeBiasFront: number
  absSlipThreshold: number
  absMinFactor: number
  brakeHeatGain: number
  brakeCoolRate: number
  brakeFadeStartTemp: number
  brakeFadeMaxLoss: number
  aeroDragArea: number
  aeroDownforceCoeff: number
  tireLoadSensitivity: number
  tireLoadRefN: number
  tirePacejkaLongB: number
  tirePacejkaLongC: number
  tirePacejkaLatB: number
  tirePacejkaLatC: number
  wheels: WheelSpec[]
}

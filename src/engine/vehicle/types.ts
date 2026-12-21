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

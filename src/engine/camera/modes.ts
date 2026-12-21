import type { CameraMode } from '../../state/game'

export interface CameraPresetConfig {
  mode: CameraMode
  fov: number
  distance: number
  minDistance: number
  maxDistance: number
  pitch: number
  focusHeight: number
  lookAhead: number
  speedFovGain: number
}

export const CAMERA_PRESETS: Record<Exclude<CameraMode, 'Free'>, CameraPresetConfig> = {
  Follow: {
    mode: 'Follow',
    fov: 56,
    distance: 8.6,
    minDistance: 3.5,
    maxDistance: 16,
    pitch: 0.27,
    focusHeight: 0.9,
    lookAhead: 3.0,
    speedFovGain: 0.34,
  },
  ChaseFar: {
    mode: 'ChaseFar',
    fov: 58,
    distance: 14.5,
    minDistance: 8.5,
    maxDistance: 24,
    pitch: 0.34,
    focusHeight: 1.5,
    lookAhead: 4.4,
    speedFovGain: 0.22,
  },
  Hood: {
    mode: 'Hood',
    fov: 64,
    distance: 0,
    minDistance: 0,
    maxDistance: 0,
    pitch: -0.05,
    focusHeight: 1.02,
    lookAhead: 24,
    speedFovGain: 0.28,
  },
  Wheel: {
    mode: 'Wheel',
    fov: 54,
    distance: 2.8,
    minDistance: 2.0,
    maxDistance: 5.5,
    pitch: 0.14,
    focusHeight: 0.1,
    lookAhead: 2.5,
    speedFovGain: 0.15,
  },
}

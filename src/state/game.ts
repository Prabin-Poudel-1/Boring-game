import type { Ride } from '../gameplay/missions/routes'
import type { StopId } from '../gameplay/activities/stops'
import type { Progress } from '../gameplay/missions/Career'
import { create } from 'zustand'
import type { DriveMode, GearState, SurfaceKind, VehiclePresetId } from '../engine/vehicle/types'

export type Panel = 'pause' | 'settings' | 'controls' | 'map' | 'jobs' | 'repair' | 'activity'
export type CameraMode = 'Follow' | 'ChaseFar' | 'Hood' | 'Wheel' | 'Free'
export type Quality = 'Adaptive' | 'High' | 'Balanced' | 'Low'

export const CAMERA_MODES: CameraMode[] = ['Follow', 'ChaseFar', 'Hood', 'Wheel', 'Free']

export const CAMERA_LABELS: Record<CameraMode, string> = {
  Follow: 'Chase camera',
  ChaseFar: 'Vista chase',
  Hood: 'Hood view',
  Wheel: 'Wheel view',
  Free: 'Free camera',
}

export const useGame = create(() => ({
  ready: false,
  error: '',
  backend: 'Starting',
  camera: 'Follow' as CameraMode,
  activity: null as StopId | null,
  guide: null as StopId | null,
  panel: null as Panel | null,
  diagnostics: false,
  quality: 'Adaptive' as Quality,
  audio: false,
  voiceStatus: '',
  headlights: false,
  driveMode: '4WD' as DriveMode,
  vehiclePreset: 'utility' as VehiclePresetId,
  saveMessage: '',
  restoring: false,
}))

export function togglePanel(panel: Panel) {
  useGame.setState((s) => ({ panel: s.panel === panel ? null : panel, saveMessage: '' }))
}

export function switchCamera() {
  useGame.setState((s) => {
    const idx = CAMERA_MODES.indexOf(s.camera)
    return { camera: CAMERA_MODES[(idx + 1) % CAMERA_MODES.length] }
  })
}

export interface WheelReadout {
  id: 'fl' | 'fr' | 'rl' | 'rr'
  compressionRatio: number
  slip: number
  grounded: boolean
  absActive: boolean
}

// Sampled UI telemetry, independent of React and the authoritative simulation.
export interface Readout {
  passenger?: { ride: Ride; ready: boolean; close: boolean }
  nearby: StopId | null
  parked: boolean
  progress: Progress
  notice: string
  vehicleX: number
  vehicleZ: number
  fps: number
  ms: number
  speed: number
  reverse: boolean
  gear: GearState
  rpm: number
  redlineRpm: number
  driveMode: DriveMode
  surface: SurfaceKind
  absActive: boolean
  handbrake: boolean
  brakeTempC: number
  pitchDeg: number
  rollDeg: number
  gradePercent: number
  grip: number
  wheels: WheelReadout[]
  x: number
  z: number
  altitude: number
  heading: number
  viewHeading: number
  distance: number
  stream: {
    activeTiles: number
    pendingTiles: number
    triangles: number
    vegetation: number
    generatedMs: number
    memoryMB: number
    colliders: number
    drawCalls: number
  }
  drawCalls: number
  triangles: number
}
type Subscriber = (sample: Readout) => void
const subscribers = new Set<Subscriber>()
let latest: Readout | undefined
export const telemetry = {
  subscribe(fn: Subscriber) {
    subscribers.add(fn)
    if (latest) fn(latest)
    return () => {
      subscribers.delete(fn)
    }
  },
  publish(sample: Readout) {
    latest = sample
    for (const fn of subscribers) fn(sample)
  },
}

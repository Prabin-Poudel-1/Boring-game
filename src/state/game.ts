import { create } from 'zustand'

export type Panel = 'pause' | 'settings' | 'controls' | 'map'
export type CameraMode = 'Follow' | 'Free'
export type Quality = 'Adaptive' | 'High' | 'Balanced' | 'Low'
export const useGame = create(() => ({
  ready: false,
  error: '',
  backend: 'Starting',
  camera: 'Follow' as CameraMode,
  panel: null as Panel | null,
  diagnostics: true,
  quality: 'Adaptive' as Quality,
  audio: false,
  saveMessage: '',
  restoring: false,
}))
export function togglePanel(panel: Panel) {
  useGame.setState((s) => ({ panel: s.panel === panel ? null : panel, saveMessage: '' }))
}
export function switchCamera() {
  useGame.setState((s) => ({ camera: s.camera === 'Follow' ? 'Free' : 'Follow' }))
}
// Sampled UI telemetry, independent of React and the authoritative simulation.
export interface Readout {
  fps: number
  ms: number
  speed: number
  reverse: boolean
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
export const telemetry = {
  subscribe(fn: Subscriber) {
    subscribers.add(fn)
    return () => {
      subscribers.delete(fn)
    }
  },
  publish(sample: Readout) {
    for (const fn of subscribers) fn(sample)
  },
}

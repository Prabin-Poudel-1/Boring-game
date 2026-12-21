import type { SurfaceKind, SurfaceProperties } from './types'

export const SURFACE_TABLE: Record<SurfaceKind, SurfaceProperties> = {
  asphalt: {
    kind: 'asphalt',
    muPeak: 1.02,
    muSlide: 0.86,
    optimalSlipRatio: 0.12,
    optimalSlipAngle: 0.14,
    rollingResistance: 0.014,
    bumpAmplitude: 0.004,
    bumpFrequency: 0.7,
    sinkageDrag: 0,
    dustColor: '#9b9687',
  },
  bridge: {
    kind: 'bridge',
    muPeak: 0.94,
    muSlide: 0.78,
    optimalSlipRatio: 0.13,
    optimalSlipAngle: 0.15,
    rollingResistance: 0.016,
    bumpAmplitude: 0.009,
    bumpFrequency: 0.95,
    sinkageDrag: 0,
    dustColor: '#8d8776',
  },
  gravel: {
    kind: 'gravel',
    muPeak: 0.76,
    muSlide: 0.64,
    optimalSlipRatio: 0.19,
    optimalSlipAngle: 0.21,
    rollingResistance: 0.028,
    bumpAmplitude: 0.028,
    bumpFrequency: 1.35,
    sinkageDrag: 0.018,
    dustColor: '#b7ab8f',
  },
  dirt: {
    kind: 'dirt',
    muPeak: 0.68,
    muSlide: 0.56,
    optimalSlipRatio: 0.22,
    optimalSlipAngle: 0.24,
    rollingResistance: 0.036,
    bumpAmplitude: 0.044,
    bumpFrequency: 1.15,
    sinkageDrag: 0.032,
    dustColor: '#9f8767',
  },
  grass: {
    kind: 'grass',
    muPeak: 0.6,
    muSlide: 0.48,
    optimalSlipRatio: 0.24,
    optimalSlipAngle: 0.25,
    rollingResistance: 0.048,
    bumpAmplitude: 0.055,
    bumpFrequency: 0.85,
    sinkageDrag: 0.042,
    dustColor: '#7f7854',
  },
  rock: {
    kind: 'rock',
    muPeak: 0.78,
    muSlide: 0.62,
    optimalSlipRatio: 0.16,
    optimalSlipAngle: 0.18,
    rollingResistance: 0.032,
    bumpAmplitude: 0.068,
    bumpFrequency: 1.4,
    sinkageDrag: 0.01,
    dustColor: '#8c8a83',
  },
  mud: {
    kind: 'mud',
    muPeak: 0.48,
    muSlide: 0.36,
    optimalSlipRatio: 0.3,
    optimalSlipAngle: 0.28,
    rollingResistance: 0.075,
    bumpAmplitude: 0.048,
    bumpFrequency: 0.9,
    sinkageDrag: 0.088,
    dustColor: '#6d5d46',
  },
  snow: {
    kind: 'snow',
    muPeak: 0.42,
    muSlide: 0.31,
    optimalSlipRatio: 0.28,
    optimalSlipAngle: 0.26,
    rollingResistance: 0.06,
    bumpAmplitude: 0.032,
    bumpFrequency: 0.75,
    sinkageDrag: 0.064,
    dustColor: '#d9e0e3',
  },
}

export function getSurfaceProperties(kind: SurfaceKind): SurfaceProperties {
  return SURFACE_TABLE[kind]
}

import { bridges, heightAt, nearestRoad, riverAt } from '../../world/region'

export function classifySurfaceAt(x: number, z: number, y?: number): SurfaceKind {
  const near = nearestRoad(x, z, 18)
  if (near) {
    const onBridge = bridges.some(
      (bridge) =>
        bridge.roadId === near.road.id &&
        near.s >= bridge.startS - 4 &&
        near.s <= bridge.endS + 4 &&
        Math.abs(near.dx) <= bridge.width * 0.5 + 0.5,
    )
    if (onBridge) return 'bridge'
    if (Math.abs(near.dx) <= near.road.width * 0.5 + 0.45) {
      return near.road.kind
    }
    if (Math.abs(near.dx) <= near.road.width * 0.5 + 2.4) {
      return near.road.kind === 'asphalt' ? 'gravel' : 'dirt'
    }
  }
  const elevation = y ?? heightAt(x, z)
  const river = riverAt(z)
  if (Math.abs(x - river.x) <= river.halfWidth + 14 && elevation <= river.y + 4.5) {
    return 'mud'
  }
  if (elevation > 305) return 'snow'
  if (elevation > 210) return 'rock'
  const hx = heightAt(x + 2, z) - heightAt(x - 2, z)
  const hz = heightAt(x, z + 2) - heightAt(x, z - 2)
  const slope = Math.hypot(hx, hz) / 4
  if (slope > 0.58) return 'rock'
  return 'grass'
}

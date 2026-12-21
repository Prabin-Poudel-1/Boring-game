import type { WheelSpec } from './types'

export interface SpringOutput {
  compression: number
  compressionRatio: number
  springForce: number
  bumpStopForce: number
}

export function computeSpringAndBumpStop(
  currentLength: number,
  spec: WheelSpec,
): SpringOutput {
  const clampedLength = Math.max(0, Math.min(spec.maxDroop, currentLength))
  const compression = Math.max(0, spec.restLength - clampedLength)
  const compressionRatio = Math.max(0, Math.min(1, compression / Math.max(0.01, spec.maxJounce)))
  const springForce = compression * spec.springRate
  let bumpStopForce = 0
  if (compression > spec.bumpStopStart) {
    const excess = Math.min(0.14, compression - spec.bumpStopStart)
    bumpStopForce = excess * spec.bumpStopRate * (1 + excess * 7)
  }
  return {
    compression,
    compressionRatio,
    springForce,
    bumpStopForce,
  }
}

export function computeDamperForce(
  compressionSpeed: number,
  bumpDamping: number,
  reboundDamping: number,
): number {
  const clampedSpeed = Math.max(-4.5, Math.min(4.5, compressionSpeed))
  return clampedSpeed >= 0 ? clampedSpeed * bumpDamping : clampedSpeed * reboundDamping
}

export function computeAntiRollForces(
  leftCompression: number,
  rightCompression: number,
  leftGrounded: boolean,
  rightGrounded: boolean,
  stiffness: number,
): { left: number; right: number } {
  if (!leftGrounded && !rightGrounded) return { left: 0, right: 0 }
  const diff = leftCompression - rightCompression
  const force = Math.max(-9500, Math.min(9500, diff * stiffness))
  return {
    left: leftGrounded ? force : 0,
    right: rightGrounded ? -force : 0,
  }
}

export function clampNormalLoad(rawForceN: number, vehicleWeightN: number): number {
  const maxCornerLoad = vehicleWeightN * 1.85
  if (!Number.isFinite(rawForceN) || rawForceN <= 0) return 0
  return Math.min(maxCornerLoad, rawForceN)
}

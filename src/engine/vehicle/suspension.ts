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

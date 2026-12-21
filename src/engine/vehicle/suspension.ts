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

import type { SurfaceKind, SuspensionCornerState, Vec3Like, WheelId } from "./types"

export interface SuspensionHit {
  grounded: boolean
  length: number
  contactPoint: Vec3Like
  contactNormal: Vec3Like
  surface: SurfaceKind
}

export function solveFourCornerSuspension(
  specs: WheelSpec[],
  hits: Record<WheelId, SuspensionHit>,
  prevCompressions: Record<WheelId, number>,
  antiRollFront: number,
  antiRollRear: number,
  vehicleMassKg: number,
  dt: number,
): Record<WheelId, SuspensionCornerState> {
  const vehicleWeightN = vehicleMassKg * 9.81
  const springs = {} as Record<WheelId, SpringOutput>
  const dampers = {} as Record<WheelId, number>
  const speeds = {} as Record<WheelId, number>
  for (const spec of specs) {
    const hit = hits[spec.id]
    if (!hit.grounded) {
      springs[spec.id] = { compression: 0, compressionRatio: 0, springForce: 0, bumpStopForce: 0 }
      dampers[spec.id] = 0
      speeds[spec.id] = (0 - prevCompressions[spec.id]) / Math.max(1e-4, dt)
      continue
    }
    const spring = computeSpringAndBumpStop(hit.length, spec)
    const speed = (spring.compression - prevCompressions[spec.id]) / Math.max(1e-4, dt)
    springs[spec.id] = spring
    speeds[spec.id] = speed
    dampers[spec.id] = computeDamperForce(speed, spec.bumpDamping, spec.reboundDamping)
  }
  const frontArb = computeAntiRollForces(
    springs.fl.compression,
    springs.fr.compression,
    hits.fl.grounded,
    hits.fr.grounded,
    antiRollFront,
  )
  const rearArb = computeAntiRollForces(
    springs.rl.compression,
    springs.rr.compression,
    hits.rl.grounded,
    hits.rr.grounded,
    antiRollRear,
  )
  const arbs: Record<WheelId, number> = {
    fl: frontArb.left,
    fr: frontArb.right,
    rl: rearArb.left,
    rr: rearArb.right,
  }
  const out = {} as Record<WheelId, SuspensionCornerState>
  for (const spec of specs) {
    const hit = hits[spec.id]
    const spring = springs[spec.id]
    const damperForce = dampers[spec.id]
    const antiRollForce = arbs[spec.id]
    const rawLoad = hit.grounded
      ? spring.springForce + spring.bumpStopForce + damperForce + antiRollForce
      : 0
    out[spec.id] = {
      grounded: hit.grounded,
      compression: spring.compression,
      compressionRatio: spring.compressionRatio,
      compressionSpeed: speeds[spec.id],
      springForce: spring.springForce,
      damperForce,
      antiRollForce,
      bumpStopForce: spring.bumpStopForce,
      normalLoad: clampNormalLoad(rawLoad, vehicleWeightN),
      contactPoint: hit.contactPoint,
      contactNormal: hit.contactNormal,
      surface: hit.surface,
    }
  }
  return out
}

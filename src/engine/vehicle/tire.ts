import type { SurfaceProperties } from './types'

export function computeSlipRatio(
  wheelOmega: number,
  wheelRadius: number,
  longitudinalSpeed: number,
): number {
  const wheelSpeed = wheelOmega * wheelRadius
  const denom = Math.max(Math.abs(longitudinalSpeed), Math.abs(wheelSpeed), 0.75)
  const raw = (wheelSpeed - longitudinalSpeed) / denom
  return Math.max(-1.6, Math.min(1.6, raw))
}

export function pacejkaNormalized(
  slip: number,
  optimalSlip: number,
  stiffnessB: number,
  shapeC: number,
  slideRatio: number,
): number {
  const absSlip = Math.abs(slip)
  if (absSlip < 1e-5) return 0
  const x = absSlip / Math.max(0.02, optimalSlip)
  const scaledB = stiffnessB * 0.14
  const magic = Math.sin(shapeC * Math.atan(scaledB * x - 0.15 * (scaledB * x - Math.atan(scaledB * x))))
  const peak = Math.max(0.001, Math.sin(shapeC * Math.atan(scaledB - 0.15 * (scaledB - Math.atan(scaledB)))))
  const normalized = x <= 1 ? magic / peak : Math.max(slideRatio, (magic / peak) * (1 - Math.min(1, (x - 1) * 0.25) * (1 - slideRatio)))
  return Math.sign(slip) * Math.min(1.0, Math.max(0, normalized))
}

export function computeLongitudinalForce(
  slipRatio: number,
  normalLoad: number,
  effectiveMuPeak: number,
  effectiveMuSlide: number,
  surface: SurfaceProperties,
  stiffnessB: number,
  shapeC: number,
): number {
  if (normalLoad <= 0) return 0
  const slideRatio = Math.min(1, effectiveMuSlide / Math.max(0.01, effectiveMuPeak))
  const norm = pacejkaNormalized(slipRatio, surface.optimalSlipRatio, stiffnessB, shapeC, slideRatio)
  return norm * effectiveMuPeak * normalLoad
}

export function computeSlipAngle(
  lateralSpeed: number,
  longitudinalSpeed: number,
): number {
  const denom = Math.max(0.85, Math.abs(longitudinalSpeed))
  return Math.atan2(lateralSpeed, denom)
}

export function computeLateralForce(
  slipAngle: number,
  normalLoad: number,
  effectiveMuPeak: number,
  effectiveMuSlide: number,
  surface: SurfaceProperties,
  stiffnessB: number,
  shapeC: number,
): number {
  if (normalLoad <= 0) return 0
  const slideRatio = Math.min(1, effectiveMuSlide / Math.max(0.01, effectiveMuPeak))
  // Lateral tire force opposes the lateral velocity (slip angle direction).
  const norm = pacejkaNormalized(slipAngle, surface.optimalSlipAngle, stiffnessB, shapeC, slideRatio)
  return -norm * effectiveMuPeak * normalLoad
}

export interface CombinedTireForces {
  longitudinalForce: number
  lateralForce: number
  utilization: number
}

export function applyFrictionEllipse(
  longitudinalForce: number,
  lateralForce: number,
  maxLongForce: number,
  maxLatForce: number,
): CombinedTireForces {
  if (maxLongForce <= 1 || maxLatForce <= 1) {
    return { longitudinalForce: 0, lateralForce: 0, utilization: 0 }
  }
  const nx = longitudinalForce / maxLongForce
  const ny = lateralForce / maxLatForce
  const magnitude = Math.hypot(nx, ny)
  if (magnitude <= 1) {
    return { longitudinalForce, lateralForce, utilization: magnitude }
  }
  const scale = 1 / magnitude
  return {
    longitudinalForce: longitudinalForce * scale,
    lateralForce: lateralForce * scale,
    utilization: 1,
  }
}

export function effectiveSurfaceFriction(
  normalLoad: number,
  surface: SurfaceProperties,
  loadSensitivity: number,
  refLoadN: number,
): { muPeak: number; muSlide: number } {
  const ratio = (normalLoad - refLoadN) / Math.max(500, refLoadN)
  const scale = Math.max(0.76, Math.min(1.16, 1 - ratio * loadSensitivity))
  return {
    muPeak: surface.muPeak * scale,
    muSlide: surface.muSlide * scale,
  }
}

export function computeRollingResistance(
  normalLoad: number,
  longitudinalSpeed: number,
  surface: SurfaceProperties,
): number {
  if (normalLoad <= 0 || Math.abs(longitudinalSpeed) < 0.02) return 0
  const speedScale = Math.min(1, Math.abs(longitudinalSpeed) / 0.5)
  const coeff = surface.rollingResistance + surface.sinkageDrag * Math.min(1, Math.abs(longitudinalSpeed) / 6)
  return -Math.sign(longitudinalSpeed) * normalLoad * coeff * speedScale
}

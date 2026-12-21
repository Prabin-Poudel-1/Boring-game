import { getSurfaceProperties } from './surface'
import type { VehicleTelemetry, WheelRuntimeState } from './types'

export interface DustEmissionSpec {
  intensity: number
  color: string
  speedMs: number
  x: number
  y: number
  z: number
}

export function computeWheelDustEmission(
  wheel: WheelRuntimeState,
  speedMs: number,
): DustEmissionSpec | null {
  if (!wheel.suspension.grounded) return null
  const surf = wheel.suspension.surface
  if (surf === 'asphalt' || surf === 'bridge') {
    if (wheel.tire.combinedUtilization < 0.88 || Math.abs(speedMs) < 5) return null
  }
  const absSpeed = Math.abs(speedMs)
  if (absSpeed < 1.8) return null
  const props = getSurfaceProperties(surf)
  const looseFactor =
    surf === 'gravel' || surf === 'dirt'
      ? 1.0
      : surf === 'snow'
        ? 1.15
        : surf === 'grass' || surf === 'mud'
          ? 0.65
          : surf === 'rock'
            ? 0.45
            : 0.2
  const speedNorm = Math.min(1, absSpeed / 16)
  const slipBoost = Math.min(1, wheel.tire.combinedUtilization * 1.1)
  const intensity = looseFactor * (0.25 * speedNorm + 0.75 * slipBoost * speedNorm)
  if (intensity < 0.08) return null
  return {
    intensity: Math.min(1, intensity),
    color: props.dustColor,
    speedMs: absSpeed,
    x: wheel.suspension.contactPoint.x,
    y: wheel.suspension.contactPoint.y + 0.12,
    z: wheel.suspension.contactPoint.z,
  }
}

export function collectDustEmissions(telemetry: VehicleTelemetry): DustEmissionSpec[] {
  const emissions: DustEmissionSpec[] = []
  for (const wheel of telemetry.wheels) {
    const spec = computeWheelDustEmission(wheel, telemetry.speedMs)
    if (spec) emissions.push(spec)
  }
  return emissions
}

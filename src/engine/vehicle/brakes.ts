import type { AxleId, VehicleSpec } from './types'

export interface BrakeResult {
  torqueNm: number
  absActive: boolean
}

export function computeWheelBrakeTorque(
  axle: AxleId,
  brakeInput: number,
  handbrake: boolean,
  wheelSlipRatio: number,
  vehicleSpeedMs: number,
  brakeTempC: number,
  spec: VehicleSpec,
): BrakeResult {
  const clampedBrake = Math.max(0, Math.min(1, brakeInput))
  const bias = axle === 'front' ? spec.brakeBiasFront : 1 - spec.brakeBiasFront
  const fadeFactor = computeBrakeFadeFactor(brakeTempC, spec)
  let serviceTorque = clampedBrake * spec.maxBrakeTorqueNm * bias * 2 * fadeFactor
  let absActive = false
  if (
    clampedBrake > 0.1 &&
    Math.abs(vehicleSpeedMs) > 2.0 &&
    Math.abs(wheelSlipRatio) > spec.absSlipThreshold
  ) {
    const excess = Math.min(
      1,
      (Math.abs(wheelSlipRatio) - spec.absSlipThreshold) / Math.max(0.1, 0.55 - spec.absSlipThreshold),
    )
    const factor = 1 - excess * (1 - spec.absMinFactor)
    serviceTorque *= factor
    absActive = true
  }
  const handbrakeTorque = handbrake && axle === 'rear' ? spec.handbrakeTorqueNm : 0
  if (handbrakeTorque > serviceTorque) {
    return { torqueNm: handbrakeTorque, absActive: false }
  }
  return { torqueNm: serviceTorque, absActive }
}

export function computeBrakeFadeFactor(brakeTempC: number, spec: VehicleSpec): number {
  if (brakeTempC <= spec.brakeFadeStartTemp) return 1
  const excess = Math.min(1, (brakeTempC - spec.brakeFadeStartTemp) / 280)
  return Math.max(1 - spec.brakeFadeMaxLoss, 1 - excess * spec.brakeFadeMaxLoss)
}

export const AMBIENT_BRAKE_TEMP_C = 22

export function stepBrakeTemperature(
  currentTempC: number,
  brakeTorqueNm: number,
  wheelOmega: number,
  vehicleSpeedMs: number,
  dt: number,
  spec: VehicleSpec,
): number {
  const powerWatts = Math.abs(brakeTorqueNm * wheelOmega)
  const heating = powerWatts * spec.brakeHeatGain * dt * 0.022
  const airflow = 1 + Math.abs(vehicleSpeedMs) * 0.14
  const cooling = ((currentTempC - AMBIENT_BRAKE_TEMP_C) / 360) * spec.brakeCoolRate * airflow * dt
  return Math.max(AMBIENT_BRAKE_TEMP_C, Math.min(620, currentTempC + heating - cooling))
}

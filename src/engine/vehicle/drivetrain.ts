import type { DriveMode, EngineTorquePoint, GearState, VehicleSpec, WheelId } from './types'

export function sampleTorqueCurve(curve: EngineTorquePoint[], rpm: number): number {
  if (!curve.length) return 0
  if (rpm <= curve[0].rpm) return curve[0].torqueNm
  const last = curve[curve.length - 1]
  if (rpm >= last.rpm) return last.torqueNm
  for (let i = 1; i < curve.length; i++) {
    const prev = curve[i - 1]
    const next = curve[i]
    if (rpm <= next.rpm) {
      const t = (rpm - prev.rpm) / Math.max(1, next.rpm - prev.rpm)
      return prev.torqueNm + (next.torqueNm - prev.torqueNm) * t
    }
  }
  return last.torqueNm
}

export function effectiveGearRatio(
  gear: GearState,
  driveMode: DriveMode,
  spec: VehicleSpec,
): number {
  const transfer = driveMode === "4L" ? spec.lowRangeRatio : 1
  if (gear === "N") return 0
  if (gear === "R") return -spec.reverseRatio * spec.finalDrive * transfer
  const index = Number(gear) - 1
  const ratio = spec.gearRatios[index] ?? spec.gearRatios[0]
  return ratio * spec.finalDrive * transfer
}

export function selectNextGear(
  currentGear: GearState,
  rpm: number,
  speedMs: number,
  throttle: number,
  reverseIntent: boolean,
  sportMode: boolean,
  spec: VehicleSpec,
): GearState {
  if (reverseIntent && speedMs < 1.2) return "R"
  if (currentGear === "R" && !reverseIntent && speedMs > -0.8 && throttle > 0.05) return "1"
  if (currentGear === "R" && !reverseIntent && Math.abs(speedMs) < 0.35 && throttle <= 0.05) return "N"
  if (currentGear === "R") return "R"
  if (currentGear === "N") {
    if (throttle > 0.05) return "1"
    if (reverseIntent) return "R"
    return "N"
  }
  const gearNum = Number(currentGear)
  const upRpm = sportMode ? spec.redlineRpm * 0.96 : spec.shiftUpRpm
  const downRpm = sportMode ? spec.shiftDownRpm * 1.25 : spec.shiftDownRpm
  if (gearNum < spec.gearRatios.length && rpm > upRpm && throttle > 0.15 && speedMs > 1.5) {
    return String(gearNum + 1) as GearState
  }
  if (gearNum > 1 && (rpm < downRpm || speedMs < 0.6)) {
    return String(gearNum - 1) as GearState
  }
  return currentGear
}

export function computeEngineRpm(
  wheelOmegaAvg: number,
  gear: GearState,
  driveMode: DriveMode,
  throttle: number,
  previousRpm: number,
  dt: number,
  spec: VehicleSpec,
): { rpm: number; clutch: number } {
  const ratio = Math.abs(effectiveGearRatio(gear, driveMode, spec))
  if (ratio === 0) {
    const target = spec.idleRpm + throttle * (spec.redlineRpm - spec.idleRpm) * 0.55
    const rpm = previousRpm + (target - previousRpm) * Math.min(1, dt * 6)
    return { rpm: Math.min(spec.maxRpm, Math.max(spec.idleRpm, rpm)), clutch: 0 }
  }
  const coupledRpm = (Math.abs(wheelOmegaAvg) * ratio * 60) / (Math.PI * 2)
  // Smooth slip engagement off the line so the engine never stalls on steep grades.
  const engageSpeedRpm = spec.idleRpm * 1.55
  const clutch = Math.max(
    throttle > 0.05 ? 0.35 : 0.15,
    Math.min(1, coupledRpm / engageSpeedRpm),
  )
  const launchRpm = spec.idleRpm + throttle * 1150
  const targetRpm = Math.max(spec.idleRpm, launchRpm * (1 - clutch) + coupledRpm * clutch)
  const blend = Math.min(1, dt * 11)
  const rpm = Math.min(spec.maxRpm, previousRpm + (targetRpm - previousRpm) * blend)
  return { rpm, clutch }
}

export function computeEngineTorque(
  rpm: number,
  throttle: number,
  altitudeFactor: number,
  spec: VehicleSpec,
): number {
  const clampedThrottle = Math.max(0, Math.min(1, throttle))
  if (rpm >= spec.maxRpm) {
    return -spec.engineBrakeNm * 1.15
  }
  const limiterScale =
    rpm > spec.redlineRpm
      ? Math.max(0, 1 - (rpm - spec.redlineRpm) / Math.max(1, spec.maxRpm - spec.redlineRpm))
      : 1
  const grossTorque = sampleTorqueCurve(spec.torqueCurve, rpm) * clampedThrottle * altitudeFactor * limiterScale
  const rpmRatio = Math.max(0, (rpm - spec.idleRpm) / Math.max(1, spec.redlineRpm - spec.idleRpm))
  const engineBrake = spec.engineBrakeNm * (0.28 + 0.92 * rpmRatio) * (1 - clampedThrottle)
  return grossTorque - engineBrake
}

export interface AxleTorqueSplit {
  front: number
  rear: number
}

export function splitTorqueByDriveMode(
  totalWheelTorqueNm: number,
  driveMode: DriveMode,
  centerLockBias: number,
): AxleTorqueSplit {
  if (driveMode === "2WD") {
    return { front: 0, rear: totalWheelTorqueNm }
  }
  const frontShare = driveMode === "4L" ? 0.5 : Math.max(0.35, Math.min(0.65, centerLockBias))
  return {
    front: totalWheelTorqueNm * frontShare,
    rear: totalWheelTorqueNm * (1 - frontShare),
  }
}

export function distributeAxleTorque(
  axleTorqueNm: number,
  leftOmega: number,
  rightOmega: number,
  lockStrength: number,
): { left: number; right: number } {
  const half = axleTorqueNm * 0.5
  const lock = Math.max(0, Math.min(1, lockStrength))
  if (lock <= 0.001 || Math.abs(axleTorqueNm) < 1) {
    return { left: half, right: half }
  }
  const speedDiff = leftOmega - rightOmega
  const bias = Math.max(-0.42, Math.min(0.42, speedDiff * 0.08 * lock))
  return {
    left: half * (1 - bias),
    right: half * (1 + bias),
  }
}

export function distributeDrivetrainTorque(
  engineTorqueNm: number,
  gear: GearState,
  driveMode: DriveMode,
  wheelOmegas: Record<WheelId, number>,
  spec: VehicleSpec,
): Record<WheelId, number> {
  const ratio = effectiveGearRatio(gear, driveMode, spec)
  if (ratio === 0) return { fl: 0, fr: 0, rl: 0, rr: 0 }
  const totalWheelTorque = engineTorqueNm * ratio * spec.drivetrainEfficiency
  const split = splitTorqueByDriveMode(totalWheelTorque, driveMode, spec.centerLockBias)
  const frontLock = driveMode === "4L" ? 0.55 : 0.2
  const rearLock = driveMode === "4L" ? 0.85 : spec.rearDiffLock
  const front = distributeAxleTorque(split.front, wheelOmegas.fl, wheelOmegas.fr, frontLock)
  const rear = distributeAxleTorque(split.rear, wheelOmegas.rl, wheelOmegas.rr, rearLock)
  return { fl: front.left, fr: front.right, rl: rear.left, rr: rear.right }
}

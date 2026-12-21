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

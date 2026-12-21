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

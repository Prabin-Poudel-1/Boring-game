export interface AckermannAngles {
  left: number
  right: number
}

/**
 * Computes inner/outer front wheel steering angles using Ackermann geometry.
 * Positive steerAngle turns right (+heading, toward +X when facing -Z).
 */
export function computeAckermannAngles(
  centerAngle: number,
  wheelbase: number,
  trackWidth: number,
): AckermannAngles {
  if (Math.abs(centerAngle) < 1e-5) {
    return { left: 0, right: 0 }
  }
  const turnRadius = wheelbase / Math.tan(Math.abs(centerAngle))
  const halfTrack = trackWidth * 0.5
  const innerRadius = Math.max(halfTrack + 0.25, turnRadius - halfTrack)
  const outerRadius = turnRadius + halfTrack
  const innerAngle = Math.atan(wheelbase / innerRadius)
  const outerAngle = Math.atan(wheelbase / outerRadius)
  if (centerAngle > 0) {
    // Turning right: right wheel is inside, left wheel is outside.
    return { left: outerAngle, right: innerAngle }
  }
  // Turning left: left wheel is inside, right wheel is outside.
  return { left: -innerAngle, right: -outerAngle }
}

export function maxSteerAngleAtSpeed(
  speedMs: number,
  maxSteerAngle: number,
  falloff: number,
  minFactor = 0.28,
): number {
  const absSpeed = Math.abs(speedMs)
  const scale = Math.max(minFactor, 1 / (1 + absSpeed * falloff + absSpeed * absSpeed * falloff * 0.045))
  return maxSteerAngle * scale
}

export function stepSteeringRack(
  currentAngle: number,
  steerInput: number,
  targetLimit: number,
  steerRate: number,
  returnRate: number,
  dt: number,
  speedMs = 0,
): number {
  const clampedInput = Math.max(-1, Math.min(1, steerInput))
  const target = clampedInput * targetLimit
  // Self-centering strengthens slightly as speed builds up.
  const speedSelfCenter = 1 + Math.min(1.1, Math.abs(speedMs) * 0.045)
  const reversingDirection = clampedInput !== 0 && Math.sign(target) !== Math.sign(currentAngle)
  const rate =
    Math.abs(clampedInput) < 0.01
      ? returnRate * speedSelfCenter
      : reversingDirection
        ? Math.max(steerRate, returnRate * 0.9)
        : steerRate
  const maxDelta = rate * dt
  const delta = target - currentAngle
  if (Math.abs(delta) <= maxDelta) return target
  return currentAngle + Math.sign(delta) * maxDelta
}

/**
 * Gentle slip-angle damping hint that helps keyboard drivers catch oversteer
 * on loose gravel hairpins without overriding intentional turn-in.
 */
export function applyCounterSteerAssist(
  steerAngle: number,
  lateralSpeedMs: number,
  longitudinalSpeedMs: number,
  maxSteerAngle: number,
  gain: number,
): number {
  if (gain <= 0 || longitudinalSpeedMs < 3.5) return steerAngle
  const slipAngle = Math.atan2(lateralSpeedMs, Math.max(2, Math.abs(longitudinalSpeedMs)))
  const assist = Math.max(-0.18, Math.min(0.18, slipAngle * gain))
  return Math.max(-maxSteerAngle, Math.min(maxSteerAngle, steerAngle + assist))
}

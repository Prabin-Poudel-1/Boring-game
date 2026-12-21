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

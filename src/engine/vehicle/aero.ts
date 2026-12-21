const SEA_LEVEL_DENSITY = 1.225
const SEA_LEVEL_TEMP_K = 288.15
const LAPSE_RATE = 0.0065
const GRAVITY = 9.80665
const MOLAR_MASS_AIR = 0.0289644
const GAS_CONSTANT = 8.3144598

/** International Standard Atmosphere approximation up to 6,000 m. */
export function airDensityAtAltitude(altitudeM: number): number {
  const h = Math.max(0, Math.min(6000, altitudeM))
  const tempRatio = 1 - (LAPSE_RATE * h) / SEA_LEVEL_TEMP_K
  const exponent = (GRAVITY * MOLAR_MASS_AIR) / (GAS_CONSTANT * LAPSE_RATE) - 1
  return SEA_LEVEL_DENSITY * Math.pow(Math.max(0.2, tempRatio), exponent)
}

export function airDensityRatio(altitudeM: number): number {
  return airDensityAtAltitude(altitudeM) / SEA_LEVEL_DENSITY
}

export interface AeroForces {
  dragN: number
  downforceN: number
  densityKgM3: number
}

export function computeAeroForces(
  speedMs: number,
  altitudeM: number,
  dragArea: number,
  downforceCoeff: number,
): AeroForces {
  const densityKgM3 = airDensityAtAltitude(altitudeM)
  const dynamicPressure = 0.5 * densityKgM3 * speedMs * speedMs
  return {
    dragN: dynamicPressure * dragArea * Math.sign(speedMs),
    downforceN: dynamicPressure * downforceCoeff,
    densityKgM3,
  }
}

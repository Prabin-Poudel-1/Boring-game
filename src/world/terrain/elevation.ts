/** Distances and elevations are in metres. Local north is -Z. */
export const START_Z = 0
export const WORLD_BOUNDS = { minX: -160, maxX: 160, minZ: -300, maxZ: 100 } as const
export const ROAD_HALF_WIDTH = 3.65

export const clamp01 = (t: number) => Math.max(0, Math.min(1, t))
export function smooth(a: number, b: number, n: number) {
  const t = clamp01((n - a) / (b - a))
  return t * t * (3 - 2 * t)
}

function hash(x: number, z: number) {
  let h = Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

export function noise(x: number, z: number) {
  const ix = Math.floor(x),
    iz = Math.floor(z)
  const a = smooth(0, 1, x - ix),
    b = smooth(0, 1, z - iz)
  const p = hash(ix, iz),
    q = hash(ix, iz + 1)
  return (
    2 * ((p + (hash(ix + 1, iz) - p) * a) * (1 - b) + (q + (hash(ix + 1, iz + 1) - q) * a) * b) - 1
  )
}

export function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function roadCenter(z: number) {
  return 11 * Math.sin(-z * 0.03) + 16 * (Math.cos(z * 0.019) - 1) + 5 * Math.sin(z * 0.049)
}

export function heightAt(x: number, z: number) {
  const dx = x - roadCenter(z)
  const d = Math.abs(dx)
  const grade = 0.024 * z + 1.05 * Math.sin(z * 0.031) + 0.45 * Math.sin(z * 0.064)
  const verge = smooth(ROAD_HALF_WIDTH + 1.45, ROAD_HALF_WIDTH + 8, d)
  const hillside = 2.7 * noise(x * 0.053, z * 0.046) + 7.5 * noise(x * 0.019 + 4, z * 0.018)
  const slope =
    dx > 0
      ? d * (0.15 + 0.085 * Math.sin(z * 0.045)) + 0.0005 * d * d
      : -6 * Math.sin(Math.min(1, d / 65) * Math.PI * 0.5) +
        Math.max(0, d - 68) * (0.32 + 0.14 * Math.sin(z * 0.03))
  return grade + verge * (hillside + slope)
}

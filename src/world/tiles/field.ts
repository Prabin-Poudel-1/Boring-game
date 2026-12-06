/** Smooth, coordinate-addressable value noise. Independent of tile order and LOD. */
export function hash(x: number, z: number, seed: number) {
  let h = Math.imul(x, 0x1e35a7bd) ^ Math.imul(z, 0x6c8e9cf5) ^ seed
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function field(x: number, z: number, seed: number) {
  const ix = Math.floor(x),
    iz = Math.floor(z)
  const fx = x - ix,
    fz = z - iz
  const u = fx * fx * (3 - 2 * fx),
    v = fz * fz * (3 - 2 * fz)
  const a = hash(ix, iz, seed),
    b = hash(ix + 1, iz, seed)
  const c = hash(ix, iz + 1, seed),
    d = hash(ix + 1, iz + 1, seed)
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v
}
export function ramp(low: number, high: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - low) / (high - low)))
  return t * t * (3 - 2 * t)
}

/** Ecological cover shared by the forest palette and the tree distribution. */
export function woodland(x: number, z: number, ground: number, seed: number) {
  const forest = field(x / 182, z / 163, seed + 41) * 0.76 + field(x / 57, z / 63, seed + 42) * 0.24
  return ramp(0.3, 0.68, forest) * (1 - ramp(235, 345, ground))
}

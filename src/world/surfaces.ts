import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three'
import { hash, ramp } from './tiles/field'

// Seamless value noise. Wrapping the lattice before interpolation keeps mip
// transitions continuous across road sections and independently streamed tiles.
function grain(u: number, v: number, nx: number, ny: number, seed: number) {
  const x = u * nx, y = v * ny
  const i = Math.floor(x), j = Math.floor(y)
  const s = ramp(0, 1, x - i), t = ramp(0, 1, y - j)
  const a = hash(i, j, seed), b = hash((i + 1) % nx, j, seed)
  const c = hash(i, (j + 1) % ny, seed), d = hash((i + 1) % nx, (j + 1) % ny, seed)
  return (a + s * (b - a)) * (1 - t) + (c + s * (d - c)) * t - 0.5
}

type Surface = 'asphalt' | 'track' | 'meadow' | 'plaster' | 'slate'

export function surfaceTexture(kind: Surface) {
  const width = kind === 'asphalt' || kind === 'meadow' ? 512 : 256
  const height = kind === 'asphalt' ? 1024 : width
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    const v = y / height
    for (let x = 0; x < width; x++) {
      const u = x / width
      const grit = hash(x, y, 447) - 0.5
      const patches = grain(u, v, 8, 12, 36)
      const fine = grain(u, v, 64, 82, 43)
      const at = (x + y * width) * 4
      let r: number, g: number, b: number
      if (kind === 'asphalt' || kind === 'track') {
        const paved = kind === 'asphalt'
        const lateral = Math.abs(u - 0.5) + 0.006 * patches
        const wheels = Math.abs(lateral - (paved ? 0.24 : 0))
        const rut = 1 - ramp(0.01, 0.063, Math.abs(wheels - (paved ? 0.103 : 0.15)))
        const edge = ramp(0.41, 0.495, lateral + fine * 0.018 + grit * 0.012)
        const wear = grain(u, v, 80, 4, 923)
        const specks = grit * 36 + fine * 16 + wear * 12 + patches * 20
        if (paved) {
          const stone = 83 + specks + 6 * rut
          const line = (1 - ramp(0.004, 0.007, Math.abs(lateral - 0.435))) *
            (0.76 + 0.17 * patches + grit * 0.28) * 140
          r = stone + 75 * edge + line
          g = stone + 2 + 60 * edge + line * 0.98
          b = stone + 4 + 42 * edge + line * 0.88
        } else {
          r = 191 + 1.7 * specks + 22 * rut
          g = r - 4
          b = r - 11
        }
      } else if (kind === 'meadow') {
        const blades = grain(u, v, 228, 136, 92)
        const lush = grain(u, v, 4, 5, 103)
        g = 218 + patches * 32 + fine * 47 + grit * 33 + blades * 45
        r = g + lush * 48 - 4
        b = g - 11 - lush * 18
      } else if (kind === 'slate') {
        const seam = (v * 18) % 1
        const ridge = (u * 14 + Math.floor(v * 18) * 0.5) % 1
        r = 202 + grit * 22 + fine * 25 + patches * 24 + 32 * seam -
          (ridge < 0.042 || seam < 0.085 ? 50 : 0)
        g = r + 2
        b = r + 5
      } else {
        const base = v < 0.28
        const row = v * 24
        const gap = base && (row % 1 < 0.08 || (u * 15 + Math.floor(row) * 0.5) % 1 < 0.06)
        const grime = 1 - ramp(0.28, 0.43, v + patches * 0.12)
        r = 241 + patches * 15 + fine * 27 + grit * 17 - 42 * Math.pow(v, 9) - 36 * grime
        if (base) r -= gap ? 105 : 46 + 20 * patches
        g = r + (base ? 6 : 0)
        b = r + (base ? 15 : -4)
      }
      pixels[at] = r
      pixels[at + 1] = g
      pixels[at + 2] = b
      pixels[at + 3] = 255
    }
  }
  const texture = new DataTexture(new Uint8Array(pixels.buffer), width, height)
  texture.name = kind
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

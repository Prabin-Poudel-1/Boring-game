import {
  BackSide,
  CanvasTexture,
  Color,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  SRGBColorSpace,
} from 'three'

// Fixed-seed, seamless atmospheric panorama. Baked once to avoid a per-pixel
// procedural cloud shader on low-power GPUs.
function hash(x: number, y: number) {
  let n = Math.imul(x, 198491317) ^ Math.imul(y, 6542989)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function noise(x: number, y: number, period: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    fx = x - i,
    fy = y - j
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy)
  const a = hash(i % period, j),
    b = hash((i + 1) % period, j)
  const c = hash(i % period, j + 1),
    d = hash((i + 1) % period, j + 1)
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
}
// Each layer is a periodic profile in angular elevation. Offset samples
// downhill to form branching rock faces below the skyline.
function ridge(u: number, layer: number) {
  const y = 14 + layer * 17
  let relief = 0
  for (let i = 0; i < 6; i++) {
    const period = 19 * 2 ** i
    relief += (1 - Math.abs(noise(u * period, y, period) * 2 - 1)) * 0.51 ** i
  }
  return (0.103 + relief * 0.121) * [1, 0.61, 0.32][layer]
}

function paintRanges(data: Uint8ClampedArray, width: number, height: number) {
  for (let layer = 0; layer < 3; layer++) {
    const palette = [[147, 166, 181], [136, 158, 163], [118, 143, 139]][layer]
    const peaks = Array.from({ length: width }, (_, x) => ridge(x / width, layer))
    for (let x = 0; x < width; x++) {
      const summit = peaks[x]
      const top = Math.floor((0.5 - Math.asin(summit) / Math.PI) * height)
      for (let y = top; y < height * 0.52; y++) {
        const h = Math.sin((0.5 - y / height) * Math.PI)
        const depth = Math.max(0, summit - h)
        const crease = noise(x * 320 / width, y * 0.052, 320)
        const offset = Math.round((crease - 0.55) * depth * width * 0.24)
        const at = (x + offset + width) % width
        const slope = peaks[(at + 2) % width] - peaks[(at + width - 2) % width]
        const sun = Math.tanh(slope * 40 + crease - 0.5)
        const snow = layer === 0 && h > 0.17 + 0.058 * crease + 0.15 * depth + Math.abs(slope)
        const haze = Math.min(1, Math.max(0, 1 - h * (layer + 1) * 4.5))
        const pixel = (y * width + x) * 4
        for (let k = 0; k < 3; k++) {
          const face = snow ? 219 + sun * 30 + k * 3 : palette[k] + sun * (24 - layer * 5)
          data[pixel + k] = face * (1 - haze) + [198, 209, 207][k] * haze
        }
      }
    }
  }
}

export function createSky() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 768
  const ctx = canvas.getContext('2d')!,
    pixels = ctx.createImageData(canvas.width, canvas.height)
  for (let y = 0; y < canvas.height; y++) {
    const latitude = (0.5 - y / canvas.height) * Math.PI
    const h = Math.max(0, Math.sin(latitude)),
      mix = 1 - Math.exp(-h * 3.7)
    for (let x = 0; x < canvas.width; x++) {
      const u = x / canvas.width,
        warmth = 0.5 + 0.5 * Math.cos((u - 0.14) * Math.PI * 2)
      const base = [202 + 20 * warmth, 214 + 4 * warmth, 215 - 14 * warmth]
      const top = [75, 126, 155]
      let density = 0,
        amplitude = 0.55
      for (let octave = 0; octave < 5; octave++) {
        const n = 12 * 2 ** octave
        density += amplitude * noise(u * n, (y * n) / 270 + 3, n)
        amplitude *= 0.5
      }
      const w =
        Math.min(0.86, Math.max(0, (density - 0.47) * 3.5)) *
        Math.min(1, h * 12) *
        Math.exp(-h * 1.1)
      const i = (y * canvas.width + x) * 4
      for (let k = 0; k < 3; k++)
        pixels.data[i + k] = (base[k] + (top[k] - base[k]) * mix) * (1 - w) + [246, 240, 227][k] * w
      pixels.data[i + 3] = 255
    }
  }
  paintRanges(pixels.data, canvas.width, canvas.height)
  ctx.putImageData(pixels, 0, 0)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.magFilter = LinearFilter
  const mesh = new Mesh(
    new SphereGeometry(3000, 64, 32),
    new MeshBasicMaterial({
      map,
      side: BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      color: new Color(0xffffff),
    }),
  )
  mesh.renderOrder = -100
  mesh.name = 'Atmospheric sky'
  return mesh
}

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
export function createSky() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 384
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
        density += amplitude * noise(u * n, (y * n) / 135 + 3, n)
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
  ctx.putImageData(pixels, 0, 0)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.magFilter = LinearFilter
  const mesh = new Mesh(
    new SphereGeometry(1500, 48, 24),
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

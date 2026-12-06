import { field, ramp, woodland } from './field'

type RGB = [number, number, number]
function srgb(value: number) {
  const n = value / 255
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
}
function color(hex: number): RGB {
  return [srgb(hex >> 16), srgb((hex >> 8) & 255), srgb(hex & 255)]
}
const meadow = color(0x93925e),
  woodlandFloor = color(0x596d4c),
  highland = color(0xa19a7f)
const cliff = color(0x6e7473),
  exposed = color(0x9e9f97),
  glacial = color(0x80939e)
const snow = color(0xe2e7e2),
  silt = color(0xb6ae91),
  wetGravel = color(0x74796c)
const terraceA = color(0xb0a469),
  terraceB = color(0x858f53)
function blend(rgb: RGB, target: RGB, amount: number) {
  for (let c = 0; c < 3; c++) rgb[c] += (target[c] - rgb[c]) * amount
}
/** Linear colours quantised to normalised bytes for Three's vertex colour attribute. */
export function groundColor(
  x: number,
  y: number,
  z: number,
  ny: number,
  nx: number,
  waterEdge: number,
  seed: number,
): RGB {
  const broad = field(x / 140, z / 120, seed + 2),
    grain = field(x / 23, z / 19, seed + 9)
  const rockPattern = field((x + y * 1.8) / 27, (z - y * 0.6) / 37, seed + 13)
  const angle = Math.sqrt(Math.max(0, 1 - ny * ny)) / Math.max(ny, 0.02)
  const out: RGB = [...meadow]
  blend(out, woodlandFloor, woodland(x, z, y, seed) * 0.88)
  blend(out, highland, ramp(120, 305, y + grain * 36))
  const valley = Math.hypot((x + 35) / 470, (z - 590) / 300)
  if (valley < 1.2 && angle < 0.43 && waterEdge > 7) {
    const group = (Math.floor((y + 0.5) / 3.4) + Math.floor(z / 95)) % 2
    blend(out, group === 0 ? terraceA : terraceB, (1 - ramp(0.6, 1.2, valley)) * 0.65)
  }
  const rock = ramp(0.3, 0.89, angle + 0.18 * grain) * 0.9 + 0.1 * ramp(195, 350, y)
  const bedrock: RGB = [...cliff]
  blend(bedrock, exposed, ramp(0.28, 0.8, rockPattern) * 0.65)
  blend(out, bedrock, Math.min(1, rock))
  if (waterEdge < 14) {
    blend(out, silt, (1 - ramp(1, 14, waterEdge)) * 0.88)
    blend(out, wetGravel, (1 - ramp(-2, 2, waterEdge)) * 0.72)
  }
  if (y > 260) {
    const snowLine = 333 + 75 * (broad - 0.5) + 46 * nx + 36 * (1 - ny)
    const deposition =
      ramp(snowLine, snowLine + 95, y + 27 * rockPattern) *
      ramp(0.31, 0.79, ny + 0.16 * rockPattern - 0.09 * nx)
    blend(out, glacial, ramp(305, 550, y) * 0.43)
    blend(out, snow, deposition)
  }
  const shade = 0.86 + 0.18 * broad + 0.1 * grain
  return out.map((v) => Math.round(255 * Math.min(1, v * shade))) as RGB
}

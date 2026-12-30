import { touchDevice } from '../../config/device'
import { cameraPosition, color, fog, positionWorld, vec3 } from 'three/tsl'

// Exponential height fog integrated along each sight line. The density term
// (1-exp(-h))/h is evaluated symmetrically to stay stable at the horizon.
export function valleyMist() {
  const ray = positionWorld.sub(cameraPosition)
  const extent = ray.length()
  const lower = cameraPosition.y.min(positionWorld.y)
  const h = ray.y.abs().mul(1 / 215).max(0.001)
  const average = h.negate().exp().oneMinus().div(h)
    .mul(lower.sub(85).mul(-1 / 215).clamp(-4, 0.6).exp())
  const depth = extent.mul(touchDevice ? 0.0016 : 0.00122).pow(2).add(extent.mul(average).mul(0.00024))
  // A band of broken sunlight projected parallel to the directional light.
  // Average its sinusoidal intensity along the segment, rather than sampling
  // a fixed screen overlay. Longer paths across many shafts converge to haze.
  const axis = vec3(0.0374, 0.034, 0)
  const half = ray.dot(axis).mul(0.5)
  const phase = cameraPosition.dot(axis).add(half)
  const width = half.abs().max(0.001)
  const shafts = phase.cos().mul(width.sin().div(width)).mul(0.5).add(0.5)
  const facing = ray.normalize().dot(vec3(-80, 88, 60).normalize()).saturate()
  const warmth = shafts.mul(facing.pow(3)).mul(0.34)
  const tint = color(0xc5d2d5).add(vec3(0.54, 0.32, 0.12).mul(warmth))
  return fog(tint, depth.negate().exp().oneMinus())
}

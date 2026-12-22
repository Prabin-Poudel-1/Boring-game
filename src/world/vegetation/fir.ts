import * as THREE from 'three'
import { seededRandom } from '../terrain/elevation'

/** Horizontal sprays of needles give Himalayan firs a broken, tapered outline. */
export function fir(seed: number, withTrunk = false) {
  const rand = seededRandom(seed),
    positions: number[] = [],
    colors: number[] = []
  const c = new THREE.Color()
  function triangle(a: number[], b: number[], d: number[], tint: number) {
    positions.push(...a, ...b, ...d)
    c.set('#718979').multiplyScalar(tint)
    for (let i = 0; i < 3; i++) colors.push(c.r, c.g, c.b)
  }
  for (let layer = 0; layer < 10; layer++) {
    const y = 0.17 + layer * 0.078
    const maxRadius = 0.244 * Math.pow(1 - layer / 11, 0.7) * (0.85 + layer / 50)
    const branchCount = 9 - Math.floor(layer / 3)
    const phase = rand() * Math.PI * 2
    for (let j = 0; j < branchCount; j++) {
      const a = phase + (j * 2 * Math.PI) / branchCount + rand() * 0.12
      const r = maxRadius * (0.7 + rand() * 0.4),
        s = Math.sin(a),
        k = Math.cos(a)
      const width = r * (0.24 + rand() * 0.12)
      const end = [k * r, y + rand() * 0.027, s * r]
      const top = [k * r * 0.23, y + 0.105 * (1 - layer * 0.052), s * r * 0.23]
      const left = [k * r * 0.6 - s * width, y + 0.019, s * r * 0.6 + k * width]
      const right = [k * r * 0.6 + s * width, y + 0.02, s * r * 0.6 - k * width]
      const root = [0, y + 0.003, 0]
      const v = (0.76 + rand() * 0.3) * (0.8 + 0.023 * layer)
      triangle(top, left, end, v)
      triangle(top, end, right, v * 0.95)
      triangle(root, left, top, v * 0.84)
      triangle(root, top, right, v * 0.79)
    }
  }
  const tip = [0, 1, 0]
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4,
      b = a + Math.PI * 0.4
    triangle(
      tip,
      [Math.cos(a) * 0.034, 0.87, Math.sin(a) * 0.034],
      [Math.cos(b) * 0.034, 0.87, Math.sin(b) * 0.034],
      0.98,
    )
  }
  if (withTrunk) {
    for (let i = 0; i < 6; i++) {
      const point = (j: number, y: number, r: number) => [
        Math.cos(j * Math.PI / 3) * r, y, Math.sin(j * Math.PI / 3) * r,
      ]
      const a = point(i, -0.08, 0.019), b = point(i + 1, -0.08, 0.019)
      const d = point(i, 0.91, 0.005), e = point(i + 1, 0.91, 0.005)
      positions.push(...a, ...d, ...b, ...b, ...d, ...e)
      c.set('#705641')
      for (let j = 0; j < 6; j++) colors.push(c.r, c.g, c.b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

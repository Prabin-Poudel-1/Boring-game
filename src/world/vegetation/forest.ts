import * as THREE from 'three'
import { instances, type Placement } from '../mesh'
import { foothillHeight } from '../terrain/mountains'
import { heightAt, noise, roadCenter, seededRandom } from '../terrain/elevation'

/** Horizontal sprays of needles give Himalayan firs a broken, tapered outline. */
function fir(seed: number) {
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
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

export function vegetation(scene: THREE.Scene) {
  const rand = seededRandom(12095)
  const groves: Placement[][] = [[], []],
    trunks: Placement[] = [],
    rocks: Placement[] = [],
    distant: Placement[] = []
  const color = (base: string, shade: number) => new THREE.Color(base).multiplyScalar(shade)
  function tree(x: number, z: number, height: number) {
    const y = heightAt(x, z) - 0.09,
      yaw = rand() * 6.283
    const breadth = height * (0.82 + rand() * 0.42)
    groves[rand() > 0.5 ? 0 : 1].push({
      x,
      y,
      z,
      sx: breadth,
      sy: height,
      sz: breadth,
      yaw,
      tint: color('#bfcfbb', 0.63 + rand() * 0.4),
    })
    trunks.push({
      x,
      y: y + height * 0.4,
      z,
      sx: height * 0.014,
      sy: height * 0.8,
      sz: height * 0.014,
      yaw,
    })
  }
  for (let i = 0; i < 1450; i++) {
    const x = -168 + 336 * rand(),
      z = -310 + 426 * rand()
    const offset = Math.abs(x - roadCenter(z))
    // Meadows alternate with groves, with a wider opening around the start.
    if (offset < 8.5 || (z > -25 && z < 12 && offset < 16)) continue
    const density = noise(x * 0.026 + 12, z * 0.031) + 0.5 * noise(x * 0.071, z * 0.069)
    if (density < 0.1 || (offset < 25 && rand() < 0.63)) continue
    tree(x, z, 3.3 + Math.pow(rand(), 0.68) * 8)
  }
  tree(roadCenter(-24) + 13, -24, 9.5)
  tree(roadCenter(-29) + 15.4, -29, 7.8)
  tree(roadCenter(-39) - 17, -39, 7.6)
  for (let i = 0; i < 1220; i++) {
    const a = rand() * Math.PI * 2,
      r = 235 + rand() * 164
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r - 52
    const y = foothillHeight(x, z)
    if (y < 2 || (Math.abs(x) < 165 && z > -305 && z < 105) || noise(x * 0.032, z * 0.028) < -0.24)
      continue
    const h = 2.6 + rand() * 4.4
    distant.push({
      x,
      y: y + h * 0.44,
      z,
      sx: h * 0.196,
      sy: h,
      sz: h * 0.196,
      yaw: a,
      tint: color('#677968', 0.85 + rand() * 0.15),
    })
  }
  const farConifer = new THREE.ConeGeometry(1, 1, 5)
  instances(scene, farConifer, new THREE.MeshStandardMaterial(), distant)
  instances(
    scene,
    new THREE.CylinderGeometry(0.56, 1, 1, 5),
    new THREE.MeshStandardMaterial({ color: '#605a46' }),
    trunks,
  )
  const leaves = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    side: THREE.DoubleSide,
  })
  groves.forEach((group, index) => instances(scene, fir(207 + index), leaves, group, true))

  for (let i = 0; i < 950; i++) {
    const z = -302 + rand() * 405
    const x =
      i < 370 ? roadCenter(z) + (rand() < 0.5 ? 1 : -1) * (4.65 + rand() * 6) : -162 + rand() * 324
    const d = Math.abs(x - roadCenter(z))
    if (d < 4.58) continue
    const s = d < 8 ? 0.045 + rand() * 0.18 : 0.08 + Math.pow(rand(), 4.1) * 1.38
    rocks.push({
      x,
      y: heightAt(x, z) - s * 0.08,
      z,
      sx: s * (0.9 + rand() * 0.6),
      sy: s * (0.43 + rand() * 0.36),
      sz: s,
      yaw: rand() * 6.28,
      tint: color(rand() < 0.56 ? '#979584' : '#8b8e82', 0.8 + rand() * 0.38),
    })
  }
  const rock = new THREE.IcosahedronGeometry(1, 1)
  const vertices = rock.getAttribute('position'),
    rockColors = []
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i)
    const displacement = 0.94 + 0.17 * noise(x * 3.2 + y, z * 3.2)
    vertices.setXYZ(i, x * displacement + 0.16 * y, y * displacement, z * displacement + 0.12 * x)
    const lichen = 0.72 + 0.19 * noise(x * 4, z * 4) + 0.09 * y
    rockColors.push(lichen, lichen * 1.005, lichen * 0.98)
  }
  rock.setAttribute('color', new THREE.Float32BufferAttribute(rockColors, 3))
  rock.computeVertexNormals()
  instances(
    scene,
    rock,
    new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true }),
    rocks,
    true,
  )

  // Low tufts catch the light in the open meadow and beside the gravel verge.
  const grass: Placement[] = []
  const blades = [],
    tints = [],
    bladeTint = new THREE.Color()
  for (let i = 0; i < 9; i++) {
    const x = (rand() - 0.5) * 0.6,
      z = (rand() - 0.5) * 0.6,
      a = rand() * 6.28,
      w = 0.013 + rand() * 0.014,
      h = 0.17 + rand() * 0.17
    blades.push(
      x - w * Math.cos(a),
      0,
      z - w * Math.sin(a),
      x + w * Math.cos(a),
      0,
      z + w * Math.sin(a),
      x + 0.12 * Math.cos(a),
      h,
      z + 0.12 * Math.sin(a),
    )
    bladeTint.set(rand() < 0.6 ? '#858d62' : '#717f58')
    for (let j = 0; j < 3; j++) tints.push(bladeTint.r, bladeTint.g, bladeTint.b)
  }
  for (let i = 0; i < 6800; i++) {
    const z = -300 + rand() * 400,
      x = roadCenter(z) + (rand() < 0.5 ? 1 : -1) * (4.7 + Math.pow(rand(), 1.7) * 70)
    const scale = 0.38 + rand() * 0.68
    grass.push({
      x,
      y: heightAt(x, z) - 0.045,
      z,
      sx: scale,
      sy: scale,
      sz: scale,
      yaw: rand() * 6.28,
    })
  }
  const tuft = new THREE.BufferGeometry()
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3))
  tuft.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3))
  tuft.computeVertexNormals()
  instances(
    scene,
    tuft,
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }),
    grass,
  )
}

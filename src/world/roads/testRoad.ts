import * as THREE from 'three'
import { grain, instances, type Placement } from '../mesh'
import {
  heightAt,
  roadCenter,
  ROAD_HALF_WIDTH,
  seededRandom,
  WORLD_BOUNDS,
} from '../terrain/elevation'

export function road(scene: THREE.Scene) {
  const random = seededRandom(608)
  const baseMaterial = new THREE.MeshStandardMaterial({
    color: '#50534f',
    roughness: 1,
    map: grain(113, 66),
  })
  const shoulderMaterial = new THREE.MeshStandardMaterial({
    color: '#b3aa8d',
    roughness: 1,
    map: grain(38, 90),
  })
  function ribbon(
    inner: number,
    outer: number,
    start: number,
    end: number,
    lift: number,
    material: THREE.Material,
  ) {
    const pos = [],
      uv = [],
      indices = []
    const steps = Math.ceil((end - start) / 1.15)
    for (let i = 0; i <= steps; i++) {
      const z = start + ((end - start) * i) / steps,
        x = roadCenter(z)
      pos.push(
        x + inner,
        heightAt(x + inner, z) + lift,
        z,
        x + outer,
        heightAt(x + outer, z) + lift,
        z,
      )
      uv.push(inner / 3, z / 3, outer / 3, z / 3)
      if (i < steps) {
        const k = i * 2
        indices.push(k, k + 2, k + 1, k + 2, k + 3, k + 1)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, material)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const { minZ, maxZ } = WORLD_BOUNDS
  ribbon(-ROAD_HALF_WIDTH - 0.85, ROAD_HALF_WIDTH + 0.85, minZ, maxZ, 0.054, shoulderMaterial)
  ribbon(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, minZ, maxZ, 0.08, baseMaterial)
  const whitewash = new THREE.MeshStandardMaterial({
    color: '#c9c8b3',
    roughness: 1,
    map: baseMaterial.map,
  })
  for (const side of [-1, 1]) {
    const edge = side * (ROAD_HALF_WIDTH - 0.21)
    ribbon(edge - 0.045, edge + 0.045, minZ, maxZ, 0.091, whitewash)
  }
  const dash: number[] = [],
    colors: number[] = [],
    tint = new THREE.Color()
  for (let z = minZ + 2; z < maxZ - 4; z += 8) {
    const half = 0.061,
      end = z + 3.1,
      y1 = heightAt(roadCenter(z), z) + 0.095,
      y2 = heightAt(roadCenter(end), end) + 0.095
    const a = [roadCenter(z) - half, y1, z],
      b = [roadCenter(z) + half, y1, z]
    const c = [roadCenter(end) - half, y2, end],
      d = [roadCenter(end) + half, y2, end]
    dash.push(...a, ...c, ...b, ...c, ...d, ...b)
    tint.set('#d9c38b').multiplyScalar(0.86 + random() * 0.13)
    for (let j = 0; j < 6; j++) colors.push(tint.r, tint.g, tint.b)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(dash, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  const marks = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
  )
  marks.receiveShadow = true
  scene.add(marks)
  const markers: Placement[] = [],
    bands: Placement[] = [],
    paint: Placement[] = []
  for (let z = minZ + 5; z < maxZ; z += 13) {
    for (const side of [-1, 1]) {
      const x = roadCenter(z) + side * (ROAD_HALF_WIDTH + 1.12)
      const y = heightAt(x, z),
        yaw = random() * 0.13
      markers.push({ x, y: y + 0.4, z, sx: 0.2, sy: 0.8, sz: 0.21, yaw })
      bands.push({ x, y: y + 0.56, z, sx: 0.206, sy: 0.17, sz: 0.216, yaw })
      paint.push({ x, y: y + 0.57, z: z + 0.113, sx: 0.095, sy: 0.062, sz: 0.013, yaw: 0 })
    }
  }
  const box = new THREE.BoxGeometry()
  instances(scene, box, new THREE.MeshStandardMaterial({ color: '#ddd8c3' }), markers, true)
  instances(scene, box, new THREE.MeshStandardMaterial({ color: '#424941' }), bands)
  instances(scene, box, new THREE.MeshStandardMaterial({ color: '#d1ab68' }), paint)
}

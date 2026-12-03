import * as THREE from 'three'
import { seededRandom } from './terrain/elevation'

export function grid(
  nx: number,
  nz: number,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  elevation: (x: number, z: number) => number,
  paint?: (x: number, y: number, z: number, normal: THREE.Vector3, color: THREE.Color) => void,
) {
  const points = [],
    uvs = [],
    indices = []
  for (let j = 0; j <= nz; ++j) {
    for (let i = 0; i <= nx; ++i) {
      const x = x0 + (i * (x1 - x0)) / nx,
        z = z0 + (j * (z1 - z0)) / nz
      points.push(x, elevation(x, z), z)
      uvs.push(x / 7, z / 7)
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i,
          b = a + nx + 1
        indices.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  const vertices = new THREE.Float32BufferAttribute(points, 3)
  geo.setAttribute('position', vertices)
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  if (!paint) return geo
  const normals = geo.getAttribute('normal'),
    n = new THREE.Vector3(),
    c = new THREE.Color()
  const colors = new Float32Array(vertices.count * 3)
  for (let i = 0; i < vertices.count; i++) {
    n.fromBufferAttribute(normals, i)
    paint(vertices.getX(i), vertices.getY(i), vertices.getZ(i), n, c)
    c.toArray(colors, i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geo
}

/** Locally synthesised, tileable fine aggregate detail, sampled in world space. */
export function grain(seed: number, spread: number) {
  const random = seededRandom(seed)
  const size = 128,
    data = new Uint8Array(size * size * 4)
  for (let i = 0; i < data.length; i += 4) {
    const v = 255 - Math.floor(random() * spread)
    data.set([v, v, v, 255], i)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export interface Placement {
  x: number
  y: number
  z: number
  sx: number
  sy: number
  sz: number
  yaw: number
  tint?: THREE.Color
}
export function instances(
  scene: THREE.Scene,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  points: Placement[],
  shadows = false,
) {
  if (!points.length) return
  // A mat4 consumes 64 bytes. A 256-instance batch fits WebGL 2's
  // minimum 16 KiB uniform block. Nearby instances also cull together.
  const batchSize = 256
  const sorted = points.slice().sort((a, b) => a.z - b.z)
  const transform = new THREE.Object3D()
  for (let offset = 0; offset < sorted.length; offset += batchSize) {
    const count = Math.min(batchSize, sorted.length - offset)
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    for (let index = 0; index < count; index++) {
      const p = sorted[offset + index]
      transform.position.set(p.x, p.y, p.z)
      transform.scale.set(p.sx, p.sy, p.sz)
      transform.rotation.y = p.yaw
      transform.updateMatrix()
      mesh.setMatrixAt(index, transform.matrix)
      if (p.tint) mesh.setColorAt(index, p.tint)
    }
    mesh.computeBoundingSphere()
    mesh.castShadow = shadows
    mesh.receiveShadow = true
    scene.add(mesh)
  }
}

import * as THREE from 'three'
import type { TileData, Species } from './types'

const pine = new THREE.ConeGeometry(1, 1, 6)
const shrub = new THREE.IcosahedronGeometry(1, 1)
const grass = new THREE.ConeGeometry(1, 1, 3)
const rock = new THREE.IcosahedronGeometry(1, 0)
const geometries: Record<Species, THREE.BufferGeometry> = { pine, shrub, grass, rock }
const materials: Record<Species, THREE.MeshStandardMaterial> = {
  pine: new THREE.MeshStandardMaterial({ color: '#637259', roughness: 0.98, flatShading: true }),
  shrub: new THREE.MeshStandardMaterial({ color: '#859260', roughness: 1, flatShading: true }),
  grass: new THREE.MeshStandardMaterial({
    color: '#9b9865',
    roughness: 1,
    flatShading: true,
    side: THREE.DoubleSide,
  }),
  rock: new THREE.MeshStandardMaterial({ color: '#98968b', roughness: 0.98, flatShading: true }),
}
const stride = 6,
  batchMax = 240
export function makeTileVisual(data: TileData) {
  const group = new THREE.Group()
  group.name = `Himalaya tile ${data.ix},${data.iz} LOD ${data.lod}`
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(data.colors, 3, true))
  geometry.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2))
  geometry.setIndex(new THREE.BufferAttribute(data.indices, 1))
  const surface = new THREE.Mesh(geometry, tileMaterial)
  surface.receiveShadow = true
  surface.name = 'Elevation blended tile'
  group.add(surface)
  let gpuBytes = data.byteLength
  for (const species of Object.keys(geometries) as Species[]) {
    const values = data.vegetation[species],
      count = values.length / stride
    for (let offset = 0; offset < count; offset += batchMax) {
      const n = Math.min(batchMax, count - offset)
      const mesh = new THREE.InstancedMesh(geometries[species], materials[species], n)
      const transform = new THREE.Object3D(),
        shade = new THREE.Color()
      for (let i = 0; i < n; i++) {
        const at = (offset + i) * stride,
          [x, y, z, size, yaw, tint] = values.slice(at, at + stride)
        transform.position.set(x, y + size * 0.5, z)
        transform.rotation.set(0, yaw, 0)
        transform.scale.set(
          size * (species === 'rock' ? 0.65 : species === 'grass' ? 0.28 : 0.55),
          size,
          size * (species === 'rock' ? 0.6 : species === 'grass' ? 0.28 : 0.55),
        )
        transform.updateMatrix()
        mesh.setMatrixAt(i, transform.matrix)
        shade.setScalar(tint)
        mesh.setColorAt(i, shade)
      }
      mesh.computeBoundingSphere()
      mesh.castShadow = species === 'pine' || species === 'rock'
      mesh.receiveShadow = true
      group.add(mesh)
      gpuBytes += n * 64 + (mesh.instanceColor?.array.byteLength ?? 0)
    }
  }
  return {
    group,
    gpuBytes,
    vegetationCount: data.vegetationCount,
    byteLength: data.byteLength,
    dispose() {
      geometry.dispose()
      for (const child of [...group.children])
        if (child instanceof THREE.InstancedMesh) child.dispose()
      group.clear()
    },
  }
}
const tileMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 })
export function disposeTileAssets() {
  for (const geometry of Object.values(geometries)) geometry.dispose()
  for (const material of Object.values(materials)) material.dispose()
  tileMaterial.dispose()
}

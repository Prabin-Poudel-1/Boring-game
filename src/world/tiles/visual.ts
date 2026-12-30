import { MeshSSSNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu'
import { attribute, materialColor, positionGeometry, uniform, vec3 } from 'three/tsl'
import * as THREE from 'three'
import { fir } from '../vegetation/fir'
import { surfaceMaps } from '../surfaces'
import type { TileData, Species } from './types'

// Share the trunk and whorls in one geometry per LOD to retain instancing.
function conifer(tiers: number, sides: number) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  function layer(base: number, top: number, radius: number, phase: number, color: string, trunk = false) {
    const tint = new THREE.Color(color)
    const start = positions.length / 3
    for (let i = 0; i < sides; i++) {
      const a = phase + Math.PI * 2 * i / sides
      const r = radius * (trunk ? 1 : 0.94 + 0.13 * Math.sin(i * 13.6 + phase))
      const x = Math.cos(a) * r, z = Math.sin(a) * r
      positions.push(x, base + (trunk ? 0 : Math.sin(i * 3 + phase) * 0.035), z)
      positions.push(trunk ? x * 0.65 : 0, top, trunk ? z * 0.65 : 0)
      colors.push(tint.r * 0.65, tint.g * 0.65, tint.b * 0.65, tint.r, tint.g, tint.b)
      const k = start + i * 2, next = start + ((i + 1) % sides) * 2
      indices.push(k, k + 1, next)
      if (trunk) indices.push(next, k + 1, next + 1)
      else if (i > 0 && i < sides - 1) indices.push(start, k, next)
    }
  }
  layer(-0.57, -0.06, 0.043, 0, '#73573c', true)
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1)
    layer(-0.34 + 0.52 * t, 0.12 + 0.38 * t, 0.46 - t * 0.25, i * 2.4,
      i === 0 ? '#365648' : i === tiers - 1 ? '#70865f' : '#506d53')
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  shape.setIndex(indices)
  shape.computeVertexNormals()
  return shape
}
function grassClump() {
  const positions: number[] = [], colors: number[] = []
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4, x = Math.cos(a), z = Math.sin(a), r = Math.sqrt(i / 18)
    const height = 0.54 - 0.4 * r + 0.18 * Math.sin(i * 5.2)
    positions.push(
      r * x - 0.072 * z, -0.63, r * z + 0.072 * x,
      r * x + 0.072 * z, -0.63, r * z - 0.072 * x,
      r * x * 1.38 + 0.32, height, r * z * 1.43,
    )
    colors.push(0.32, 0.41, 0.25, 0.46, 0.5, 0.34, 1.45, 1.38, 1.08)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}
const pine = fir(207, true).translate(0, -0.5, 0).scale(1.85, 1, 1.85)
const distantPine = conifer(2, 5)
const shrub = new THREE.IcosahedronGeometry(1, 1)
const grass = grassClump()
const rock = new THREE.IcosahedronGeometry(1, 0)
const geometries: Record<Species, THREE.BufferGeometry> = { pine, shrub, grass, rock }
function foliage(options: THREE.MeshStandardMaterialParameters) {
  const leaf = new MeshSSSNodeMaterial(options)
  leaf.thicknessColorNode = vec3(0.09, 0.14, 0.035)
  leaf.thicknessScaleNode = uniform(1.55)
  leaf.thicknessAmbientNode = uniform(0.015)
  return leaf
}
const materials: Record<Species, MeshStandardNodeMaterial> = {
  pine: foliage({ vertexColors: true, roughness: 0.98, flatShading: true, side: THREE.DoubleSide }),
  shrub: foliage({ color: '#859260', roughness: 1, flatShading: true }),
  grass: foliage({
    color: '#b7b675',
    vertexColors: true,
    roughness: 1,
    flatShading: true,
    side: THREE.DoubleSide,
  }),
  rock: new MeshStandardNodeMaterial({ color: '#98968b', roughness: 0.98, flatShading: true }),
}
// Instance attributes are a stable shader interface. In contrast to a per-mesh
// uniform array, the shader is independent of tree count and mesh identity.
const origin = attribute('plantOrigin', 'vec3')
const size = attribute('plantScale', 'vec3')
const rotation = attribute('plantRotation', 'vec2')
const local = positionGeometry.mul(size)
const world = vec3(
  local.x.mul(rotation.x).add(local.z.mul(rotation.y)), local.y,
  local.z.mul(rotation.x).sub(local.x.mul(rotation.y)),
).add(origin)
for (const material of Object.values(materials)) {
  material.positionNode = world
  material.colorNode = materialColor.rgb.mul(attribute('plantTint', 'vec3'))
}

const stride = 6
function plantBatch(species: Species, data: TileData) {
  const values = data.vegetation[species], count = values.length / stride
  const shape = species === 'pine' && data.lod > 0 ? distantPine : geometries[species]
  const batch = new THREE.InstancedBufferGeometry()
  batch.instanceCount = count
  // Independent attribute handles prevent unloading a tile from invalidating
  // another tile's GPU buffers. The immutable CPU arrays remain shared.
  let bytes = 0
  for (const [name, source] of Object.entries(shape.attributes)) {
    batch.setAttribute(name, new THREE.BufferAttribute(source.array, source.itemSize))
    bytes += source.array.byteLength
  }
  if (shape.index) {
    batch.setIndex(new THREE.BufferAttribute(shape.index.array, 1))
    bytes += shape.index.array.byteLength
  }
  const offsets = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  const scales = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  const angles = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2)
  const tints = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  const low = species === 'rock' || species === 'shrub'
  const sx = species === 'rock' ? 0.65 : species === 'grass' ? 0.94 : 0.55
  const sz = species === 'rock' ? 0.60 : sx
  const bounds = new THREE.Box3(), center = new THREE.Vector3()
  let radius = 0
  for (let i = 0; i < count; i++) {
    const at = i * stride, scale = values[at + 3], yaw = values[at + 4], t = values[at + 5]
    center.set(values[at], values[at + 1] + scale * (low ? 0.13 : 0.5), values[at + 2])
    bounds.expandByPoint(center)
    radius = Math.max(radius, scale)
    offsets.setXYZ(i, center.x, center.y, center.z)
    scales.setXYZ(i, scale * sx, scale * (low ? 0.46 : 1), scale * sz)
    angles.setXY(i, Math.cos(yaw), Math.sin(yaw))
    if (species === 'pine') tints.setXYZ(i, t * 0.75, t * 0.91, t * 0.79)
    else tints.setXYZ(i, t, t, t)
  }
  batch.setAttribute('plantOrigin', offsets)
  batch.setAttribute('plantScale', scales)
  batch.setAttribute('plantRotation', angles)
  batch.setAttribute('plantTint', tints)
  batch.boundingBox = bounds.expandByScalar(radius * 2)
  batch.boundingSphere = batch.boundingBox.getBoundingSphere(new THREE.Sphere())
  const mesh = new THREE.Mesh(batch, materials[species])
  mesh.castShadow = species === 'pine' || species === 'rock'
  mesh.receiveShadow = true
  return { mesh, bytes: bytes + count * 11 * 4 }
}

export function makeTileVisual(data: TileData) {
  const group = new THREE.Group()
  group.name = `Himalaya tile ${data.ix},${data.iz} LOD ${data.lod}`
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(data.colors, 4, true))
  geometry.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2))
  geometry.setIndex(new THREE.BufferAttribute(data.indices, 1))
  const surface = new THREE.Mesh(geometry, tileMaterial)
  surface.receiveShadow = true
  surface.name = 'Elevation blended tile'
  group.add(surface)
  let gpuBytes = data.byteLength
  for (const species of Object.keys(geometries) as Species[]) {
    if (!data.vegetation[species].length) continue
    const { mesh, bytes } = plantBatch(species, data)
    group.add(mesh)
    gpuBytes += bytes
  }
  return {
    group,
    gpuBytes,
    vegetationCount: data.vegetationCount,
    byteLength: data.byteLength,
    dispose() {
      for (const child of group.children) if (child instanceof THREE.Mesh) child.geometry.dispose()
      group.clear()
    },
  }
}
const tileMaterial = new THREE.MeshStandardMaterial({
  ...surfaceMaps('meadow'), vertexColors: true, roughness: 0.97,
  color: new THREE.Color(1.24, 1.29, 1.27),
})
export function disposeTileAssets() {
  for (const geometry of Object.values(geometries)) geometry.dispose()
  for (const material of Object.values(materials)) material.dispose()
  distantPine.dispose()
  tileMaterial.normalMap?.dispose()
  tileMaterial.aoMap?.dispose()
  tileMaterial.map?.dispose()
  tileMaterial.dispose()
}

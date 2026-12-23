import { addStalls } from './environment/stalls'
import * as THREE from 'three'
import { timberDetails } from './environment/timber'
import { addRoadside } from './environment/roadside'
import { surfaceTexture } from './surfaces'
import {
  buildings,
  bridges,
  landmarks,
  roads,
  sampleRoad,
  settlements,
  riverAt,
  heightAt,
  type Building,
  type Road,
  type RoadSample,
} from './region'

export interface WorldCollider {
  kind: 'building' | 'bridge' | 'barrier' | 'wall' | 'stall'
  x: number
  y: number
  z: number
  hx: number
  hy: number
  hz: number
  yaw: number
  pitch?: number
}
function ribbon(
  road: Road,
  startS = 0,
  endS = road.length,
  width = road.width,
  step = 2,
  offset = 0.075,
) {
  const vertices: number[] = [],
    indices: number[] = [],
    uvs: number[] = []
  const samples: RoadSample[] = []
  // Continue the lane through the Baglung junction behind the starting camera.
  const apron = road.id === 'baglung-kagbeni' && startS === 0
  if (apron) {
    const start = sampleRoad(road, 0)
    const next = sampleRoad(road, 1)
    for (let s = -12; s < 0; s += 2) {
      const x = start.x + (next.x - start.x) * s
      const z = start.z + (next.z - start.z) * s
      samples.push({ x, y: heightAt(x, z), z, s })
    }
  }
  for (let s = startS; s < endS; s += step) samples.push(sampleRoad(road, s))
  samples.push(sampleRoad(road, endS))
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i],
      a = p.s < 0 ? p : sampleRoad(road, Math.max(startS, p.s - 1)),
      b = p.s < 0 ? samples[i + 1] : sampleRoad(road, Math.min(endS, p.s + 1))
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1,
      nx = -(b.z - a.z) / length,
      nz = (b.x - a.x) / length
    vertices.push(
      p.x + (nx * width) / 2,
      p.y + offset,
      p.z + (nz * width) / 2,
      p.x - (nx * width) / 2,
      p.y + offset,
      p.z - (nz * width) / 2,
    )
    if (i + 1 < samples.length) {
      const k = i * 2
      indices.push(k, k + 2, k + 1, k + 2, k + 3, k + 1)
    }
    uvs.push(0, p.s / 18, 1, p.s / 18)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
function mesh(
  scene: THREE.Scene,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  receive = true,
) {
  const o = new THREE.Mesh(geometry, material)
  o.receiveShadow = receive
  o.castShadow = false
  scene.add(o)
  return o
}
function gableRoof() {
  const p = [
    -0.56, 0, -0.55, 0.56, 0, -0.55, 0, 0.48, -0.55, -0.56, 0, 0.55, 0.56, 0, 0.55, 0, 0.48, 0.55,
  ]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1], 2))
  g.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 2, 5, 4, 2, 4, 1, 0, 1, 4, 0, 4, 3])
  g.computeVertexNormals()
  return g
}
function buildingTransform(building: Building, yOffset: number, scale: THREE.Vector3, offsetZ = 0, offsetX = 0) {
  const object = new THREE.Object3D()
  object.position.set(
    building.x + Math.sin(building.yaw) * offsetZ + Math.cos(building.yaw) * offsetX,
    building.y + yOffset,
    building.z + Math.cos(building.yaw) * offsetZ - Math.sin(building.yaw) * offsetX,
  )
  object.rotation.y = building.yaw
  object.scale.copy(scale)
  object.updateMatrix()
  return object.matrix
}
function createSettlementMeshes(scene: THREE.Scene) {
  const colliders: WorldCollider[] = []
  const plaster = surfaceTexture('plaster'), slate = surfaceTexture('slate')
  const wallGeometry = new THREE.BoxGeometry(1, 1, 1),
    roofGeometry = gableRoof()
  for (const town of settlements) {
    const group = buildings.filter((b) => b.settlementId === town.id)
    if (!group.length) continue
    const palette =
      town.kind === 'valley'
        ? {
            walls: ['#f3d9b4', '#f4e8d5', '#d4ad81'],
            roof: '#566069',
            trim: '#483d32',
            glass: '#425662',
          }
        : town.kind === 'mountain'
          ? {
              walls: ['#73756c', '#8b8979', '#666c66'],
              roof: '#424943',
              trim: '#493f34',
              glass: '#4b6060',
            }
          : {
              walls: ['#9a947e', '#c0b99f', '#827f74'],
              roof: '#494a43',
              trim: '#47433a',
              glass: '#4e6263',
            }
    const wallMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.92,
      map: plaster,
    })
    const roofMaterial = new THREE.MeshStandardMaterial({
      color: palette.roof,
      map: slate,
      roughness: 0.96,
      flatShading: true,
    })
    const trimMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })
    const wall = new THREE.InstancedMesh(wallGeometry, wallMaterial, group.length),
      roof = new THREE.InstancedMesh(roofGeometry, roofMaterial, group.length)
    const joinery = new THREE.InstancedMesh(
      timberDetails(palette.trim, palette.glass), trimMaterial, group.length,
    )
    const color = new THREE.Color()
    group.forEach((b, i) => {
      wall.setMatrixAt(
        i,
        buildingTransform(b, b.height / 2 - 0.8, new THREE.Vector3(b.width, b.height + 1.6, b.depth)),
      )
      color.set(palette.walls[i % palette.walls.length])
      wall.setColorAt(i, color)
      roof.setMatrixAt(
        i,
        buildingTransform(
          b,
          b.height,
          new THREE.Vector3(b.width * 1.045, b.height * 0.64, b.depth * 1.18),
        ),
      )
      joinery.setMatrixAt(i, buildingTransform(b, 0, new THREE.Vector3(b.width, b.height, b.depth)))
      colliders.push({
        kind: 'building',
        x: b.x,
        y: b.y + b.height / 2,
        z: b.z,
        hx: b.width / 2,
        hy: b.height / 2,
        hz: b.depth / 2,
        yaw: b.yaw,
      })
    })
    for (const object of [wall, roof, joinery]) {
      object.castShadow = true
      object.receiveShadow = true
      object.computeBoundingSphere()
      scene.add(object)
    }
    const plaque = document.createElement('canvas')
    plaque.width = 512
    plaque.height = 96
    const c = plaque.getContext('2d')!
    c.fillStyle = '#202823'
    c.fillRect(0, 0, 512, 96)
    c.fillStyle = '#e6c581'
    c.fillRect(8, 8, 496, 80)
    c.fillStyle = '#26302c'
    c.font = 'bold 40px Arial'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(town.name.toUpperCase(), 256, 48)
    const map = new THREE.CanvasTexture(plaque)
    map.colorSpace = THREE.SRGBColorSpace
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: true }))
    sign.position.set(town.x, town.y + 17, town.z)
    sign.scale.set(25, 4.7, 1)
    scene.add(sign)
    for (const material of [wallMaterial, roofMaterial, trimMaterial])
      (material.userData as { townOwned?: boolean }).townOwned = true
    const _ = sign
  }
  return colliders
}
function createRoads(scene: THREE.Scene) {
  const track = surfaceTexture('track')
  const materials = {
    asphalt: new THREE.MeshStandardMaterial({ map: surfaceTexture('asphalt'), roughness: 0.89 }),
    gravel: new THREE.MeshStandardMaterial({ map: track, color: '#c7b799', roughness: 1 }),
    dirt: new THREE.MeshStandardMaterial({ map: track, color: '#ab8863', roughness: 1 }),
    bridge: new THREE.MeshStandardMaterial({ color: '#655e4e', roughness: 0.92 }),
  }
  const colliders: WorldCollider[] = []
  for (const road of roads) {
    const gaps = bridges.filter((b) => b.roadId === road.id)
    const intervals: { a: number; b: number }[] = []
    let start = 0
    for (const bridge of gaps) {
      if (bridge.startS > start) intervals.push({ a: start, b: bridge.startS })
      start = bridge.endS
    }
    if (start < road.length) intervals.push({ a: start, b: road.length })
    for (const section of intervals) {
      const paved = road.kind === 'asphalt'
      const shoulder = paved ? 1.15 : 0.45
      const surface = ribbon(road, section.a, section.b, road.width + shoulder, 2, paved ? 0.09 : 0.055)
      mesh(scene, surface, materials[road.kind])
    }
    if (road.kind === 'asphalt') {
      const marks: number[] = [],
        indices: number[] = []
      for (let s = 5; s < road.length; s += 18) {
        if (gaps.some((g) => s >= g.startS - 8 && s <= g.endS + 8)) continue
        const p = sampleRoad(road, s),
          a = sampleRoad(road, s - 1.2),
          b = sampleRoad(road, s + 1.2),
          length = Math.hypot(b.x - a.x, b.z - a.z) || 1,
          nx = -(b.z - a.z) / length,
          nz = (b.x - a.x) / length,
          k = marks.length / 3
        marks.push(
          p.x + nx * 0.085,
          p.y + 0.11,
          p.z + nz * 0.085,
          p.x - nx * 0.085,
          p.y + 0.11,
          p.z - nz * 0.085,
        )
        indices.push(k, k + 2, k + 1, k + 2, k + 3, k + 1)
        const end = sampleRoad(road, s + 6)
        marks.push(
          end.x + nx * 0.085,
          end.y + 0.11,
          end.z + nz * 0.085,
          end.x - nx * 0.085,
          end.y + 0.11,
          end.z - nz * 0.085,
        )
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(marks, 3))
      g.setIndex(indices)
      g.computeVertexNormals()
      mesh(scene, g, new THREE.MeshStandardMaterial({ color: '#d0be91', roughness: 0.9 }), false)
    }
  }
  for (const bridge of bridges) {
    const road = roads.find((r) => r.id === bridge.roadId)!,
      supportStart = Math.max(0, bridge.startS - 8),
      supportEnd = Math.min(road.length, bridge.endS + 8),
      length = supportEnd - supportStart
    // Extend the deck onto both road approaches so its collider overlaps the
    // terrain-supported road instead of exposing a small vertical step.
    mesh(scene, ribbon(road, supportStart, supportEnd, bridge.width, 1, 0.11), materials.bridge)
    // Short pitched colliders follow the road grade through the river crossing.
    const thickness = 0.17,
      height = 1.05,
      segmentCount = Math.ceil(length / 4),
      barrierGeometry = new THREE.BoxGeometry(thickness, height, 1),
      barrier = new THREE.InstancedMesh(
        barrierGeometry,
        new THREE.MeshStandardMaterial({ color: '#777a6f', roughness: 0.87 }),
        segmentCount * 2,
      ),
      transform = new THREE.Object3D()
    let instance = 0
    for (let s = supportStart; s < supportEnd; s += 4) {
      const endS = Math.min(supportEnd, s + 4),
        a = sampleRoad(road, s),
        b = sampleRoad(road, endS),
        center = sampleRoad(road, (s + endS) / 2),
        run = Math.hypot(b.x - a.x, b.z - a.z),
        segmentHeading = Math.atan2(b.x - a.x, -(b.z - a.z)),
        segmentYaw = -segmentHeading,
        pitch = Math.atan2(b.y - a.y, run)
      for (const side of [-1, 1]) {
        transform.position.set(
          center.x + Math.cos(segmentHeading) * side * (bridge.width / 2 - 0.1),
          center.y + height * 0.5 + 0.28,
          center.z + Math.sin(segmentHeading) * side * (bridge.width / 2 - 0.1),
        )
        transform.rotation.set(pitch, segmentYaw, 0, 'YXZ')
        transform.scale.set(1, 1, run + 0.1)
        transform.updateMatrix()
        barrier.setMatrixAt(instance++, transform.matrix)
        colliders.push({
          kind: 'barrier',
          x: transform.position.x,
          y: transform.position.y,
          z: transform.position.z,
          hx: thickness / 2,
          hy: height / 2,
          hz: run / 2 + 0.06,
          yaw: segmentYaw,
          pitch,
        })
      }
      colliders.push({
        kind: 'bridge',
        x: center.x,
        y: center.y + 0.05,
        z: center.z,
        hx: bridge.width / 2,
        // Keep the collision deck's top exactly level with the rendered road
        // ribbon to avoid a raised collision ledge at either bridge approach.
        hy: 0.06,
        hz: run / 2 + 0.06,
        yaw: segmentYaw,
        pitch,
      })
    }
    barrier.castShadow = true
    barrier.computeBoundingSphere()
    scene.add(barrier)
  }
  return colliders
}
function createWater(scene: THREE.Scene) {
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [],
    colors: number[] = []
  for (let i = 0; i <= 1024; i++) {
    const z = -2048 + i * 4,
      r = riverAt(z),
      half = r.halfWidth
    positions.push(r.x - half, r.y, z, r.x + half, r.y, z)
    uvs.push(0, z / 20, 1, z / 20)
    const shade = 0.74 + 0.13 * Math.sin(z * 0.031)
    colors.push(0.4 * shade, 0.65 * shade, 0.61 * shade, 0.48 * shade, 0.68 * shade, 0.64 * shade)
    if (i < 1024) {
      const k = i * 2
      indices.push(k, k + 2, k + 1, k + 2, k + 3, k + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const tex = document.createElement('canvas')
  tex.width = 64
  tex.height = 64
  const ctx = tex.getContext('2d')!
  ctx.fillStyle = '#d5e3df'
  ctx.fillRect(0, 0, 64, 64)
  for (let i = 0; i < 18; i++) {
    const n = ((i * 37) % 19) / 100
    ctx.strokeStyle = `rgba(66,98,95,${0.04 + n})`
    ctx.lineWidth = 1 + ((i * 7) % 3)
    ctx.beginPath()
    const y = i * 4
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(14, y - 4, 32, y + 5, 64, y)
    ctx.stroke()
  }
  const map = new THREE.CanvasTexture(tex)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  map.repeat.set(3, 2.35)
  const material = new THREE.MeshStandardMaterial({
    color: '#8fc5bf',
    vertexColors: true,
    map,
    roughness: 0.3,
    metalness: 0.13,
    transparent: true,
    opacity: 0.91,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const water = mesh(scene, g, material, false)
  water.renderOrder = 2
  for (const landmark of landmarks) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.11, 6, 7),
      new THREE.MeshStandardMaterial({ color: '#7b6850', roughness: 1 }),
    )
    pole.position.set(landmark.x, landmark.y + 3, landmark.z)
    pole.castShadow = true
    scene.add(pole)
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#e0b96b', emissive: '#49351b' }),
    )
    marker.position.set(landmark.x, landmark.y + 6.4, landmark.z)
    scene.add(marker)
  }
  return {
    update(dt: number) {
      map.offset.y -= dt * 0.12
    },
    dispose() {
      map.dispose()
      material.dispose()
      g.dispose()
    },
  }
}
function createTerraces(scene: THREE.Scene) {
  const geometry = new THREE.BufferGeometry(),
    p: number[] = [],
    ix: number[] = [],
    c: number[] = [],
    colors = ['#817c50', '#9e9363', '#79764c', '#a39a64']
  const origin = { x: 1170, z: 1180 }
  for (let row = 0; row < 12; row++) {
    const z0 = origin.z + row * 17,
      x0 = origin.x + row * 3,
      width = 255 - row * 3
    const k = p.length / 3
    p.push(
      x0,
      heightAt(x0, z0) - 0.4,
      z0,
      x0 + width,
      heightAt(x0 + width, z0) - 0.4,
      z0,
      x0,
      heightAt(x0, z0 + 12) - 0.4,
      z0 + 12,
      x0 + width,
      heightAt(x0 + width, z0 + 12) - 0.4,
      z0 + 12,
    )
    ix.push(k, k + 2, k + 1, k + 2, k + 3, k + 1)
    const col = new THREE.Color(colors[row % colors.length])
    for (let j = 0; j < 4; j++) c.push(col.r, col.g, col.b)
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
  geometry.setIndex(ix)
  geometry.computeVertexNormals()
  mesh(
    scene,
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
  )
}
export function createWorldFeatures(scene: THREE.Scene) {
  const colliders = [...createSettlementMeshes(scene), ...createRoads(scene), ...addStalls(scene)]
  addRoadside(scene)
  createTerraces(scene)
  const water = createWater(scene)
  // Landmark visibility and labels are intentionally contained to the one authored region.
  return { colliders, update: (dt: number) => water.update(dt), dispose: water.dispose }
}

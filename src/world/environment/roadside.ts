import * as THREE from 'three'
import { bridges, heightAt, nearestRoad, roads, sampleRoad, type Road } from '../region'
import { instances, type Placement } from '../mesh'
import { flagSpan } from './prayerFlags'

function offsetAt(road: Road, distance: number, side: number) {
  const center = sampleRoad(road, distance)
  const ahead = sampleRoad(road, distance + 1)
  const angle = Math.atan2(ahead.x - center.x, center.z - ahead.z)
  const x = center.x + Math.cos(angle) * side
  const z = center.z + Math.sin(angle) * side
  return { x, y: heightAt(x, z), z, angle }
}

// Recessed reflectors, painted caps and stone bases share a single draw batch.
function markerPost() {
  const positions: number[] = [], colors: number[] = []
  const c = new THREE.Color()
  for (const [y, h, w, color] of [
    [0.23, 0.76, 0.22, '#e8e0c6'], [0.695, 0.17, 0.22, '#363432'],
    [0.825, 0.09, 0.22, '#e8e0c6'], [0.695, 0.068, 0.13, '#eb8a32'],
  ] as const) {
    const box = new THREE.BoxGeometry(w, h, color === '#eb8a32' ? 0.198 : 0.18)
    const points = box.translate(0, y, 0).toNonIndexed().getAttribute('position')
    positions.push(...points.array)
    c.set(color)
    for (let i = 0; i < points.count; i++) colors.push(c.r, c.g, c.b)
    box.dispose()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

export function addRoadside(scene: THREE.Scene) {
  const posts: Placement[] = []
  for (const road of roads) {
    if (road.kind !== 'asphalt') continue
    for (let s = 9; s < road.length - 10; s += 27) {
      if (bridges.some(b => b.roadId === road.id && s > b.startS - 10 && s < b.endS + 10)) continue
      for (const side of [-1, 1]) {
        const {x, y, z, angle} = offsetAt(road, s, side * (road.width / 2 + 0.98))
        if (nearestRoad(x, z, 4.8)) continue
        posts.push({ x, y, z, sx: 1, sy: 1, sz: 1, yaw: -angle })
      }
    }
    // The road is clear below the lowest point of the cord.
    const left = offsetAt(road, 15, -6.1)
    const right = offsetAt(road, 18, 6.55)
    const verge = offsetAt(road, 35, 7.8)
    flagSpan(scene, [
      [left.x, left.z, 6.2], [right.x, right.z, 6.5], [verge.x, verge.z, 3.9],
    ], heightAt)
  }
  instances(scene, markerPost(), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.84,
  }), posts, true)
}

import { BoxGeometry, CircleGeometry, Color, MeshStandardMaterial, type Scene } from 'three'
import { stops } from '../../gameplay/activities/stops'
import { instances, type Placement } from '../mesh'
import { heightAt } from '../region'
import type { WorldCollider } from '../features'

export function addStalls(scene: Scene) {
  const colliders: WorldCollider[] = []
  const boxes: Placement[] = [], discs: Placement[] = []
  const wood = '#633f2b', trim = '#dda854', ivory = '#fff1cb'
  for (const { stall, kind } of stops) {
    const { x, z, yaw } = stall
    const y = heightAt(x, z) + 0.24, c = Math.cos(yaw), s = Math.sin(yaw)
    const cloth = { archery: '#a83928', water: '#287982', market: '#bb7129' }[kind]
    function part(dx: number, dy: number, dz: number, sx: number, sy: number, sz: number, tint: string) {
      return { x: x + c * dx + s * dz, y: y + dy, z: z + c * dz - s * dx,
        sx, sy, sz, yaw, tint: new Color(tint) }
    }
    boxes.push(part(0, -0.46, 0, 3.9, 1, 2.4, '#736958'),
      part(0, 0.09, 0, 4, 0.14, 2.5, wood), part(0, 1.4, -1, 3.65, 2.6, 0.13, '#865d3c'),
      part(0, 2.78, 0, 4.25, 0.16, 2.9, cloth), part(0, 2.89, 0, 4, 0.1, 2.6, trim),
      part(0, 0.57, 0.76, 3.55, 0.84, 0.64, wood), part(0, 1, 0.76, 3.7, 0.08, 0.77, trim))
    for (const side of [-1, 1]) {
      boxes.push(part(1.79 * side, 1.4, 0.96, 0.15, 2.8, 0.15, wood),
        part(1.79 * side, 2.42, 0.96, 0.24, 0.16, 0.24, trim),
        part(1.8 * side, 3.67, 0, 0.06, 1.6, 0.06, wood),
        part(1.52 * side, 4.04, 0, 0.55, 0.81, 0.05, cloth),
        part(1.52 * side, 3.75, 0, 0.55, 0.07, 0.06, ivory))
    }
    for (let i = -5; i <= 5; i++) {
      boxes.push(part(i * 0.38, 2.61, 1.4, 0.38, 0.25, 0.1, i % 2 ? cloth : ivory))
    }
    if (kind === 'archery') {
      for (const [i, tint] of [ivory, '#203238', '#388ea0', cloth, trim].entries()) {
        const radius = 0.68 - i * 0.133
        discs.push(part(0, 1.78, 0.73 + i * 0.012, radius, radius, 1, tint))
      }
    } else if (kind === 'market') {
      for (let i = 0; i < 4; i++) {
        const dx = (i - 1.5) * 0.82
        boxes.push(part(dx, 1.18, 0.72, 0.76, 0.28, 0.58, '#ad764b'),
          part(dx, 1.36, 0.72, 0.64, 0.14, 0.52, ['#9eb141', '#b53a2c', trim, ivory][i]))
      }
    } else {
      for (let i = 0; i < 3; i++) {
        boxes.push(part(0, 1.29 + i * 0.36, -0.12, 2.6 - i * 0.65, 0.25, 0.4, cloth),
          part(0, 1.4 + i * 0.36, -0.12, 2.68 - i * 0.65, 0.05, 0.44, ivory))
      }
    }
    colliders.push({ kind: 'stall', x, y: y + 1.15, z, hx: 1.96, hy: 1.65, hz: 1.22, yaw })
  }
  const material = new MeshStandardMaterial({ roughness: 0.92 })
  instances(scene, new BoxGeometry(), material, boxes, true)
  instances(scene, new CircleGeometry(1, 32), material, discs)
  return colliders
}

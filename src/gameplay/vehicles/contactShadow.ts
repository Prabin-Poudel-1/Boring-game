import {
  DataTexture, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3,
} from 'three'
import type { VehicleTelemetry } from '../../engine/vehicle/types'

// Broad chassis occlusion and four denser tire patches. Fit the plane to
// suspension hits rather than casting extra rays or inheriting body roll.
export function createContactShadow() {
  const size = 96
  const alpha = new Uint8Array(4 * size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.abs((x + 0.5) / size - 0.5) * 3.6
      const dz = Math.abs((y + 0.5) / size - 0.5) * 5.4
      const body = Math.exp(-((dx / 0.98) ** 4 + (dz / 1.77) ** 4))
      const tire = Math.exp(-(((dx - 0.8) / 0.23) ** 2 + ((dz - 1.08) / 0.35) ** 2))
      alpha[(y * size + x) * 4 + 3] = Math.min(230, 137 * body + 100 * tire)
    }
  }
  const map = new DataTexture(alpha, size, size)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  const shadow = new Mesh(new PlaneGeometry(3.6, 5.4), new MeshBasicMaterial({
    map, transparent: true, depthWrite: false, toneMapped: false,
  }))
  shadow.name = 'Rover contact occlusion'
  shadow.visible = false
  const forward = new Vector3(), right = new Vector3(), normal = new Vector3()
  const basis = new Matrix4()
  function update({ wheels, surface }: VehicleTelemetry, position: Vector3) {
    const [fl, fr, rl, rr] = wheels
    let contacts = 0
    let y = 0
    for (const wheel of wheels) {
      if (wheel.suspension.grounded) {
        contacts++
        y += wheel.suspension.contactPoint.y
      }
    }
    shadow.visible = contacts >= 3
    if (!shadow.visible) return
    const a = fl.suspension.contactPoint, b = fr.suspension.contactPoint
    const c = rl.suspension.contactPoint, d = rr.suspension.contactPoint
    right.copy(b).add(d).sub(a).sub(c).normalize()
    forward.copy(a).add(b).sub(c).sub(d).normalize()
    normal.crossVectors(right, forward).normalize()
    forward.crossVectors(normal, right)
    shadow.quaternion.setFromRotationMatrix(basis.makeBasis(right, forward, normal))
    const lift = surface === 'asphalt' ? 0.115 : surface === 'gravel' || surface === 'dirt' ? 0.078 : 0.028
    shadow.position.set(position.x, y / contacts + lift, position.z)
    shadow.material.opacity = contacts === 4 ? 0.94 : 0.48
  }
  return { shadow, update }
}

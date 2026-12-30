import {
  BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh,
  MeshBasicMaterial, type Scene, type Vector3,
} from 'three'
import { stops } from '../../gameplay/activities/stops'

// Wheeling kites over the settlements. Each wing has a short inner section
// and a swept tip that trails the downstroke. No skeleton or texture uploads.
export class Flocks {
  private readonly vertices = new BufferAttribute(new Float32Array(stops.length * 5 * 6 * 3 * 3), 3)
    .setUsage(DynamicDrawUsage)
  private readonly mesh = new Mesh(new BufferGeometry(),
    new MeshBasicMaterial({ color: 0x352e25, side: DoubleSide }))
  private elapsed = 0
  private used = 0

  constructor(scene: Scene) {
    this.mesh.geometry.setAttribute('position', this.vertices)
    // Unlit silhouettes still need a normal attribute in the shared fog pipeline.
    const normals = new BufferAttribute(new Float32Array(this.vertices.count * 3), 3)
    for (let i = 0; i < normals.count; i++) normals.setY(i, 1)
    this.mesh.geometry.setAttribute('normal', normals)
    this.mesh.visible = false
    this.mesh.name = 'Circling kites'
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }

  update(dt: number, eye: Vector3) {
    this.elapsed += dt
    this.used = 0
    for (const { position: p, heading, level } of stops) {
      const cx = p.x + Math.sin(heading)*78, cz = p.z - Math.cos(heading)*78
      if (Math.hypot(cx-eye.x, cz-eye.z) > 330) continue
      for (let i = 0; i < 5; i++) {
        const time = this.elapsed + i*1.34 + level
        const angle = time*(0.174 + i*0.009) - heading + i*0.19
        const r = 31 + i*4
        const c = Math.cos(angle), s = Math.sin(angle)
        const x = cx + r*c, z = cz + r*s, y = p.y + 21 + i*2.1 + 3*Math.sin(time*0.62)
        const flap = Math.max(0, Math.sin(time*0.83)) * Math.sin(time*12)
        for (let side = -1; side <= 1; side += 2) {
          const elbow = side*0.49, tip = side*0.96
          const lift = 0.115 + 0.2*flap + 0.07*side
          const v = this.vertices
          v.setXYZ(this.used++, x-0.31*s, y, z+0.31*c)
          v.setXYZ(this.used++, x+elbow*c-0.15*s, y+lift, z+elbow*s+0.15*c)
          v.setXYZ(this.used++, x+0.38*s, y, z-0.38*c)
          v.setXYZ(this.used++, x+0.38*s, y, z-0.38*c)
          v.setXYZ(this.used++, x+elbow*c-0.15*s, y+lift, z+elbow*s+0.15*c)
          v.setXYZ(this.used++, x+elbow*c+0.13*s, y+lift, z+elbow*s-0.13*c)
          v.setXYZ(this.used++, x+elbow*c+0.13*s, y+lift, z+elbow*s-0.13*c)
          v.setXYZ(this.used++, x+elbow*c-0.15*s, y+lift, z+elbow*s+0.15*c)
          v.setXYZ(this.used++, x+tip*c+0.16*s, y+2*lift-0.13, z+tip*s-0.16*c)
        }
      }
    }
    this.mesh.visible = this.used > 0
    this.mesh.geometry.setDrawRange(0, this.used)
    if (this.used) {
      this.vertices.clearUpdateRanges()
      this.vertices.addUpdateRange(0, this.used * 3)
      this.vertices.needsUpdate = true
    }
  }
}

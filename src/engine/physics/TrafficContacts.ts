import RAPIER from '@dimforge/rapier3d-compat'
import { Euler, Quaternion, Vector3 } from 'three'
import type { Driver } from '../../gameplay/traffic/Traffic'

type Slot = {
  body: RAPIER.RigidBody
  shape: RAPIER.Collider
  driver?: Driver
  waiting: boolean
}

// Nearby traffic gets a simple moving chassis. Rapier advances it through
// all four tire substeps. Far vehicles cost no rigid bodies or broadphase work.
export class TrafficContacts {
  private readonly slots: Slot[] = []
  private readonly rotation = new Quaternion()
  private readonly angles = new Euler()
  private readonly scratch = new Vector3()
  constructor(world: RAPIER.World) {
    for (let i = 0; i < 8; i++) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicVelocityBased())
      const shape = world.createCollider(RAPIER.ColliderDesc.cuboid(1,1,1).setFriction(0.38), body)
      body.setEnabled(false)
      this.slots.push({body,shape,waiting:false})
    }
  }

  update(fleet: Driver[], rover: Vector3, dt: number) {
    for (const slot of this.slots) {
      const d = slot.driver
      if (d && rover.distanceToSquared(this.scratch.set(d.x,d.y,d.z)) > 26**2) {
        slot.driver = undefined
        slot.body.setEnabled(false)
      }
    }
    for (const d of fleet) {
      const dist = rover.distanceToSquared(this.scratch.set(d.x,d.y,d.z))
      if (dist > 26**2) continue
      let slot: Slot | undefined
      for (const candidate of this.slots) if (candidate.driver === d) slot = candidate
      const {width,height,length} = d.size
      if (!slot) {
        if (dist > 22**2) continue
        slot = this.slots.find(s => !s.driver)
        if (!slot) continue
        slot.driver = d
        slot.shape.setHalfExtents(this.scratch.set(width*0.47,(height-0.45)/2,length*0.48))
        slot.waiting = true
      }
      // A checkpoint can land on a vehicle. Wait until the two are clear
      // before enabling contact instead of spawning an overlapping collider.
      if (slot.waiting) {
        if (dist < (length/2+3)**2) continue
        slot.waiting = false
        slot.body.setEnabled(true)
      }
      const p = d.previous
      slot.body.setTranslation(this.scratch.set(p.x,p.y+height/2+0.12,p.z),false)
      slot.body.setRotation(this.rotation.setFromEuler(
        this.angles.set(-Math.atan(d.grade), Math.atan2(d.dx,d.dz),0,'YXZ')),false)
      slot.body.setLinvel(this.scratch.set(d.x-p.x,d.y-p.y,d.z-p.z).multiplyScalar(1/dt),false)
    }
  }

  clear() {
    for (const slot of this.slots) {
      slot.driver = undefined
      slot.body.setEnabled(false)
    }
  }
}

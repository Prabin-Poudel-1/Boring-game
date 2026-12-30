import type { GroundPoint } from '../../world/region'
import { makeRoutes, type Lane } from './routes'

export const dimensions = {
  bus: { length: 7.6, width: 2.22, height: 3.02 },
  truck: { length: 6.35, width: 2.2, height: 2.95 },
  car: { length: 4.1, width: 1.78, height: 1.53 },
  bike: { length: 2.06, width: 0.66, height: 1.72 },
}
export type VehicleKind = keyof typeof dimensions
const valley: VehicleKind[] = ['car','bike','truck','car','bus','bike','car','truck','bus']
const pass: VehicleKind[] = ['bike','car','bike','car','car']
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export class Driver {
  readonly size
  readonly previous = {x:0,y:0,z:0}
  x = 0
  y = 0
  z = 0
  dx = 0
  dz = 0
  grade = 0
  speed = 0
  target = 0
  limit = 0
  leader!: Driver
  private cursor = 0

  constructor(readonly route: Lane, public s: number, readonly kind: VehicleKind, readonly id: number) {
    this.size = dimensions[kind]
    this.locate()
    this.speed = this.target = this.limit
    this.move(0)
  }

  private locate() {
    const points = this.route.points
    while (this.cursor < points.length - 2 && points[this.cursor+1].s <= this.s) this.cursor++
    const a = points[this.cursor], b = points[this.cursor+1]
    const t = (this.s-a.s)/(b.s-a.s)
    this.x = a.x + (b.x-a.x)*t
    this.y = a.y + (b.y-a.y)*t
    this.z = a.z + (b.z-a.z)*t
    this.limit = a.limit + (b.limit-a.limit)*t
    // Blend neighboring tangents to keep long bodies steady over sample joins.
    const pre = points[this.cursor-1] ?? points[points.length-2]
    const post = points[this.cursor+2] ?? points[1]
    const dx = (b.x-pre.x)*(1-t) + (post.x-a.x)*t
    const dz = (b.z-pre.z)*(1-t) + (post.z-a.z)*t
    const distance = Math.hypot(dx,dz) || 1
    this.dx = dx/distance
    this.dz = dz/distance
    this.grade = ((b.y-pre.y)*(1-t) + (post.y-a.y)*t)/distance
  }

  decide(player: GroundPoint) {
    let gap = this.leader.s - this.s
    if (gap < 0) gap += this.route.length
    gap -= (this.size.length + this.leader.size.length)*0.5
    this.target = Math.min(this.limit, Math.max(0,(gap-4)/1.55))
    const x = player.x-this.x, z = player.z-this.z
    if (Math.abs(x)>38 || Math.abs(z)>38 || Math.abs(player.y-this.y)>5) return
    const along = x*this.dx + z*this.dz
    const lateral = Math.abs(x*this.dz-z*this.dx)
    if (along > -0.5 && lateral < this.size.width/2 + 1.23) {
      const free = along - this.size.length/2 - 4.5
      this.target = Math.min(this.target, Math.max(0,free*0.68))
    }
  }

  move(dt: number) {
    this.previous.x = this.x
    this.previous.y = this.y
    this.previous.z = this.z
    this.speed += clamp(this.target-this.speed,-6.5*dt,2.65*dt)
    this.s += this.speed*dt
    if (this.s >= this.route.length) {
      this.s -= this.route.length
      this.cursor = 0
    }
    this.locate()
  }
}

// Reserve the shared space at crossing roads, including the two closely
// spaced crossings on the western switchback. Only approaching drivers wait.
class Junction {
  private owner?: Driver
  constructor(readonly x:number, readonly z:number, readonly radius:number) {}

  regulate(fleet: Driver[]) {
    const r = this.radius
    if (this.owner) {
      const d = this.owner
      const x = this.x-d.x, z = this.z-d.z
      if (x*d.dx+z*d.dz < 0 && x*x+z*z > r*r) this.owner = undefined
    }
    let nearest = r+23
    let first = this.owner
    if (!first) {
      for (const d of fleet) {
        const x = this.x-d.x, z = this.z-d.z
        if (x*x+z*z >= nearest*nearest || x*d.dx+z*d.dz < 0) continue
        first = d
        nearest = Math.sqrt(x*x+z*z)
      }
      this.owner = first
    }
    if (!first) return
    for (const d of fleet) {
      if (d === first) continue
      const x = this.x-d.x, z = this.z-d.z
      if (x*x+z*z > (r+25)**2 || x*d.dx+z*d.dz < 0) continue
      const free = Math.sqrt(x*x+z*z) - r - d.size.length/2
      d.target = Math.min(d.target, Math.max(0, free*0.7))
    }
  }
}

export class Traffic {
  readonly fleet: Driver[] = []
  private tick = 0
  private readonly crossings = [
    new Junction(-850,80,12), new Junction(-1363,-559,10),
    new Junction(-1469,-757,28), new Junction(-1303,-990,12),
    new Junction(-1130,-1160,33),
  ]
  constructor() {
    makeRoutes().forEach((route,index) => {
      const order = index < 2 ? valley : index < 4 ? pass : ['bike'] as const
      const count = Math.floor(route.length / (index < 2 ? 184 : 260))
      const lane: Driver[] = []
      for (let i = 0; i < count; i++) {
        // Stagger both directions. The first market has a morning bus,
        // an outbound car, a motorbike and a loaded truck on approach.
        let s = (i + 0.32 + Math.sin(i*7.8+index)*0.23)*route.length/count
        let kind: VehicleKind = order[(i+index)%order.length]
        if (index === 0 && i === 0) s = 19
        if (index === 1 && i >= count-3) {
          const slot = count-1-i
          s = route.length - [51, 103, 159][slot]
          kind = (['bus','bike','truck'] as const)[slot]
        }
        const driver = new Driver(route,s,kind,this.fleet.length)
        this.fleet.push(driver)
        lane.push(driver)
      }
      lane.forEach((driver,i) => { driver.leader = lane[(i+1)%lane.length] })
    })
  }

  step(dt: number, player: GroundPoint, eye: GroundPoint = player) {
    // Distant routes advance at 10 Hz. A generous margin around both the
    // rover and the free camera keeps every visible vehicle at 60 Hz.
    const think = this.tick++ % 6 === 0
    if (think) {
      for (const vehicle of this.fleet) vehicle.decide(player)
      for (const crossing of this.crossings) crossing.regulate(this.fleet)
    }
    for (const d of this.fleet) {
      if ((d.x-eye.x)**2+(d.z-eye.z)**2 < 310**2 ||
          (d.x-player.x)**2+(d.z-player.z)**2 < 60**2) d.move(dt)
      else if (think) d.move(dt*6)
    }
  }
}

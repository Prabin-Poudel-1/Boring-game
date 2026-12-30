import { heightAt, type GroundPoint } from '../region'
import type { Assignment, Ride } from '../../gameplay/missions/routes'
import type { Speaker } from '../../gameplay/characters/chatter'
import {
  Color, DynamicDrawUsage, InstancedMesh, LatheGeometry, MeshStandardMaterial, Object3D,
  Vector2, type Scene, type Vector3,
} from 'three'
import { createResidents, waitingPassengers, type Resident } from '../../gameplay/characters/residents'
import { touchDevice } from '../../config/device'

const coats = [0x228781, 0xd04930, 0xc58b22, 0x266891, 0x894375, 0x556c39, 0x993b37]
const scarves = [0xf6c047, 0xffae49, 0xb63026, 0xe8dfcf, 0x42a8ac, 0xe25929]
const skin = [0xb8754e, 0xce9063, 0xa66140, 0xd99a6f]
const dark = 0x312827
const tau = Math.PI * 2
const clamp = (x: number) => Math.max(0, Math.min(1, x))

// One shared, bevelled octagonal profile for all body parts. Only people
// close to the current camera are posed and uploaded.
export class VillageLife {
  readonly speakers: Speaker[] = Array.from({length:10}, () => ({id:-1,x:0,y:0,z:0}))
  private speakerCount = 0
  private readonly residents = createResidents()
  private readonly riders = waitingPassengers(this.residents.length)
  private transition?: {
    person: Resident; start: GroundPoint; end: GroundPoint; boarding: boolean
    time: number; duration: number
  }
  private readonly nearby: Resident[] = []
  private readonly distances = new Float32Array(this.residents.length + this.riders.length)
  private readonly byDistance = (a: Resident, b: Resident) => this.distances[a.seed] - this.distances[b.seed]
  private readonly dummy = new Object3D()
  private readonly tint = new Color()
  private readonly bodies = new InstancedMesh(
    new LatheGeometry([
      new Vector2(0, -0.5), new Vector2(0.39, -0.5), new Vector2(0.5, -0.32),
      new Vector2(0.47, 0.34), new Vector2(0.36, 0.5), new Vector2(0, 0.5),
    ], 8),
    new MeshStandardMaterial({ flatShading: true, roughness: 0.94 }), 240,
  )
  private clock = 0
  private x = 0
  private y = 0
  private z = 0
  private yaw = 0
  private scale = 1
  private cos = 1
  private sin = 0

  constructor(scene: Scene) {
    this.residents.push(...this.riders)
    const mesh = this.bodies
    mesh.name = 'Trail residents'
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.setColorAt(0, this.tint)
    scene.add(mesh)
  }

  clearTransition() {
    this.transition = undefined
  }

  transfer(ride: Ride, boarding: boolean, vehicle: Vector3, heading: number) {
    const person = this.riders.find(r => r.ride === ride)!
    const origin = person.path[0]
    const c = Math.cos(heading), s = Math.sin(heading)
    const side = boarding && (origin.x-vehicle.x)*c + (origin.z-vehicle.z)*s > 0 ? 1 : -1
    const beside = (metres: number) => {
      const x = vehicle.x + c * side * metres, z = vehicle.z + s * side * metres
      return { x, z, y: heightAt(x,z) }
    }
    const door = beside(1.18)
    const start = boarding ? origin : door, end = boarding ? door : beside(5.6)
    const duration = Math.min(3, Math.hypot(end.x-start.x,end.z-start.z) / 1.85)
    this.transition = { person, start, end, boarding, time: 0, duration: Math.max(0.4,duration) }
  }

  update(dt: number, eye: Vector3, vehicle: Vector3, active: Assignment | null = null) {
    this.clock += dt
    this.speakerCount = 0
    const mesh = this.bodies
    mesh.count = 0
    const range = touchDevice ? 85 : 120
    const tr = this.transition
    if (tr) {
      tr.time += dt
      const departed = tr.boarding && Math.hypot(vehicle.x-tr.end.x, vehicle.z-tr.end.z) > 2.5
      if (departed || tr.time > tr.duration + (tr.boarding ? 0 : 7)) this.transition = undefined
    }
    this.nearby.length = 0
    for (const person of this.residents) {
      const moving = person === this.transition?.person
      if (person.ride && !moving && active?.stage === 1 && active.id === person.ride.id) continue
      const start = moving ? this.transition!.start : person.path[0]
      if (Math.abs(start.x-eye.x) > range + person.path.length ||
          Math.abs(start.z-eye.z) > range + person.path.length) continue
      this.distances[person.seed] = person.ride ? -1 : (start.x-eye.x)**2 + (start.z-eye.z)**2
      this.nearby.push(person)
    }
    // Prioritize the local scene even where two villages or roads overlap.
    if (this.nearby.length > 10) this.nearby.sort(this.byDistance)
    for (const person of this.nearby) {
      if (mesh.count + 24 > mesh.instanceMatrix.count) break
      const available = !active || !person.ride || active.id === person.ride.id
      this.pose(person, eye, vehicle, range, available)
    }
    for (let i=this.speakerCount; i<this.speakers.length; i++) this.speakers[i].id = -1
    mesh.visible = mesh.count > 0
    if (mesh.visible) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
  }

  private part(x: number, y: number, z: number, w: number, h: number, d: number, color: number, rx = 0, rz = 0) {
    const obj = this.dummy, size = this.scale
    obj.position.set(this.x + (this.cos*x + this.sin*z)*size, this.y + y*size,
      this.z + (this.cos*z - this.sin*x)*size)
    obj.scale.set(w*size, h*size, d*size)
    obj.rotation.set(rx, this.yaw, rz, 'YXZ')
    obj.updateMatrix()
    const mesh = this.bodies
    mesh.setMatrixAt(mesh.count, obj.matrix)
    mesh.setColorAt(mesh.count++, this.tint.setHex(color))
  }

  private pose(person: Resident, eye: Vector3, vehicle: Vector3, range: number, available: boolean) {
    let { seed, path, role, yaw } = person
    const t = this.clock + seed * 3.71
    const length = path.length - 1
    let x = path[0].x, y = path[0].y, z = path[0].z
    let stride = 0, swing = 0
    const tr = this.transition?.person === person ? this.transition : undefined
    if (tr) {
      const f = clamp(tr.time / tr.duration)
      x = tr.start.x + (tr.end.x-tr.start.x)*f
      z = tr.start.z + (tr.end.z-tr.start.z)*f
      y = tr.start.y + (tr.end.y-tr.start.y)*f
      yaw = Math.atan2(tr.end.x-tr.start.x, tr.end.z-tr.start.z)
      if (f < 1) {
        stride = Math.sin(tr.time * 8)
        swing = Math.cos(tr.time * 8)
      }
    } else if (length) {
      const speed = 1.05 + seed % 4 * 0.11
      const leg = length / speed
      const half = leg + 2.2
      const phase = t % (half * 2)
      const back = phase >= half
      const elapsed = phase % half
      const metres = Math.min(length, elapsed * speed)
      const s = back ? length - metres : metres
      const i = Math.min(length - 1, Math.floor(s)), f = s - i
      const a = path[i], b = path[i + 1]
      x = a.x + (b.x-a.x)*f
      y = a.y + (b.y-a.y)*f
      z = a.z + (b.z-a.z)*f
      yaw = Math.atan2(b.x-a.x, b.z-a.z) + Math.PI * (Number(back) + clamp((elapsed-leg-0.5)/1.1))
      const walking = clamp(Math.min(metres, length-metres)*3)
      stride = Math.sin(metres * tau / 1.4) * walking
      swing = Math.cos(metres * tau / 1.4) * walking
      y += 0.032 * swing * swing
    }
    const distance = Math.hypot(eye.x-x, eye.y-y, eye.z-z)
    if (distance >= range) return
    const dx = vehicle.x-x, dz = vehicle.z-z
    const proximity = Math.hypot(dx,dz)
    const host = role === 'host'
    if (!host && !tr && proximity < 4.5) {
      const step = Math.min(2, 4.5-proximity) / Math.max(0.1, proximity)
      x -= dx * step
      z -= dz * step
      y = heightAt(x,z)
    }
    const greet = available && !tr && (person.ride || host || seed%2 === 0) ? clamp((18-proximity)/5) : 0
    const turn = Math.atan2(dx,dz)-yaw
    yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * greet * (host ? 0.8 : length ? 0.14 : 0.56)
    this.yaw = yaw
    this.cos = Math.cos(yaw)
    this.sin = Math.sin(yaw)
    this.scale = (0.94 + seed % 5 * 0.026) * clamp((range-distance)/10)
    const speaker = this.speakers[this.speakerCount++]
    speaker.id = tr || !available ? -1 : seed
    speaker.rider = person.ride?.voice
    speaker.x = x
    speaker.y = y + 1.86*this.scale
    speaker.z = z
    this.x = x
    this.y = y
    this.z = z
    const coat = coats[seed%coats.length], scarf = scarves[seed%scarves.length]
    const face = skin[seed%skin.length], pants = seed%2 ? 0x27384a : 0x493930
    const breath = Math.sin(t*2.5)*0.009
    this.part(0,1.13,0,0.49,0.62,0.31,coat)
    this.part(0,0.91,0,0.475,0.09,0.315,pants)
    this.part(0,1.418+breath,0,0.345,0.132,0.315,scarf)
    this.part(-0.09,1.27,0.155,0.107,0.27,0.045,scarf,0,0.14)
    this.part(0,1.577+breath,0.023,0.249,0.302,0.249,face)
    this.part(0,1.615+breath,-0.045,0.259,0.28,0.207,dark)
    this.part(0,1.709+breath,0,0.29,0.16,0.29,seed%3 ? coat : dark)
    this.part(0,1.667+breath,0,0.301,0.06,0.301,scarf)
    if (length || person.ride) this.part(0,1.149,-0.2,0.4,0.48,0.224,0x785238)
    const wave = greet * clamp(1.2 + 2*Math.sin(t*1.6))
    for (let side = -1; side <= 1; side += 2) {
      const lateral = side * 0.109
      const thigh = -side * stride * 0.4
      const shin = thigh + Math.max(0, side*swing) * 0.49
      const kneeY = 0.9 - Math.cos(thigh)*0.4, kneeZ = -Math.sin(thigh)*0.4
      const footY = kneeY - Math.cos(shin)*0.399, footZ = kneeZ - Math.sin(shin)*0.399
      this.part(lateral,(0.9+kneeY)/2,kneeZ/2,0.2,0.47,0.211,pants,thigh)
      this.part(lateral,(kneeY+footY)/2,(kneeZ+footZ)/2,0.16,0.46,0.17,pants,shin)
      this.part(lateral,footY-0.027,footZ+0.04,0.178,0.16,0.285,dark)
      const lift = side === 1 ? wave : 0
      const arm = side * stride * 0.34 - 0.13
      const bend = arm - 0.24 - (role === 'neighbor' ? 0.45 + 0.31*Math.sin(t*3) : 0)
      const upper = side * (0.11 + lift*1.1)
      const lower = side * (0.07 + lift*(2.7 + 0.31*Math.sin(t*10)))
      const elbowX = side*0.234 + Math.sin(upper)*0.29
      const elbowY = 1.341-Math.cos(upper)*Math.cos(arm)*0.29, elbowZ = -Math.sin(arm)*Math.cos(upper)*0.29
      const handX = elbowX+Math.sin(lower)*0.28
      const handY = elbowY-Math.cos(lower)*Math.cos(bend)*0.28, handZ = elbowZ-Math.sin(bend)*Math.cos(lower)*0.28
      this.part((side*0.234+elbowX)/2,(1.341+elbowY)/2,elbowZ/2,0.164,0.377,0.18,coat,arm,upper)
      this.part((handX+elbowX)/2,(handY+elbowY)/2,(handZ+elbowZ)/2,0.134,0.322,0.154,coat,bend,lower)
      this.part(handX,handY,handZ,0.103,0.148,0.105,face,bend,lower)
      this.part(side*0.053,1.594+breath,0.133,0.027,0.027,0.019,dark)
    }
  }
}

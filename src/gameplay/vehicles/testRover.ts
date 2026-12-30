import { lampBloom } from './lampBloom'
import { Mesh, MeshStandardMaterial, SpotLight, type Group, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  FRONT_AXLE_Z,
  REAR_AXLE_Z,
  SUSPENSION_REST_LENGTH,
  WHEEL_HALF_TRACK,
  WHEEL_RADIUS,
} from '../../engine/vehicle/spec'
import type { VehicleTelemetry, WheelId } from '../../engine/vehicle/types'

export interface WheelRig {
  id: WheelId
  steerNode: Object3D | null
  spinNode: Object3D | null
  baseY: number
}

export interface RoverVisual {
  root: Group
  wheels: WheelRig[]
  setHeadlights: (on: boolean) => void
  update: (telemetry: VehicleTelemetry) => void
  dispose: () => void
}

const STATIC_COMPRESSION = 0.11

function collectMaterialList(nodes: Object3D[]): MeshStandardMaterial[] {
  const list: MeshStandardMaterial[] = []
  for (const node of nodes) {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial) {
      list.push(node.material)
    }
  }
  return list
}

/** Original metre-scale utility body with articulated road wheels and active lights. */
export async function loadTestRover(): Promise<RoverVisual> {
  const url = `${import.meta.env.BASE_URL}assets/trail-scout.glb`
  const { scene } = await new GLTFLoader().loadAsync(url)
  const brakeNodes: Object3D[] = []
  const reverseNodes: Object3D[] = []
  const headNodes: Object3D[] = []
  scene.traverse((object) => {
    if (object instanceof Mesh) {
      object.castShadow = true
      object.receiveShadow = true
    }
    if (object.name.startsWith('light-brake-')) brakeNodes.push(object)
    if (object.name.startsWith('light-reverse-')) reverseNodes.push(object)
    if (object.name.startsWith('light-head-')) headNodes.push(object)
  })

  const wheelDefs: { id: WheelId; x: number; z: number; steer: boolean }[] = [
    { id: 'fl', x: -WHEEL_HALF_TRACK, z: FRONT_AXLE_Z, steer: true },
    { id: 'fr', x: WHEEL_HALF_TRACK, z: FRONT_AXLE_Z, steer: true },
    { id: 'rl', x: -WHEEL_HALF_TRACK, z: REAR_AXLE_Z, steer: false },
    { id: 'rr', x: WHEEL_HALF_TRACK, z: REAR_AXLE_Z, steer: false },
  ]
  const wheels: WheelRig[] = wheelDefs.map((def) => {
    const steerNode = def.steer ? scene.getObjectByName(`steer-${def.id}`) ?? null : null
    const spinNode = scene.getObjectByName(`wheel-${def.id}`) ?? null
    const target = steerNode ?? spinNode
    if (target) target.position.set(def.x, WHEEL_RADIUS, def.z)
    return { id: def.id, steerNode, spinNode, baseY: WHEEL_RADIUS }
  })

  const brakeMats = collectMaterialList(brakeNodes)
  const reverseMats = collectMaterialList(reverseNodes)
  const headMats = collectMaterialList(headNodes)

  const bloom = lampBloom([...brakeNodes, ...reverseNodes, ...headNodes])
  const headBeams: SpotLight[] = []
  for (const side of [-1, 1]) {
    const beam = new SpotLight(0xfff1cf, 0, 75, 0.42, 0.55, 1.35)
    beam.position.set(side * 0.65, 0.98, -1.9)
    beam.target.position.set(side * 0.4, 0.25, -18)
    scene.add(beam, beam.target)
    headBeams.push(beam)
  }
  let headlightsOn = false

  function setHeadlights(on: boolean) {
    headlightsOn = on
    for (const mat of headMats) {
      mat.emissive.setHex(on ? 0xffe8b0 : 0x000000)
      mat.emissiveIntensity = on ? 2.4 : 0
    }
    for (const beam of headBeams) beam.intensity = on ? 16 : 0
  }

  function update(telemetry: VehicleTelemetry) {
    for (const rig of wheels) {
      const state = telemetry.wheels.find((w) => w.id === rig.id)
      if (!state) continue
      const travel = state.suspension.grounded
        ? state.suspension.compression - STATIC_COMPRESSION
        : -(SUSPENSION_REST_LENGTH - STATIC_COMPRESSION)
      const clampedTravel = Math.max(-0.18, Math.min(0.14, travel))
      const liftNode = rig.steerNode ?? rig.spinNode
      if (liftNode) liftNode.position.y = rig.baseY + clampedTravel
      if (rig.steerNode) rig.steerNode.rotation.y = -state.steerAngle
      if (rig.spinNode) rig.spinNode.rotation.x = -state.spinAngle
    }
    const braking = telemetry.brake > 0.08 || telemetry.handbrake
    for (const mat of brakeMats) {
      mat.emissive.setHex(braking ? 0xff2b14 : headlightsOn ? 0x621108 : 0x000000)
      mat.emissiveIntensity = braking ? 2.5 : headlightsOn ? 0.55 : 0
    }
    const reversing = telemetry.gear === 'R'
    for (const mat of reverseMats) {
      mat.emissive.setHex(reversing ? 0xfff8e2 : 0x000000)
      mat.emissiveIntensity = reversing ? 1.8 : 0
    }
    bloom.update()
  }

  function dispose() {
    bloom.dispose()
    for (const beam of headBeams) beam.dispose()
  }

  return { root: scene, wheels, setHeadlights, update, dispose }
}

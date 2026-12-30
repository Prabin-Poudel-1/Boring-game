import {
  Color, DataTexture, DynamicDrawUsage, Frustum, InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry, Sphere, type PerspectiveCamera, type Scene, type Vector3,
} from 'three'
import { touchDevice } from '../../config/device'
import { type Driver, type VehicleKind } from '../../gameplay/traffic/Traffic'
import { trafficModel } from '../../gameplay/traffic/models'

const kinds: VehicleKind[] = ['bus','truck','car','bike']
const colors = [0xa52b26,0xefbe67,0x4d88aa,0xf5eee2,0x558872,0xb4b6c1]
const capacity = touchDevice ? 10 : 18

function contactPatch() {
  const size = 32, pixels = new Uint8Array(size*size*4)
  for (let i=0; i<size*size; i++) {
    const x = ((i%size)+0.5)/size-0.5, z = (Math.floor(i/size)+0.5)/size-0.5
    pixels[i*4+3] = 152*Math.exp(-((x*2.9)**4+(z*2.6)**4))
  }
  const map = new DataTexture(pixels,size,size)
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  const geo = new PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const material = new MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false})
  return new InstancedMesh(geo,material,capacity)
}

export class TrafficView {
  private readonly batches = new Map<VehicleKind,InstancedMesh>()
  private readonly patches = contactPatch()
  private readonly frustum = new Frustum()
  private readonly viewProjection = new Matrix4()
  private readonly bounds = new Sphere()
  private readonly model = new Object3D()
  private readonly color = new Color()
  private readonly visible: Driver[] = []
  private readonly distances: Float32Array
  private readonly nearer = (a:Driver,b:Driver) => this.distances[a.id]-this.distances[b.id]

  constructor(scene: Scene, count: number) {
    this.distances = new Float32Array(count)
    const material = new MeshStandardMaterial({vertexColors:true,roughness:0.64,metalness:0.13})
    for (const kind of kinds) {
      const batch = new InstancedMesh(trafficModel(kind),material,capacity)
      batch.name = 'Traffic · ' + kind
      batch.castShadow = batch.receiveShadow = true
      batch.setColorAt(0,this.color)
      this.batches.set(kind,batch)
      scene.add(batch)
    }
    this.patches.name = 'Traffic contact shadows'
    scene.add(this.patches)
    for (const mesh of [...this.batches.values(),this.patches]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.frustumCulled = false
      mesh.visible = false
      mesh.count = 0
    }
  }

  update(fleet: Driver[], eye: Vector3, alpha: number, camera?: PerspectiveCamera) {
    if (camera) {
      camera.updateMatrixWorld()
      this.viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      this.frustum.setFromProjectionMatrix(this.viewProjection,camera.coordinateSystem)
    }
    const range = touchDevice ? 180 : 260
    const visible = this.visible
    visible.length = 0
    for (const d of fleet) {
      const distance = (d.x-eye.x)**2+(d.z-eye.z)**2+(d.y-eye.y)**2
      if (distance > range*range) continue
      // Keep close off-screen vehicles for shadows and river reflections.
      if (camera && distance > 45**2) {
        this.bounds.center.set(d.x,d.y+1.5,d.z)
        this.bounds.radius = d.size.length/2 + 2
        if (!this.frustum.intersectsSphere(this.bounds)) continue
      }
      this.distances[d.id] = distance
      visible.push(d)
    }
    if (visible.length > capacity) visible.sort(this.nearer)
    const patches = this.patches, model = this.model
    patches.count = 0
    for (const mesh of this.batches.values()) mesh.count = 0
    for (const d of visible) {
      if (patches.count === capacity) break
      const batch = this.batches.get(d.kind)!
      const prev = d.previous
      model.position.set(prev.x+(d.x-prev.x)*alpha,prev.y+(d.y-prev.y)*alpha,prev.z+(d.z-prev.z)*alpha)
      model.rotation.set(-Math.atan(d.grade),Math.atan2(d.dx,d.dz),0,'YXZ')
      model.scale.setScalar(1)
      model.updateMatrix()
      batch.setMatrixAt(batch.count,model.matrix)
      batch.setColorAt(batch.count++,this.color.setHex(d.kind === 'car' ? colors[d.id%colors.length] : 0xffffff))
      model.scale.set(d.size.width*1.55,1,d.size.length*1.28)
      model.position.y += 0.035
      model.updateMatrix()
      patches.setMatrixAt(patches.count++,model.matrix)
    }
    for (const mesh of this.batches.values()) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
    patches.visible = patches.count > 0
    if (patches.visible) patches.instanceMatrix.needsUpdate = true
  }
}

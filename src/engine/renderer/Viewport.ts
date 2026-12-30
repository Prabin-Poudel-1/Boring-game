import { touchDevice } from '../../config/device'
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Line,
  Mesh,
  PCFSoftShadowMap,
  Scene,
  Sprite,
  Texture,
  Vector3,
  type PerspectiveCamera,
} from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { createRanges } from './ranges'
import { valleyMist } from './atmosphere'
import { createSky } from './sky'

export class Viewport {
  readonly scene = new Scene()
  readonly renderer: WebGPURenderer
  readonly light = new DirectionalLight(0xffe6c1, 2.65)
  private readonly ranges = createRanges()
  private readonly sky = createSky()
  private observer?: ResizeObserver
  private ratio = -1
  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGPURenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      forceWebGL: new URLSearchParams(window.location.search).get('backend') === 'webgl',
    })
  }
  async init(camera: PerspectiveCamera) {
    await this.renderer.init()
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.03
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFSoftShadowMap
    this.scene.background = new Color(0xbac8c9)
    this.scene.fogNode = valleyMist()
    this.scene.add(
      this.sky,
      this.ranges,
      new HemisphereLight(0xcde4ff, 0xb19a7c, 1.55),
      this.light,
      this.light.target,
    )
    this.light.castShadow = true
    const radius = touchDevice ? 32 : 55
    this.light.shadow.mapSize.setScalar(touchDevice ? 1024 : 2048)
    Object.assign(this.light.shadow.camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
      near: 1,
      far: 270,
    })
    this.light.shadow.camera.updateProjectionMatrix()
    this.light.shadow.radius = 1.35
    this.light.shadow.normalBias = 0.05
    this.light.shadow.bias = -0.0003
    const resize = () => {
      const w = Math.max(1, this.canvas.clientWidth),
        h = Math.max(1, this.canvas.clientHeight)
      this.renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      this.renderer.render(this.scene, camera)
    }
    this.observer = new ResizeObserver(resize)
    this.observer.observe(this.canvas)
    resize()
    return 'isWebGPUBackend' in this.renderer.backend ? 'WebGPU' : 'WebGL 2'
  }
  // Synchronize only behind the loading screen. In play the CPU and GPU
  // must be free to work ahead of one another.
  async finishLoadingFrame() {
    const backend = this.renderer.backend as { device?: GPUDevice }
    await backend.device?.queue.onSubmittedWorkDone()
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  }

  resolution(ratio: number) {
    if (ratio !== this.ratio) {
      this.ratio = ratio
      this.renderer.setPixelRatio(ratio)
    }
  }
  draw(camera: PerspectiveCamera, target: Vector3) {
    this.sky.position.copy(camera.position)
    this.ranges.position.copy(camera.position)
    this.light.target.position.set(
      Math.round(target.x / 2) * 2,
      target.y,
      Math.round(target.z / 2) * 2,
    )
    this.light.position.copy(this.light.target.position)
    this.light.position.x -= 80
    this.light.position.y += 88
    this.light.position.z += 60
    this.renderer.render(this.scene, camera)
  }
  dispose() {
    this.observer?.disconnect()
    const geometries = new Set<Mesh['geometry']>(),
      materials = new Set<import('three').Material>(),
      textures = new Set<Texture>()
    this.scene.traverse((o) => {
      if (o instanceof Mesh || o instanceof Line) {
        geometries.add(o.geometry)
        if (o instanceof InstancedMesh) o.dispose()
      }
      if ('material' in o && (o instanceof Mesh || o instanceof Line || o instanceof Sprite))
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
    })
    for (const m of materials)
      for (const v of Object.values(m)) if (v instanceof Texture) textures.add(v)
    for (const t of textures) t.dispose()
    for (const m of materials) m.dispose()
    for (const g of geometries) g.dispose()
    this.light.shadow.dispose()
    this.scene.clear()
    this.renderer.dispose()
  }
}

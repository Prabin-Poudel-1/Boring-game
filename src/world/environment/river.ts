import { touchDevice } from '../../config/device'
import {
  DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, RepeatWrapping,
  type BufferGeometry, type Scene, type Vector3,
} from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  cameraPosition, mix, positionWorld, reflector, screenUV, smoothstep,
  texture, uniform, uv, vec2, vec3,
} from 'three/tsl'
import { riverAt } from '../region'
import { hash } from '../tiles/field'

// Bake a seamless cellular light pattern and ripple slopes once. Two drifting
// samples break the repetition without evaluating the cellular field per pixel.
function waterTexture() {
  const size = 192, grid = 7
  const pixels = new Uint8ClampedArray(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const u = (i % size) / size, v = Math.floor(i / size) / size
    const x = u * grid, y = v * grid
    let first = Infinity, second = Infinity
    for (let a = Math.floor(x) - 1; a <= Math.floor(x) + 1; a++) {
      for (let b = Math.floor(y) - 1; b <= Math.floor(y) + 1; b++) {
        const ix = (a + grid) % grid, iy = (b + grid) % grid
        const d = (a + hash(ix, iy, 37) - x) ** 2 + (b + hash(ix, iy, 51) - y) ** 2
        if (d < first) { second = first; first = d }
        else if (d < second) second = d
      }
    }
    const s = u * 2 * Math.PI, t = v * 2 * Math.PI
    pixels[i * 4] = 128 + 64 * Math.sin(s * 3 + t * 5) + 50 * Math.cos(s * 7 - t * 3)
    pixels[i * 4 + 1] = 128 + 77 * Math.cos(t * 9 + Math.sin(s * 4)) + 39 * Math.sin(t * 4 - s)
    pixels[i * 4 + 2] = 255 * Math.exp(-17 * (Math.sqrt(second) - Math.sqrt(first)))
    pixels[i * 4 + 3] = 255
  }
  const data = new DataTexture(new Uint8Array(pixels.buffer), size, size)
  data.wrapS = data.wrapT = RepeatWrapping
  data.minFilter = LinearMipmapLinearFilter
  data.magFilter = LinearFilter
  data.generateMipmaps = true
  data.needsUpdate = true
  return data
}

export function createRiver(scene: Scene, geometry: BufferGeometry) {
  const field = waterTexture()
  const time = uniform(0)
  const flow = positionWorld.xz.mul(0.19)
  const a = texture(field, flow.add(vec2(time.mul(0.018), time.mul(-0.085))))
  const b = texture(field, flow.yx.mul(1.43).add(vec2(time.mul(-0.049), time.mul(0.011))))
  const waves = a.rg.add(b.gr).sub(1)
  const view = cameraPosition.sub(positionWorld)
  const n = vec3(waves.x.mul(0.095), 1, waves.y.mul(0.095).add(0.004)).normalize()
  const fresnel = n.dot(view.normalize()).saturate().oneMinus().pow(5).mul(0.96).add(0.04)
  const bank = uv().x.sub(0.5).abs()
  const shallows = smoothstep(0.12, 0.5, bank)
  const foam = smoothstep(0.462, 0.506, bank.add(waves.x.mul(0.017))).mul(a.b.mul(0.5).add(0.13))
  const caustic = a.b.add(b.b).pow(2).mul(shallows).mul(0.15)
  const bed = mix(vec3(0.031, 0.165, 0.174), vec3(0.14, 0.34, 0.29), shallows).add(caustic)
  const sky = vec3(0.43, 0.60, 0.68)
  const mirror = reflector({ resolutionScale: touchDevice ? 0.18 : 0.25, bounces: false })
  mirror.target.position.y = riverAt(0).y
  mirror.target.rotation.x = -Math.atan2(1, riverAt(0).y - riverAt(1).y)
  mirror.uvNode = screenUV.flipX().add(waves.mul(0.014)).clamp(0.002, 0.998)
  scene.add(mirror.target)
  const weight = uniform(0)
  function surface(near: boolean) {
    const mat = new MeshBasicNodeMaterial({ side: DoubleSide })
    const reflection = near ? mix(sky, mirror.rgb, weight) : sky
    mat.colorNode = mix(mix(bed, reflection, fresnel.mul(0.84)), vec3(0.63, 0.81, 0.77), foam)
    return mat
  }
  const near = surface(true), distant = surface(false)
  const water = new Mesh(geometry, distant)
  water.name = 'Seti River'
  scene.add(water)
  return {
    update(dt: number, eye: Vector3, warmReflection = false) {
      time.value = (time.value + dt) % 1000
      const river = riverAt(eye.z)
      const distance = Math.hypot(eye.x - river.x, eye.y - river.y)
      // Only the near shader requests a mirrored scene pass. Fade to sky at range.
      weight.value = Math.max(0, Math.min(1, touchDevice ? (115 - distance) / 45 : (190 - distance) / 70))
      water.material = (warmReflection || weight.value > 0) && eye.y > river.y ? near : distant
    },
    dispose() {
      scene.remove(water, mirror.target)
      geometry.dispose()
      field.dispose()
      mirror.dispose()
      near.dispose()
      distant.dispose()
    },
  }
}

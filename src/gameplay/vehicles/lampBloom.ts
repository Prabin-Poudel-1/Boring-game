import {
  AdditiveBlending, DataTexture, LinearFilter, Mesh, MeshStandardMaterial,
  Sprite, SpriteMaterial, type Object3D,
} from 'three'

// A two-scale Gaussian bloom kernel for small emissive lenses. The additive
// footprint is depth-tested and follows actual emission, so daylight scenery
// never pays for full-screen HDR extraction and blur passes.
export function lampBloom(lamps: Object3D[]) {
  const size = 64, data = new Uint8ClampedArray(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + 0.5) / size - 0.5
    const y = (Math.floor(i / size) + 0.5) / size - 0.5
    const d = x * x + y * y
    data.set([255, 255, 255, 190 * Math.exp(-68 * d) + 65 * Math.exp(-21 * d)], i * 4)
  }
  const map = new DataTexture(new Uint8Array(data.buffer), size, size)
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  const glows = lamps.flatMap(lens => {
    if (!(lens instanceof Mesh) || !(lens.material instanceof MeshStandardMaterial)) return []
    const light = lens.material
    const front = lens.name.startsWith('light-head')
    const halo = new Sprite(new SpriteMaterial({
      map, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false,
    }))
    halo.position.copy(lens.position)
    halo.position.z += front ? -0.045 : 0.045
    halo.scale.setScalar(front ? 0.84 : 0.54)
    lens.parent!.add(halo)
    return [{ halo, light }]
  })
  return {
    update() {
      for (const { halo, light } of glows) {
        halo.visible = light.emissiveIntensity > 0
        halo.material.color.copy(light.emissive)
        halo.material.opacity = Math.min(0.78, light.emissiveIntensity * 0.3)
      }
    },
    dispose() {
      for (const { halo } of glows) {
        halo.removeFromParent()
        halo.material.dispose()
      }
      map.dispose()
    },
  }
}

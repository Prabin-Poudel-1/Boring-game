import * as THREE from 'three'
import { mountains } from './terrain/mountains'
import { road } from './roads/testRoad'
import { grain, grid } from './mesh'
import { clamp01, heightAt, noise, roadCenter, smooth } from './terrain/elevation'
import { vegetation } from './vegetation/forest'
import { prayerFlags } from './environment/prayerFlags'

export { heightAt, roadCenter, START_Z, WORLD_BOUNDS } from './terrain/elevation'

/** An authored test tile in metres. The engine owns the lifetime of scene resources. */
export function createLandscape(scene: THREE.Scene): void {
  const lichen = new THREE.Color('#9a9b73'),
    moss = new THREE.Color('#6e805c'),
    straw = new THREE.Color('#b5a779')
  const shale = new THREE.Color('#929389'),
    gravel = new THREE.Color('#aea58e')
  const soil = grid(188, 228, -188, 188, -320, 136, heightAt, (x, _y, z, n, c) => {
    const field = noise(x * 0.027, z * 0.032),
      patch = noise(x * 0.095, z * 0.089),
      grain = noise(x * 0.26, z * 0.26)
    c.copy(moss).lerp(lichen, clamp01(0.48 + 0.62 * field + 0.24 * patch))
    c.lerp(straw, 0.46 * smooth(0.1, 0.68, field + 0.33 * patch))
    c.lerp(shale, 0.7 * smooth(0.12, 0.45, 1 - n.y + 0.08 * patch))
    const d = Math.abs(x - roadCenter(z))
    c.lerp(gravel, 1 - smooth(4.15, 5.75 + patch * 1.9, d))
    c.multiplyScalar(0.98 + 0.072 * patch + 0.049 * grain)
  })
  const land = new THREE.Mesh(
    soil,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: grain(877, 54) }),
  )
  land.receiveShadow = true
  scene.add(land)
  mountains(scene)
  road(scene)
  vegetation(scene)
  prayerFlags(scene)
}

import * as THREE from 'three'
import { heightAt, roadCenter, seededRandom } from '../terrain/elevation'

/** A small wind-worn string of prayer flags marks the first bend. */
export function prayerFlags(scene: THREE.Scene) {
  const random = seededRandom(144),
    wood = new THREE.MeshStandardMaterial({ color: '#85725a', roughness: 1 })
  const posts = [
    [roadCenter(-12) - 6.4, -12, 3.25],
    [roadCenter(-27) - 11.9, -27, 4.15],
    [roadCenter(-36) - 6.4, -36, 3.45],
  ]
  const anchors = posts.map(([x, z, h]) => {
    const y = heightAt(x, z),
      trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, h, 7), wood)
    trunk.position.set(x, y + h * 0.5, z)
    trunk.castShadow = true
    scene.add(trunk)
    return new THREE.Vector3(x, y + h - 0.12, z)
  })
  const ropePoints: number[] = [],
    pos: number[] = [],
    col: number[] = [],
    c = new THREE.Color()
  const flags = ['#47799e', '#e8debf', '#bf6558', '#6c9176', '#d5b65f']
  for (let span = 0; span < anchors.length - 1; span++) {
    const p = anchors[span],
      q = anchors[span + 1],
      length = p.distanceTo(q),
      dx = (q.x - p.x) / length,
      dz = (q.z - p.z) / length
    function point(t: number) {
      return new THREE.Vector3()
        .lerpVectors(p, q, t)
        .add(new THREE.Vector3(0, -0.6 * 4 * t * (1 - t), 0))
    }
    const count = Math.floor(length / 0.72)
    for (let i = 0; i < count; i++) {
      const a = point(i / count),
        b = point((i + 0.67) / count),
        next = point((i + 1) / count)
      ropePoints.push(...a.toArray(), ...next.toArray())
      const flutter = 0.05 + random() * 0.25,
        h = 0.45 + random() * 0.18
      const ab = a.clone().add(new THREE.Vector3(-dz * flutter, -h, dx * flutter))
      const bb = b
        .clone()
        .add(new THREE.Vector3(-dz * (flutter + 0.07), -h + 0.03, dx * (flutter + 0.07)))
      pos.push(
        ...a.toArray(),
        ...ab.toArray(),
        ...b.toArray(),
        ...ab.toArray(),
        ...bb.toArray(),
        ...b.toArray(),
      )
      c.set(flags[i % 5])
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b)
    }
  }
  const line = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute(ropePoints, 3),
  )
  scene.add(new THREE.LineSegments(line, new THREE.LineBasicMaterial({ color: '#756d5e' })))
  const cloth = new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.Float32BufferAttribute(pos, 3),
  )
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  cloth.computeVertexNormals()
  scene.add(
    new THREE.Mesh(
      cloth,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
    ),
  )
}

import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  Vector3, DoubleSide, type Texture,
} from 'three'
import { alpineAlbedo, massif } from '../../world/terrain/mountains'
import { grid } from '../../world/mesh'
import { noise, smooth } from '../../world/terrain/elevation'

// A far-field surround. Actual collision terrain and its streamed tiles render
// in front. Summit snow and exposed stone use the same local slope samples.
function summitSector(surface: BufferGeometry, map: Texture, yaw: number, height: number) {
  const positions = surface.getAttribute('position')
  const normals = surface.getAttribute('normal')
  const colors: number[] = []
  const sun = new Vector3(-80, 88, 60).normalize().applyAxisAngle(new Vector3(0, 1, 0), -yaw)
  const normal = new Vector3()
  const shadow = new Color('#c3d9f6'), lit = new Color('#fffaf2')
  const tint = new Color(), white = new Color(1, 1, 1)
  for (let i = 0; i < positions.count; i++) {
    normal.fromBufferAttribute(normals, i)
    const y = positions.getY(i)
    const incidence = Math.max(0, normal.dot(sun))
    const x = positions.getX(i), z = positions.getZ(i)
    // Remap radial distance without changing the projected silhouette.
    // All high peaks sit beyond both foothill rings and the tile stream.
    const r = Math.hypot(x, z)
    const scale = (2450 + (r - 248) * 1.04) / r
    tint.copy(shadow).lerp(lit, incidence).multiplyScalar(1.03 + 0.35 * incidence)
    tint.lerp(white, 1 - smooth(48, 138, y))
    colors.push(tint.r, tint.g, tint.b)
    positions.setXYZ(i, x * scale, y * height * scale, z * scale)
  }
  surface.setAttribute('color', new Float32BufferAttribute(colors, 3))
  const material = new MeshBasicMaterial({ map, vertexColors: true, fog: false, toneMapped: false })
  const mesh = new Mesh(surface, material)
  mesh.rotation.y = yaw
  mesh.renderOrder = -90
  return mesh
}

function foothills(layer: number) {
  const geometry = new BufferGeometry()
  const points: number[] = [], indices: number[] = [], colors: number[] = []
  const steps = 640
  const mist = new Color('#c5d2d5')
  const ridge = new Color(layer ? '#486466' : '#819cae')
  const color = new Color()
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2
    const x = Math.sin(theta), z = -Math.cos(theta)
    const roll = noise(x * 4 + layer * 10, z * 4)
    const spur = noise(x * 16, z * 16 + layer * 7)
    const altitude = (layer ? 0.066 : 0.132) + roll * 0.053 + spur * 0.017 +
      0.007 * noise(x * 86, z * 86)
    for (let row = 0; row < 5; row++) {
      const t = row / 4
      const radius = (layer ? 1740 : 2090) + t * 210 + 35 * spur
      const h = -0.09 + (altitude + 0.09) * t
      points.push(x * radius, h * radius, z * radius)
      const light = 0.96 + 0.18 * noise(x * 18 + t, z * 18 + 4) + 0.09 * roll
      color.copy(ridge).multiplyScalar(light).lerp(mist, 1 - smooth(-0.04, layer ? 0.10 : 0.145, h) * (layer ? 0.82 : 0.91))
      colors.push(color.r, color.g, color.b)
      if (i < steps && row < 4) {
        const a = i * 5 + row
        indices.push(a, a + 1, a + 5, a + 1, a + 6, a + 5)
      }
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new Mesh(geometry, new MeshBasicMaterial({
    vertexColors: true, fog: false, toneMapped: false, side: DoubleSide,
  }))
  mesh.renderOrder = -80 + layer
  return mesh
}

export function createRanges() {
  const root = new Group()
  root.name = 'Distant alpine relief'
  const columns = 220, rows = 88
  const surface = grid(columns, rows, -720, 720, -840, -248, massif)
  const map = alpineAlbedo(surface, columns, rows, true)
  for (const [index, height] of [0.78, 0.69, 0.53, 0.62].entries()) {
    const yaw = 1.06 + index * Math.PI * 0.5
    root.add(summitSector(index === 3 ? surface : surface.clone(), map, yaw, height))
  }
  root.add(foothills(0), foothills(1))
  return root
}

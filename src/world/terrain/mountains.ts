import * as THREE from 'three'
import { grid } from '../mesh'
import { clamp01, noise, smooth } from './elevation'

/** Each summit has its own aspect, ridge orientation and talus angle. */
const peaks = [
  [-575, -562, 244, 1.04, 1.02, 1.7],
  [-397, -504, 196, 1.0, 1.15, 2.1],
  [-336, -593, 242, 1.1, 1.15, 0.3],
  [-226, -491, 170, 1.12, 1.3, 2.6],
  [-164, -556, 188, 1.02, 1.31, 4.1],
  [-72, -516, 213, 1.43, 1.22, 0.35],
  [-13, -550, 169, 1.2, 1.25, 0.9],
  [67, -575, 187, 1.12, 1.13, 2.8],
  [161, -492, 165, 1.09, 1.24, 0.5],
  [238, -569, 209, 1.34, 1.18, 1.9],
  [338, -524, 200, 1.21, 1.15, 2.9],
  [492, -535, 244, 1.18, 1.08, 3.7],
  [645, -515, 193, 1.1, 1.21, 0.2],
]

export function massif(x: number, z: number) {
  const warpX = 9 * noise(x * 0.019, z * 0.017),
    warpZ = 9 * noise(x * 0.021 + 17, z * 0.015)
  let sum = 0
  for (const [px, pz, altitude, slopeX, slopeZ, aspect] of peaks) {
    const dx = (x - px + warpX) * slopeX,
      dz = (z - pz + warpZ) * slopeZ
    const r = Math.hypot(dx, dz),
      angle = Math.atan2(dz, dx) + aspect
    // Intersecting arêtes descend from the summit into concave glacial bowls.
    const spine =
      0.67 + 0.34 * Math.abs(Math.sin(angle * 3)) + 0.14 * Math.abs(Math.sin(angle * 5 + 0.7))
    sum = Math.max(sum, altitude - r * spine)
  }
  const relief =
    10 * noise(x * 0.029, z * 0.028) +
    5 * noise(x * 0.067 + 42, z * 0.061) +
    2.8 * noise(x * 0.138, z * 0.144) -
    6.8 * Math.abs(noise(x * 0.087 + z * 0.026, z * 0.031))
  return -15 + sum + smooth(0, 58, sum) * relief + 16 * noise(x * 0.008, z * 0.009)
}

export function foothillHeight(x: number, z: number) {
  const radius = Math.hypot(x, z + 52)
  if (radius < 155 || radius > 445) return -25
  const dx = x / radius,
    dz = (z + 52) / radius
  const crest = 41 + 58 * Math.abs(dx) + 38 * (1 + dz) + 26 * noise(dx * 5.1, -dz * 5.1)
  const u = (radius - 155) / 290
  const ridgeHeight =
    Math.pow(Math.sin(u * Math.PI), 1.26) *
    (crest + 16 * noise(x * 0.026, z * 0.024) + 4 * noise(x * 0.07, z * 0.07))
  // Keep the traversable tile clear all the way to its northern limit.
  const valleyCut =
    36 * (1 - smooth(12, 100, Math.abs(x))) * smooth(-335, -280, z) * (1 - smooth(-215, -155, z))
  return -24 + ridgeHeight - valleyCut
}

/** Bake small rock outcrops and avalanche gullies once at higher resolution than the mesh. */
export function alpineAlbedo(surface: THREE.BufferGeometry, columns: number, rows: number, distant = false) {
  const width = 1024,
    height = 512
  const texels = new Uint8Array(width * height * 4)
  const normals = surface.getAttribute('normal'),
    positions = surface.getAttribute('position')
  const uv = surface.getAttribute('uv')
  for (let i = 0; i < positions.count; i++) {
    uv.setXY(i, (positions.getX(i) + 720) / 1440, (positions.getZ(i) + 840) / 592)
  }
  for (let j = 0; j < height; j++) {
    const v = j / (height - 1),
      row = Math.min(rows - 1, Math.floor(v * rows))
    const z = -840 + 592 * v,
      tz = v * rows - row
    for (let i = 0; i < width; i++) {
      const u = i / (width - 1),
        column = Math.min(columns - 1, Math.floor(u * columns))
      const x = -720 + 1440 * u,
        tx = u * columns - column,
        a = row * (columns + 1) + column
      const b = a + columns + 1
      const w0 = (1 - tx) * (1 - tz),
        w1 = tx * (1 - tz),
        w2 = (1 - tx) * tz,
        w3 = tx * tz
      const y =
        w0 * positions.getY(a) +
        w1 * positions.getY(a + 1) +
        w2 * positions.getY(b) +
        w3 * positions.getY(b + 1)
      const ny =
        w0 * normals.getY(a) +
        w1 * normals.getY(a + 1) +
        w2 * normals.getY(b) +
        w3 * normals.getY(b + 1)
      const nx =
        w0 * normals.getX(a) +
        w1 * normals.getX(a + 1) +
        w2 * normals.getX(b) +
        w3 * normals.getX(b + 1)
      // Downslope gullies alternate with exposed bedrock bands. Stable world coordinates
      // keep the snow edge continuous across triangles and under camera movement.
      const seam = noise(x * 0.07 + z * 0.035, z * 0.026 - y * 0.012)
      const ledge = noise(x * 0.025 + y * 0.067, z * 0.031 + y * 0.153)
      const fluting = noise(x * 0.195 + z * 0.066, z * 0.059 - y * 0.034)
      const gravel = noise(x * 0.49, z * 0.39)
      const deposition = ny - 0.3 * nx + 0.27 * seam + 0.155 * ledge + 0.09 * fluting
      const snowLine = smooth(22, 104, y + 18 * seam)
      const snow = snowLine * smooth(0.63, 0.76, deposition + 0.1 * smooth(100, 195, y))
      const rock = 53 + 22 * seam + 16 * ledge + 12 * fluting + 5 * gravel
      const ice = 230 + 8 * ledge + 6 * fluting
      const k = 4 * (j * width + i)
      texels[k] = rock + (ice - rock) * snow
      texels[k + 1] = rock + 13 + (ice - rock - 10) * snow
      texels[k + 2] = rock + 24 + (ice - rock - 18) * snow
      if (distant) {
        // Aerial perspective rises out of the valley. Exposed ridges retain
        // cool reflected skylight while ice catches the directional sunlight.
        const height = smooth(45, 182, y + 10 * seam)
        const haze = 0.84 - 0.54 * height
        const tint = (1 - snow) * (1 - haze)
        texels[k] = texels[k] * (1 - haze) + 189 * haze + 13 * tint
        texels[k + 1] = texels[k + 1] * (1 - haze) + 210 * haze + 21 * tint
        texels[k + 2] = texels[k + 2] * (1 - haze) + 229 * haze + 27 * tint
      }
      texels[k + 3] = 255
    }
  }
  const map = new THREE.DataTexture(texels, width, height)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function mountains(scene: THREE.Scene) {
  const columns = 320,
    rows = 130
  const distant = grid(columns, rows, -720, 720, -840, -248, massif)
  const cliffs = new THREE.MeshStandardMaterial({
    map: alpineAlbedo(distant, columns, rows),
    roughness: 1,
  })
  scene.add(new THREE.Mesh(distant, cliffs))

  // Surround the finite traversable patch with rolling, forested ridges.
  const nTheta = 256,
    nRad = 32,
    pos = [],
    col = [],
    ix = []
  const c = new THREE.Color(),
    blue = new THREE.Color('#334e54'),
    green = new THREE.Color('#809077')
  for (let j = 0; j <= nRad; j++) {
    const u = j / nRad
    for (let i = 0; i <= nTheta; i++) {
      const a = (i / nTheta) * 2 * Math.PI,
        dx = Math.sin(a),
        dz = -Math.cos(a)
      const radius = 155 + 290 * u
      const x = dx * radius,
        z = dz * radius - 52
      const h = foothillHeight(x, z)
      pos.push(x, h, z)
      c.copy(blue).lerp(
        green,
        clamp01(
          0.52 + 0.94 * noise(x * 0.044, z * 0.04) + 0.27 * noise(x * 0.12, z * 0.12) - 0.14 * dz,
        ),
      )
      c.multiplyScalar(0.91 + 0.24 * noise(x * 0.14, z * 0.11))
      col.push(c.r, c.g, c.b)
      if (i < nTheta && j < nRad) {
        const k = j * (nTheta + 1) + i,
          l = k + nTheta + 1
        ix.push(k, k + 1, l, k + 1, l + 1, l)
      }
    }
  }
  const rim = new THREE.BufferGeometry()
  rim.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  rim.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  rim.setIndex(ix)
  rim.computeVertexNormals()
  scene.add(
    new THREE.Mesh(
      rim,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
    ),
  )
}

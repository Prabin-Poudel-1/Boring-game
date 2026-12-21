// Regenerate the checked-in binary from the project root with node tools/build-trail-scout.mjs.
import { writeFile } from 'node:fs/promises'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
/** Original metre-scale utility body. The local origin is on the ground and the nose points down -Z. */
export function createTestRover() {
  const rover = new THREE.Group()
  rover.name = 'Trail test rover'
  const batches = new Map()
  const surface = (color, roughness, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const paint = surface(0xc19a56, 0.52, 0.24)
  const ivory = surface(0xe2dabf, 0.55, 0.18)
  const dark = surface(0x262d2b, 0.68, 0.17)
  const rubber = surface(0x222422, 0.96)
  const tread = surface(0x30322e, 0.94)
  const steel = surface(0x737c77, 0.52, 0.48)
  const windows = surface(0x40575b, 0.27, 0.19)
  const lamp = surface(0xc73928, 0.27)
  const amber = surface(0xe89e43, 0.29)
  const canvas = surface(0x777449, 0.99)
  const canvasSeam = surface(0x55553e, 0.99)
  const caseShell = surface(0x505c52, 0.88)
  const white = surface(0xe4debd, 0.35, 0.08)
  function part(geo, mat, at, rot = [0, 0, 0]) {
    const flat = geo.index ? geo.toNonIndexed() : geo
    if (flat !== geo) geo.dispose()
    flat.deleteAttribute('uv')
    flat.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
        new THREE.Vector3(1, 1, 1),
      ),
    )
    const list = batches.get(mat)
    if (list) list.push(flat)
    else batches.set(mat, [flat])
  }
  function box(mat, at, size, radius = 0, rot = [0, 0, 0]) {
    const geo =
      radius > 0 ? new RoundedBoxGeometry(...size, 1, radius) : new THREE.BoxGeometry(...size)
    part(geo, mat, at, rot)
  }
  function bar(mat, start, end, radius) {
    const a = new THREE.Vector3(...start)
    const b = new THREE.Vector3(...end)
    const delta = b.clone().sub(a)
    const tube = new THREE.CylinderGeometry(radius, radius, delta.length(), 8)
    tube.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()),
    )
    part(tube, mat, a.lerp(b, 0.5).toArray())
  }
  // A single extrusion describes each sill and both wheel cutouts. The axles
  // stay visible through the arches even when orbiting close to the ground.
  const flank = new THREE.Shape()
  flank.moveTo(-1.81, 0.55)
  for (const center of [-1.08, 1.09]) {
    for (let i = 0; i <= 16; i++) {
      const angle = Math.PI - (i * Math.PI) / 16
      flank.lineTo(center + Math.cos(angle) * 0.445, 0.53 + Math.sin(angle) * 0.4)
    }
  }
  flank.lineTo(1.72, 0.55)
  flank.lineTo(1.72, 1.17)
  flank.lineTo(-1.81, 1.17)
  flank.closePath()
  for (const side of [-1, 1]) {
    const thick = new THREE.ExtrudeGeometry(flank, { depth: 0.12, bevelEnabled: false })
    part(thick, paint, [side < 0 ? -0.72 : 0.84, 0, 0], [0, -Math.PI / 2, 0])
    box(dark, [side * 0.8, 0.51, 0.0], [0.22, 0.085, 1.08], 0.025)
    box(ivory, [side * 0.849, 1.148, -0.04], [0.018, 0.018, 3.49])
  }
  box(dark, [0, 0.53, -0.03], [1.22, 0.27, 3.38], 0.07)
  box(paint, [0, 0.98, -0.05], [1.53, 0.36, 3.52], 0.05)
  box(paint, [0, 1.18, -1.26], [1.65, 0.095, 1.13], 0.055)
  box(paint, [0, 0.91, -1.78], [1.66, 0.49, 0.1], 0.05)
  box(paint, [0, 0.87, 1.68], [1.66, 0.64, 0.1], 0.035)
  // Cab profile in the longitudinal plane, including the raked front glass.
  const cab = new THREE.Shape()
  cab.moveTo(-0.76, 1.16)
  cab.lineTo(-0.45, 1.91)
  cab.lineTo(1.58, 1.91)
  cab.lineTo(1.69, 1.16)
  cab.closePath()
  part(
    new THREE.ExtrudeGeometry(cab, { depth: 1.61, bevelEnabled: false }),
    ivory,
    [0.805, 0, 0],
    [0, -Math.PI / 2, 0],
  )
  box(ivory, [0, 1.938, 0.556], [1.71, 0.113, 2.18], 0.052)
  box(dark, [0, 1.891, 0.57], [1.7, 0.023, 2.16], 0.009)
  function sidePane(side, outline) {
    const path = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)))
    const frame = new THREE.ShapeGeometry(path)
    const center = outline.reduce(
      ([z, y], p) => [z + p[0] / outline.length, y + p[1] / outline.length],
      [0, 0],
    )
    const inset = outline.map(
      ([z, y]) =>
        new THREE.Vector2(center[0] + (z - center[0]) * 0.94, center[1] + (y - center[1]) * 0.91),
    )
    const glass = new THREE.ShapeGeometry(new THREE.Shape(inset))
    // A shape faces +Z. Mirroring its local horizontal coordinate keeps both
    // windings outward after the opposite rotations on the two sides.
    if (side === 1) {
      frame.scale(-1, 1, 1)
      glass.scale(-1, 1, 1)
      frame.setIndex(Array.from(frame.index.array).reverse())
      glass.setIndex(Array.from(glass.index.array).reverse())
      frame.computeVertexNormals()
      glass.computeVertexNormals()
    }
    part(frame, rubber, [side * 0.81, 0, 0], [0, (side * Math.PI) / 2, 0])
    part(glass, windows, [side * 0.813, 0, 0], [0, (side * Math.PI) / 2, 0])
  }
  for (const side of [-1, 1]) {
    sidePane(side, [
      [-0.665, 1.26],
      [-0.435, 1.835],
      [0.26, 1.835],
      [0.26, 1.26],
    ])
    sidePane(side, [
      [0.36, 1.26],
      [0.36, 1.835],
      [1.53, 1.835],
      [1.59, 1.26],
    ])
    box(dark, [side * 0.816, 1.55, 0.93], [0.014, 0.56, 0.023])
    box(dark, [side * 0.848, 1.03, 0.18], [0.035, 0.04, 0.14], 0.012)
    box(dark, [side * 0.842, 0.88, 0.31], [0.008, 0.54, 0.011])
    for (const y of [0.78, 1.045]) {
      box(steel, [side * 0.846, y, -0.58], [0.026, 0.044, 0.106], 0.008)
    }
    bar(dark, [side * 0.81, 1.32, -0.57], [side * 0.97, 1.43, -0.6], 0.019)
    box(dark, [side * 0.98, 1.45, -0.62], [0.14, 0.17, 0.071], 0.025)
    box(steel, [side * 0.98, 1.45, -0.578], [0.116, 0.14, 0.01], 0.016)
  }
  const rake = Math.atan2(0.31, 0.75)
  box(rubber, [0, 1.532, -0.61], [1.48, 0.69, 0.024], 0.034, [rake, 0, 0])
  box(windows, [0, 1.535, -0.627], [1.425, 0.642, 0.019], 0.023, [rake, 0, 0])
  const tailRake = -Math.atan2(0.11, 0.75)
  box(rubber, [0, 1.538, 1.64], [1.425, 0.6, 0.038], 0.037, [tailRake, 0, 0])
  box(windows, [0, 1.54, 1.663], [1.362, 0.545, 0.025], 0.029, [tailRake, 0, 0])
  box(ivory, [0.4, 1.536, 1.675], [0.032, 0.55, 0.027], 0.006, [tailRake, 0, 0])
  box(dark, [0.53, 1.057, 1.744], [0.137, 0.042, 0.035], 0.01)
  for (const side of [-1, 1]) {
    box(dark, [side * 0.72, 0.87, 1.746], [0.16, 0.25, 0.059], 0.025)
    box(lamp, [side * 0.72, 0.82, 1.782], [0.124, 0.12, 0.027], 0.018)
    box(amber, [side * 0.72, 0.936, 1.782], [0.124, 0.074, 0.027], 0.011)
  }
  box(dark, [0, 0.56, 1.77], [1.73, 0.147, 0.155], 0.04)
  box(dark, [0, 0.58, -1.83], [1.74, 0.14, 0.16], 0.035)
  box(dark, [0, 0.93, -1.84], [0.91, 0.31, 0.036], 0.017)
  for (let i = -3; i <= 3; i++) box(steel, [i * 0.115, 0.93, -1.862], [0.019, 0.27, 0.018])
  for (const side of [-1, 1]) {
    part(
      new THREE.CylinderGeometry(0.124, 0.124, 0.04, 24),
      steel,
      [side * 0.653, 0.984, -1.841],
      [Math.PI / 2, 0, 0],
    )
    part(
      new THREE.CylinderGeometry(0.102, 0.102, 0.02, 24),
      white,
      [side * 0.653, 0.984, -1.867],
      [Math.PI / 2, 0, 0],
    )
  }
  // Make each wheel in axle-local space so that the spare uses the same mesh
  // profile and the same tread pattern as the four road wheels.
  function wheel(center, rotation, targetBatches = batches) {
    const base = targetBatches === batches ? new THREE.Vector3(...center) : new THREE.Vector3(0, 0, 0)
    function wheelPart(geom, mat, xyz, localRotation = new THREE.Quaternion()) {
      geom.applyQuaternion(localRotation)
      geom.translate(...xyz)
      geom.applyQuaternion(rotation)
      const flat = geom.index ? geom.toNonIndexed() : geom
      if (flat !== geom) geom.dispose()
      flat.deleteAttribute("uv")
      flat.applyMatrix4(new THREE.Matrix4().makeTranslation(base.x, base.y, base.z))
      const list = targetBatches.get(mat)
      if (list) list.push(flat)
      else targetBatches.set(mat, [flat])
    }
    const profile = [
      [0.195, -0.115],
      [0.315, -0.127],
      [0.368, -0.103],
      [0.39, -0.068],
      [0.39, 0.068],
      [0.368, 0.103],
      [0.315, 0.127],
      [0.195, 0.115],
    ]
    wheelPart(
      new THREE.LatheGeometry(
        profile.map(([r, y]) => new THREE.Vector2(r, y)),
        28,
      ),
      rubber,
      [0, 0, 0],
    )
    wheelPart(new THREE.CylinderGeometry(0.206, 0.206, 0.222, 24), steel, [0, 0, 0])
    wheelPart(new THREE.CylinderGeometry(0.137, 0.137, 0.232, 16), dark, [0, 0, 0])
    wheelPart(new THREE.CylinderGeometry(0.076, 0.081, 0.259, 10), steel, [0, 0, 0])
    for (let i = 0; i < 26; i++) {
      const theta = (i * 2 * Math.PI) / 26
      wheelPart(
        new THREE.BoxGeometry(0.074, 0.185, 0.032),
        tread,
        [0.386 * Math.sin(theta), 0, 0.386 * Math.cos(theta)],
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, theta, i % 2 ? 0.19 : -0.19, 'YXZ')),
      )
    }
  }
  const axle = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)
  function buildWheelGroup(name, center, rotation) {
    const group = new THREE.Group()
    group.name = name
    group.position.set(...center)
    const wheelBatches = new Map()
    wheel([0, 0, 0], rotation, wheelBatches)
    for (const [mat, parts] of wheelBatches) {
      const joined = mergeGeometries(parts)
      for (const geometry of parts) geometry.dispose()
      if (!joined) throw new Error("Incompatible wheel geometry")
      const indexed = mergeVertices(joined)
      joined.dispose()
      const mesh = new THREE.Mesh(indexed, mat)
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
    }
    return group
  }
  const articulatedWheels = []
  for (const [axleName, z] of [["f", -1.08], ["r", 1.09]]) {
    bar(dark, [-0.78, 0.4, z], [0.78, 0.4, z], 0.075)
    for (const [sideName, side] of [["l", -1], ["r", 1]]) {
      const id = axleName + sideName
      const spinGroup = buildWheelGroup("wheel-" + id, axleName === "f" ? [0, 0, 0] : [side * 0.8, 0.402, z], axle)
      if (axleName === "f") {
        const steerPivot = new THREE.Group()
        steerPivot.name = "steer-" + id
        steerPivot.position.set(side * 0.8, 0.402, z)
        steerPivot.add(spinGroup)
        articulatedWheels.push(steerPivot)
      } else {
        articulatedWheels.push(spinGroup)
      }
      box(rubber, [side * 0.79, 0.47, z + 0.42], [0.22, 0.25, 0.028], 0.012)
    }
  }
  wheel(
    [-0.13, 1.05, 1.888],
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2),
  )
  // A low-profile tubular roof basket carries a strapped canvas bag and a case.
  for (const side of [-1, 1]) {
    for (const z of [-0.16, 1.21]) box(dark, [side * 0.646, 2.023, z], [0.105, 0.09, 0.12], 0.015)
    for (const y of [2.065, 2.19]) bar(dark, [side * 0.7, y, -0.32], [side * 0.7, y, 1.39], 0.018)
    for (const z of [-0.32, 0.55, 1.39])
      bar(dark, [side * 0.7, 2.065, z], [side * 0.7, 2.19, z], 0.014)
  }
  for (const z of [-0.32, 0.12, 0.55, 0.97, 1.39])
    bar(dark, [-0.7, 2.066, z], [0.7, 2.066, z], 0.019)
  for (const z of [-0.32, 1.39]) bar(dark, [-0.7, 2.19, z], [0.7, 2.19, z], 0.018)
  box(canvas, [-0.265, 2.22, 0.56], [0.63, 0.29, 1.31], 0.105)
  for (const z of [0.17, 0.92]) box(canvasSeam, [-0.265, 2.22, z], [0.642, 0.299, 0.053], 0.022)
  box(caseShell, [0.348, 2.21, 0.75], [0.47, 0.25, 0.8], 0.045)
  box(dark, [0.348, 2.276, 0.75], [0.48, 0.021, 0.807], 0.01)
  for (const x of [0.23, 0.46]) box(steel, [x, 2.253, 1.161], [0.04, 0.07, 0.016], 0.005)
  box(dark, [0.44, 0.71, 1.753], [0.39, 0.122, 0.014], 0.008)
  // Stencilled registration HML 01, built from flat quads on the plate.
  const stencil = [
    ['10001', '10001', '11111', '10001', '10001'],
    ['10001', '11011', '10101', '10001', '10001'],
    ['10000', '10000', '10000', '10000', '11111'],
    ['01110', '10001', '10001', '10001', '01110'],
    ['00100', '01100', '00100', '00100', '01110'],
  ]
  stencil.forEach((glyph, letter) => {
    glyph.forEach((row, line) => {
      for (const run of row.matchAll(/1+/g)) {
        const x =
          0.29 +
          letter * 0.06 +
          (letter > 2 ? 0.014 : 0) +
          (run.index + run[0].length * 0.5) * 0.009
        part(new THREE.PlaneGeometry(run[0].length * 0.009, 0.013), white, [
          x,
          0.735 - line * 0.012,
          1.761,
        ])
      }
    })
  })
  for (const [mat, parts] of batches) {
    const joined = mergeGeometries(parts)
    for (const geometry of parts) geometry.dispose()
    if (!joined) throw new Error('Incompatible rover geometry')
    const indexed = mergeVertices(joined)
    joined.dispose()
    const mesh = new THREE.Mesh(indexed, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    rover.add(mesh)
  }
  for (const wheelNode of articulatedWheels) rover.add(wheelNode)
  for (const [sideName, side] of [["l", -1], ["r", 1]]) {
    const brakeLens = new THREE.Mesh(
      new THREE.BoxGeometry(0.118, 0.105, 0.016),
      new THREE.MeshStandardMaterial({ color: 0xbf2f20, emissive: 0x000000, roughness: 0.25 }),
    )
    brakeLens.name = "light-brake-" + sideName
    brakeLens.position.set(side * 0.72, 0.82, 1.792)
    rover.add(brakeLens)
    const revLens = new THREE.Mesh(
      new THREE.BoxGeometry(0.088, 0.048, 0.014),
      new THREE.MeshStandardMaterial({ color: 0xe8e6db, emissive: 0x000000, roughness: 0.25 }),
    )
    revLens.name = "light-reverse-" + sideName
    revLens.position.set(side * 0.72, 0.936, 1.792)
    rover.add(revLens)
    const headLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.018, 20),
      new THREE.MeshStandardMaterial({ color: 0xf4ecd0, emissive: 0x000000, roughness: 0.2 }),
    )
    headLens.name = "light-head-" + sideName
    headLens.rotation.x = Math.PI / 2
    headLens.position.set(side * 0.653, 0.984, -1.874)
    rover.add(headLens)
  }
  return rover
}
// The Three exporter uses FileReader only to assemble binary blobs here.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const data = await new GLTFExporter().parseAsync(createTestRover(), { binary: true })
await writeFile(new URL('../public/assets/trail-scout.glb', import.meta.url), new Uint8Array(data))

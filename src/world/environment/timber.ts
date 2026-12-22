import * as THREE from 'three'

// House-local units, with the ground at y=0 and eaves at y=1.
// Combine the small joinery into one reusable mesh per architectural style.
export function timberDetails(trim: string, glazing: string) {
  const cube = new THREE.BoxGeometry()
  const points = cube.getAttribute('position')
  const indices: number[] = [], vertices: number[] = [], colors: number[] = []
  const color = new THREE.Color()
  function box(x: number, y: number, z: number, w: number, h: number, d: number, tint: string) {
    const offset = vertices.length / 3
    color.set(tint)
    for (let i = 0; i < points.count; i++) {
      vertices.push(x + points.getX(i) * w, y + points.getY(i) * h, z + points.getZ(i) * d)
      colors.push(color.r, color.g, color.b)
    }
    for (const index of cube.index!.array) indices.push(index + offset)
  }
  const cedar = '#88553b'
  // Continuous floor stringer, eave and corner timbers.
  box(0, 0.97, 0, 1.046, 0.055, 1.048, trim)
  box(0, 0.47, 0, 1.026, 0.032, 1.026, cedar)
  for (const side of [-1, 1]) {
    for (const x of [-0.49, 0.49]) box(x, 0.55, side * 0.49, 0.038, 0.84, 0.038, trim)
    for (const x of [-0.305, 0, 0.305]) {
      for (const y of [0.27, 0.721]) {
        if (x === 0 && y === 0.27) {
          box(x, 0.17, side * 0.51, 0.155, 0.34, 0.025, trim)
          box(x, 0.16, side * 0.525, 0.118, 0.32, 0.012, cedar)
          continue
        }
        box(x, y, side * 0.505, 0.19, 0.221, 0.024, trim)
        box(x, y, side * 0.52, 0.146, 0.173, 0.012, glazing)
        box(x, y, side * 0.53, 0.012, 0.18, 0.012, cedar)
        box(x, y - 0.111, side * 0.519, 0.209, 0.025, 0.053, cedar)
      }
    }
    for (const z of [-0.21, 0.21]) {
      box(0.509 * side, 0.73, z, 0.023, 0.233, 0.22, trim)
      box(0.524 * side, 0.73, z, 0.011, 0.18, 0.17, glazing)
    }
  }
  // Upper gallery and balustrade face the nearest road.
  box(0, 0.49, -0.56, 1.05, 0.038, 0.17, trim)
  box(0, 0.641, -0.631, 1.03, 0.024, 0.026, cedar)
  for (let i = 0; i <= 16; i++) {
    const x = i / 16 - 0.5
    if (i % 4 === 0) box(x, 0.735, -0.625, 0.019, 0.47, 0.021, trim)
    else box(x, 0.56, -0.63, 0.009, 0.14, 0.014, cedar)
  }
  cube.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

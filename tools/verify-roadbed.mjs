import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
try {
  const { generateTile } = await vite.ssrLoadModule('/src/world/tiles/generate.ts')
  const { roads, sampleRoad, TILE_ORIGIN, TILE_SIZE } = await vite.ssrLoadModule('/src/world/region/index.ts')
  await RAPIER.init()
  const road = roads.find(r => r.id === 'baglung-kagbeni')
  const probes = []
  const tiles = new Set()
  const tile = x => Math.floor((x - TILE_ORIGIN) / TILE_SIZE)
  // Probe the actual triangles across both lanes beyond the Seti bridge.
  // A centreline-only drive misses intrusions from the banks.
  for (let s = 1180; s <= 1640; s++) {
    const a = sampleRoad(road, s), b = sampleRoad(road, s + 1)
    const heading = Math.atan2(b.x - a.x, a.z - b.z)
    for (const side of [-4.6, -4.1, -3, -2, -1, 0, 1, 2, 3, 4.1, 4.6]) {
      const x = a.x + Math.cos(heading) * side, z = a.z + Math.sin(heading) * side
      probes.push({ x, z, y: a.y })
      tiles.add(tile(x) + ',' + tile(z))
    }
  }
  let worst = 0
  for (const lod of [0, 1, 2]) {
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
    try {
      for (const key of tiles) {
        const [ix, iz] = key.split(',').map(Number)
        const data = generateTile(ix, iz, lod)
        world.createCollider(RAPIER.ColliderDesc.trimesh(data.positions, data.indices))
      }
      world.step()
      let error = 0
      for (const {x, y, z} of probes) {
        const hit = world.castRay(new RAPIER.Ray({ x, y: y + 80, z }, { x: 0, y: -1, z: 0 }), 160, true)
        assert.ok(hit, 'missing terrain at ' + x + ', ' + z)
        error = Math.max(error, Math.abs(80 - hit.timeOfImpact))
      }
      console.log('Kagbeni LOD', lod, probes.length, 'points, max roadbed error', error.toFixed(3), 'm')
      worst = Math.max(worst, error)
    } finally {
      world.free()
    }
  }
  assert.ok(worst < 0.08, 'terrain must stay below the 9 cm asphalt surface')
} finally {
  await vite.close()
}

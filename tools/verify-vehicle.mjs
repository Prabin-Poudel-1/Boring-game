import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const surface = await server.ssrLoadModule('/src/engine/vehicle/surface.ts')
  const region = await server.ssrLoadModule('/src/world/region/index.ts')

  // Surface grip ordering: dry asphalt > gravel > dirt > mud > snow
  assert.ok(surface.getSurfaceProperties('asphalt').muPeak > surface.getSurfaceProperties('gravel').muPeak)
  assert.ok(surface.getSurfaceProperties('gravel').muPeak > surface.getSurfaceProperties('dirt').muPeak)
  assert.ok(surface.getSurfaceProperties('dirt').muPeak > surface.getSurfaceProperties('mud').muPeak)
  assert.ok(surface.getSurfaceProperties('mud').muPeak > surface.getSurfaceProperties('snow').muPeak)
  assert.ok(surface.getSurfaceProperties('asphalt').rollingResistance < surface.getSurfaceProperties('mud').rollingResistance)

  // Spawn road classifies as asphalt
  assert.equal(surface.classifySurfaceAt(region.START_SPAWN.x, region.START_SPAWN.z), 'asphalt')
  // Bridge midpoint classifies as bridge
  const bridge = region.bridges[0]
  const bridgeRoad = region.roads.find((r) => r.id === bridge.roadId)
  const bridgeMid = region.sampleRoad(bridgeRoad, (bridge.startS + bridge.endS) / 2)
  assert.equal(surface.classifySurfaceAt(bridgeMid.x, bridgeMid.z, bridgeMid.y), 'bridge')
  // Dirt track classifies as dirt
  const dirtRoad = region.roads.find((r) => r.kind === 'dirt')
  const dirtMid = region.sampleRoad(dirtRoad, dirtRoad.length * 0.5)
  assert.equal(surface.classifySurfaceAt(dirtMid.x, dirtMid.z, dirtMid.y), 'dirt')
  // High peak classifies as snow
  assert.equal(surface.classifySurfaceAt(-150, -1770, 420), 'snow')
  // Riverbank classifies as mud
  const river = region.riverAt(200)
  assert.equal(surface.classifySurfaceAt(river.x + river.halfWidth + 2, 200, river.y + 1), 'mud')

  // Micro-bump amplitude is deterministic and bounded
  const b1 = surface.sampleSurfaceMicroBump(12.5, 34.2, 'dirt')
  const b2 = surface.sampleSurfaceMicroBump(12.5, 34.2, 'dirt')
  assert.equal(b1, b2)
  assert.ok(Math.abs(b1) <= surface.getSurfaceProperties('dirt').bumpAmplitude * 1.5)
  assert.ok(surface.getSurfaceProperties('dirt').bumpAmplitude > surface.getSurfaceProperties('asphalt').bumpAmplitude)

  console.log('PASS: Group A surface checks')
} finally {
  await server.close()
}

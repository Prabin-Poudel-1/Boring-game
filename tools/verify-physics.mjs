import { installWorldFixture } from './world-fixture.mjs'
// Runs the browser's Rapier world through Vite SSR with inline tile workers.
import assert from 'node:assert/strict'
import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
let sim
try {
  const [{ TestWorld, BODY_CLEARANCE }, region, { generateTile }] = await Promise.all([
    vite.ssrLoadModule('/src/engine/physics/TestWorld.ts'),
    vite.ssrLoadModule('/src/world/region/index.ts'),
    vite.ssrLoadModule('/src/world/tiles/generate.ts'),
  ])
  installWorldFixture(generateTile)
  sim = await TestWorld.create(new THREE.Scene())
  await sim.waitForSpawnTile()
  const spawn = sim.start
  let maximumActiveTiles = sim.stream.activeCount
  const recordTileCount = () => {
    maximumActiveTiles = Math.max(maximumActiveTiles, sim.stream.activeCount)
    assert.ok(maximumActiveTiles <= 81, 'tile transitions must stay within the 81 tile budget')
  }
  // Cross the region in Free camera. Worker completions must keep loading the
  // camera's neighborhood even when the vehicle is far outside the active grid.
  const eye = new THREE.Vector3(-1450, 245, -1200)
  assert.equal(sim.stream.hasTileAt(eye.x, eye.z), false)
  sim.setFreeCamera(true)
  sim.updateExploration(eye, 1 / 60)
  await sim.waitForTileAt(eye.x, eye.z)
  await new Promise(resolve => setTimeout(resolve, 50))
  assert.ok(sim.stream.hasTileAt(eye.x, eye.z))
  assert.equal(sim.stream.hasTileAt(spawn.x, spawn.z), false)
  sim.setFreeCamera(false)
  await sim.waitForSpawnTile()
  assert.ok(sim.stream.ready)
  for (const [x, z] of [
    [spawn.x, spawn.z],
    [48, -120],
    [-52, 64],
  ]) {
    const floor = region.heightAt(x, z)
    sim.restore({ ...spawn, x, z, y: floor + 6 })
    await sim.waitForTileAt(x, z)
    recordTileCount()
    for (let i = 0; i < 15; i++) sim.step()
    assert.ok(sim.position.y < floor + 5.8, 'gravity must lower the body')
    for (let i = 0; i < 250; i++) sim.step()
    assert.ok(
      Math.abs(sim.position.y - floor - BODY_CLEARANCE) < 0.85,
      'terrain triangles must support the body',
    )
  }

  sim.resetToSpawn()
  await sim.waitForTileAt(sim.start.x, sim.start.z)
  recordTileCount()
  const drive = { forward: 1, steer: 0, brake: false, boost: true }
  for (let i = 0; i < 180; i++) {
    sim.step(drive)
    recordTileCount()
  }
  assert.ok(sim.speed > 12 && sim.position.z < spawn.z - 10, 'forward input must move the body')
  const before = sim.heading
  for (let i = 0; i < 30; i++) sim.step({ ...drive, steer: 1 })
  assert.ok(sim.heading > before + 0.1, 'steering must change heading')
  for (let i = 0; i < 120; i++) sim.step({ ...drive, brake: true })
  assert.ok(Math.abs(sim.speed) < 0.5, 'braking must halt the vehicle')

  const road = region.roads.find((item) => item.id === region.bridges[0].roadId),
    bridge = region.bridges[0],
    start = region.sampleRoad(road, bridge.startS - 18),
    directionA = region.sampleRoad(road, bridge.startS - 20),
    directionB = region.sampleRoad(road, bridge.startS - 16),
    heading = Math.atan2(directionB.x - directionA.x, -(directionB.z - directionA.z))
  const exit = region.sampleRoad(road, bridge.endS + 18)
  sim.restore({ ...exit, y: exit.y + BODY_CLEARANCE + 0.12, heading, distance: 0 })
  await sim.waitForTileAt(exit.x, exit.z)
  recordTileCount()
  sim.restore({ ...start, y: start.y + BODY_CLEARANCE + 0.12, heading, distance: 0 })
  await sim.waitForTileAt(start.x, start.z)
  recordTileCount()
  let minimumBridgeElevation = Infinity
  for (let i = 0; i < 720; i++) {
    const nearest = region.nearestRoad(sim.position.x, sim.position.z, 32),
      target = region.sampleRoad(road, Math.min(road.length, (nearest?.s ?? start.s) + 10)),
      targetHeading = Math.atan2(target.x - sim.position.x, -(target.z - sim.position.z)),
      error = Math.atan2(Math.sin(targetHeading - sim.heading), Math.cos(targetHeading - sim.heading))
    sim.step({ ...drive, steer: Math.max(-1, Math.min(1, error * 2)) })
    recordTileCount()
    if (sim.position.x > -360 && sim.position.x < -210 && sim.position.z > 650 && sim.position.z < 750)
      minimumBridgeElevation = Math.min(minimumBridgeElevation, sim.position.y)
  }
  const passedBridge = Math.hypot(sim.position.x - start.x, sim.position.z - start.z)
  assert.ok(passedBridge > 120, 'vehicle must traverse the bridge and reach the far approach')
  assert.ok(minimumBridgeElevation > 20, 'bridge colliders must support the vehicle above the river')

  assert.equal(sim.colliderStats.filter((collider) => collider.kind === 'building').length, region.buildings.length)
  assert.ok(sim.colliderStats.some((collider) => collider.kind === 'bridge'), 'bridge colliders must be present')
  const house = region.buildings[0],
    buildingRay = sim.world.castRayAndGetNormal(
      new RAPIER.Ray({ x: house.x, y: house.y + house.height / 2 + 1, z: house.z }, { x: 0, y: -1, z: 0 }),
      3,
      true,
    )
  assert.ok(buildingRay && buildingRay.collider.shapeType() === 1, 'building collider must block a ray through its wall volume')

  const turn = region.sampleRoad(road, 1260)
  const ahead = region.sampleRoad(road, 1261)
  const bearing = Math.atan2(ahead.x - turn.x, turn.z - ahead.z)
  const xBank = turn.x + 5 * Math.cos(bearing), zBank = turn.z + 5 * Math.sin(bearing)
  await sim.restoreCheckpoint({ x: xBank, z: zBank, y: turn.y + 1, heading: bearing, distance: 1260 })
  for (const direction of [1, -1]) {
    const course = bearing + (direction === 1 ? 0 : Math.PI)
    sim.vehicle.restore({
      x: xBank, z: zBank, y: turn.y + 1, heading: course, distance: 1260, roll: Math.PI / 2,
    })
    sim.step()
    assert.ok(Math.abs(sim.roll) > 1, 'vehicle starts on its side')
    const trip = sim.distance
    sim.recoverVehicle()
    assert.equal(sim.distance, trip)
    assert.ok(Math.cos(sim.heading - course) > 0.99, 'preserves direction of travel')
    for (let i = 0; i < 120; i++) sim.step({ ...drive, brake: true })
    assert.ok(Math.abs(sim.roll) < 0.08, 'recovered rover remains upright')
    assert.ok(region.nearestRoad(sim.position.x, sim.position.z, 0.5), 'back on the road')
    assert.ok(sim.vehicleTelemetry().wheels.every(w => w.suspension.grounded))
  }

  const z = region.WORLD_BOUNDS.minZ + 4
  sim.restore({ ...spawn, x: 0, y: region.heightAt(0, z) + BODY_CLEARANCE + 0.1, z, heading: 0 })
  await sim.waitForTileAt(0, z)
  recordTileCount()
  for (let i = 0; i < 180; i++) {
    sim.step(drive)
    recordTileCount()
  }
  assert.ok(!sim.stream.tiles.has('10,13'), 'distant tiles must unload when the player relocates')
  assert.ok(
    sim.position.z > region.WORLD_BOUNDS.minZ + 1 && sim.position.z < region.WORLD_BOUNDS.minZ + 3,
    'world boundary must block the vehicle',
  )

  console.log(
    `PASS: terrain contacts, Kagbeni rollover recovery, controls, building and bridge colliders, bridge crossing, tile unload/budget (max ${maximumActiveTiles}), and world boundary.`,
  )
} finally {
  sim?.dispose()
  if (sim) assert.equal(sim.stream.activeCount, 0, 'tile disposal must release every active tile collider')
  await new Promise((resolve) => setTimeout(resolve, 100))
  await vite.close()
}

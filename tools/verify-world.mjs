import assert from 'node:assert/strict'
import { createServer } from 'vite'
import RAPIER from '@dimforge/rapier3d-compat'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const region = await server.ssrLoadModule('/src/world/region/index.ts')
  const terrain = await server.ssrLoadModule('/src/world/tiles/generate.ts')
  const { makeTileVisual, disposeTileAssets } = await server.ssrLoadModule('/src/world/tiles/visual.ts')
  const { normalizeCheckpoint } = await server.ssrLoadModule('/src/systems/persistence/checkpoint.ts')
  assert.equal(region.WORLD_BOUNDS.maxX - region.WORLD_BOUNDS.minX, 4096)
  assert.equal(region.TILE_SIZE, 256)
  assert.equal(region.roads.length, 6)
  assert.equal(region.settlements.length, 3)
  assert.equal(new Set(region.roads.map((road) => road.id)).size, region.roads.length)
  assert.equal(new Set(region.roads.map((road) => road.name)).size, region.roads.length)
  assert.ok(region.roads.every((road) => road.width > 0), 'each road needs a positive width')
  assert.equal(region.START_SPAWN.id, 'baglung-kagbeni-spawn-0')
  for (const road of region.roads)
    for (const point of road.points) {
      assert.ok([point.x, point.y, point.z, point.s].every(Number.isFinite), road.id + ' has finite samples')
      assert.ok(point.x >= region.WORLD_BOUNDS.minX && point.x <= region.WORLD_BOUNDS.maxX)
      assert.ok(point.z >= region.WORLD_BOUNDS.minZ && point.z <= region.WORLD_BOUNDS.maxZ)
    }
  const totalRoad = region.roads.reduce((sum, road) => sum + road.length, 0)
  assert.ok(totalRoad >= 8000 && totalRoad <= 12000, 'road network is 8–12 km')
  for (const road of region.roads) {
    assert.equal(road.points[0].s, 0)
    assert.equal(road.points.at(-1).s, road.length)
    for (let i = 1; i < road.points.length; i++)
      assert.ok(road.points[i].s > road.points[i - 1].s, road.id + ' chainage must increase')
  }
  for (const town of region.settlements) assert.ok(region.nearestRoad(town.x, town.z, 200))
  assert.equal(new Set(region.settlements.map((town) => town.kind)).size, 3)
  assert.equal(new Set(region.settlements.map((town) => town.name)).size, region.settlements.length)
  const settlementIds = new Set(region.settlements.map((town) => town.id))
  assert.equal(new Set(region.buildings.map((building) => building.id)).size, region.buildings.length)
  for (const building of region.buildings) {
    const near = region.nearestRoad(building.x, building.z, 24)
    const radius = Math.hypot(building.width, building.depth) / 2
    assert.ok(!near || near.distance >= near.road.width / 2 + radius + 2, building.id + ' blocks road')
    assert.ok(settlementIds.has(building.settlementId), building.id + ' references a settlement')
    assert.ok([building.x, building.y, building.z, building.yaw].every(Number.isFinite))
    assert.ok(building.width > 0 && building.depth > 0 && building.height > 0)
  }
  assert.equal(new Set(region.landmarks.map((landmark) => landmark.id)).size, region.landmarks.length)
  for (const landmark of region.landmarks) {
    assert.ok([landmark.x, landmark.y, landmark.z].every(Number.isFinite))
    assert.ok(landmark.x >= region.WORLD_BOUNDS.minX && landmark.x <= region.WORLD_BOUNDS.maxX)
    assert.ok(landmark.z >= region.WORLD_BOUNDS.minZ && landmark.z <= region.WORLD_BOUNDS.maxZ)
  }
  assert.equal(region.spawns.length, region.roads.length * 3)
  for (const spawn of region.spawns) {
    assert.ok(Number.isFinite(spawn.heading))
    assert.ok(region.nearestRoad(spawn.x, spawn.z, 2), spawn.id + ' must start on a road')
  }
  assert.equal(region.bridges.length, 1)
  const bridge = region.bridges[0],
    bridgeRoad = region.roads.find((road) => road.id === bridge.roadId)
  assert.ok(bridgeRoad && bridge.startS >= 0 && bridge.endS <= bridgeRoad.length)
  assert.ok(bridge.startS < bridge.endS && bridge.width >= bridgeRoad.width)
  for (const [endpoint, chainage] of [[bridge.a, bridge.startS], [bridge.b, bridge.endS]]) {
    const sample = region.sampleRoad(bridgeRoad, chainage)
    assert.ok(Math.hypot(endpoint.x - sample.x, endpoint.z - sample.z) < 0.001)
    assert.ok(Math.abs(endpoint.y - sample.y) < 0.001)
  }
  for (let i = 0; i < region.roads.length; i++)
    for (let j = i + 1; j < region.roads.length; j++) {
      const a = region.roads[i],
        b = region.roads[j],
        shared = a.nodes.filter((node) => b.nodes.includes(node))
      for (const node of shared) {
        const pa = node === a.nodes[0] ? a.points[0] : a.points.at(-1)
        const pb = node === b.nodes[0] ? b.points[0] : b.points.at(-1)
        assert.ok(Math.hypot(pa.x - pb.x, pa.z - pb.z) < 2, 'roads connect at ' + node)
      }
    }
  const base = region.heightAt(640, 1300)
  assert.equal(base, region.heightAt(640, 1300))
  assert.notEqual(base, region.heightAt(640, 1300, region.DEFAULT_SEED + 1))
  const legacyPose = { ...region.START_SPAWN, y: 32, distance: 840 }
  const migrated = normalizeCheckpoint({ version: 1, pose: legacyPose })
  assert.equal(migrated?.y, region.heightAt(legacyPose.x, legacyPose.z) + 0.58)
  assert.equal(migrated?.distance, legacyPose.distance)
  assert.equal(migrated?.driveMode, '4WD')
  assert.equal(migrated?.presetId, 'utility')
  const v2 = normalizeCheckpoint({ version: 2, pose: { ...legacyPose, y: region.heightAt(legacyPose.x, legacyPose.z) + 0.72 } })
  assert.equal(v2?.driveMode, '4WD')
  assert.equal(v2?.presetId, 'utility')
  const v3 = normalizeCheckpoint({
    version: 3,
    pose: { ...legacyPose, y: region.heightAt(legacyPose.x, legacyPose.z) + 0.72, driveMode: '4L', presetId: 'rally' },
  })
  assert.equal(v3?.driveMode, '4L')
  assert.equal(v3?.presetId, 'rally')
  const v3Fallback = normalizeCheckpoint({
    version: 3,
    pose: { ...legacyPose, y: region.heightAt(legacyPose.x, legacyPose.z) + 0.72, driveMode: 'INVALID', presetId: 'UNKNOWN' },
  })
  assert.equal(v3Fallback?.driveMode, '4WD')
  assert.equal(v3Fallback?.presetId, 'utility')
  assert.throws(
    () => normalizeCheckpoint({ version: 2, pose: { ...legacyPose, y: 9999 } }),
    /height/,
    'invalid checkpoint elevations are rejected',
  )
  for (const z of [-1400, -100, 700, 1420]) {
    const river = region.riverAt(z)
    assert.ok(
      Math.abs(region.heightAt(river.x, z) - (river.y - 33)) < 5,
      'river channel stays below water',
    )
  }
  const [left, right] = await Promise.all([
    terrain.generateTile(8, 8, 1),
    terrain.generateTile(9, 8, 2),
  ])
  function edge(tile, x) {
    const result = new Map()
    for (let i = 0; i < tile.positions.length; i += 3)
      if (Math.abs(tile.positions[i] - x) < 0.001)
        result.set(tile.positions[i + 2], tile.positions[i + 1])
    return result
  }
  const east = edge(left, 256),
    west = edge(right, 256)
  assert.equal(east.size, 65)
  assert.equal(west.size, 65)
  for (const [z, y] of east) assert.equal(y, west.get(z), 'tile seam at z=' + z)
  const deterministic = terrain.generateTile(8, 8, 1)
  const nearLod = terrain.generateTile(8, 8, 0),
    farLod = terrain.generateTile(8, 8, 2)
  assert.ok(
    nearLod.indices.length > left.indices.length && left.indices.length > farLod.indices.length,
    'terrain triangle count must fall with distance LOD',
  )
  for (const tile of [nearLod, left, farLod]) {
    // Inspect the actual renderer attribute, including the byte stride.
    const visual = makeTileVisual(tile)
    const ground = visual.group.getObjectByName('Elevation blended tile')
    const color = ground.geometry.getAttribute('color')
    assert.equal(color.count, ground.geometry.getAttribute('position').count)
    assert.equal(color.itemSize, 4, 'terrain uses RGBA')
    assert.equal(color.array.BYTES_PER_ELEMENT, 1, 'terrain uses one byte per channel')
    assert.equal(color.normalized, true)
    assert.ok(tile.colors.every((value, i) => i % 4 !== 3 || value === 255), 'solid terrain')
    assert.equal(color.getX(0), tile.colors[0] / 255)
    assert.equal(color.getW(0), 1)
    const { normalMap, aoMap, roughnessMap, map } = ground.material
    assert.ok(normalMap && aoMap && aoMap === roughnessMap, 'packed surface data')
    assert.notEqual(map.colorSpace, normalMap.colorSpace)
    assert.equal(aoMap.colorSpace, normalMap.colorSpace)
    const masks = aoMap.image.data
    assert.ok(masks.some((v, i) => i % 4 === 0 && v < 248), 'ambient cavities')
    assert.ok(masks.some((v, i) => i % 4 === 1 && v !== masks[1]), 'varying roughness')
    let drawn = 0
    for (const plant of visual.group.children) {
      if (plant === ground) continue
      const g = plant.geometry
      assert.ok(g.isInstancedBufferGeometry, 'streamed plants use a shared shader layout')
      assert.ok(g.boundingSphere.radius > 0)
      drawn += g.instanceCount
      for (const name of ['plantOrigin', 'plantRotation', 'plantScale', 'plantTint']) {
        const attribute = g.getAttribute(name)
        assert.equal(attribute.count, g.instanceCount)
        assert.ok(attribute.array.every(Number.isFinite))
      }
    }
    assert.equal(drawn, tile.vegetationCount, 'every plant is rendered')
    visual.dispose()
    const instances = Object.values(tile.vegetation)
    assert.ok(instances.every((array) => array.length % 6 === 0), 'instance data uses six values per object')
    assert.equal(tile.vegetationCount, instances.reduce((sum, array) => sum + array.length / 6, 0))
  }
  disposeTileAssets()
  assert.deepEqual(Array.from(left.positions), Array.from(deterministic.positions))
  assert.equal(left.vegetationCount, deterministic.vegetationCount)
  assert.ok(left.generationMs >= 0 && left.byteLength > 0)
  const vertexCount = left.positions.length / 3,
    transferredBytes = [
      left.positions,
      left.normals,
      left.colors,
      left.uvs,
      left.indices,
      ...Object.values(left.vegetation),
    ].reduce((sum, array) => sum + array.byteLength, 0)
  assert.equal(left.normals.length, left.positions.length)
  assert.equal(left.uvs.length, vertexCount * 2)
  assert.ok(left.indices.every((index) => index < vertexCount))
  assert.equal(left.byteLength, transferredBytes)
  for (const tile of [left, right])
    for (let i = 0; i < tile.indices.length; i += 3) {
      const [a, b, c] = [tile.indices[i] * 3, tile.indices[i + 1] * 3, tile.indices[i + 2] * 3]
      const dx1 = tile.positions[b] - tile.positions[a],
        dz1 = tile.positions[b + 2] - tile.positions[a + 2]
      const dx2 = tile.positions[c] - tile.positions[a],
        dz2 = tile.positions[c + 2] - tile.positions[a + 2]
      assert.ok(dz1 * dx2 - dx1 * dz2 > 0, 'terrain faces point upward')
    }
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  for (const data of [left, right])
    world.createCollider(RAPIER.ColliderDesc.trimesh(data.positions, data.indices).setFriction(0.9))
  const spawnY = region.heightAt(250, 144) + 0.6
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(250, spawnY, 144).lockRotations(),
  )
  world.createCollider(RAPIER.ColliderDesc.ball(0.4).setMass(1), body)
  let minimum = Infinity
  for (let i = 0; i < 300; i++) {
    body.setLinvel({ x: 1.8, y: body.linvel().y, z: 0 }, true)
    world.step()
    minimum = Math.min(minimum, body.translation().y)
    assert.ok(
      Number.isFinite(body.translation().y) && body.translation().y > -10,
      'body remains supported across seam',
    )
  }
  assert.ok(body.translation().x > 256, 'body crosses adjacent tile edge')
  assert.ok(
    minimum > region.heightAt(256, 144) - 0.7,
    'collision remains continuous along the seam',
  )
  world.free()
  const road = region.roads.find((r) => r.id === 'baglung-kagbeni'),
    roadSamples = road.points
  let maxGrade = 0,
    maxGap = 0
  for (let i = 1; i < roadSamples.length; i++) {
    const a = roadSamples[i - 1],
      b = roadSamples[i],
      ds = b.s - a.s
    maxGrade = Math.max(maxGrade, Math.abs(b.y - a.y) / (ds || 1))
    maxGap = Math.max(maxGap, Math.hypot(b.x - a.x, b.z - a.z))
  }
  assert.ok(maxGrade <= 0.106 && maxGap < 9)
  console.log(
    JSON.stringify(
      {
        result: 'PASS',
        tileWorld: '4096×4096 m',
        tileSize: 256,
        roads: region.roads.length,
        totalRoadKm: +(totalRoad / 1000).toFixed(2),
        settlements: region.settlements.map((v) => v.name),
        deterministic: true,
        checkpointMigration: 'Phase 1 position preserved and placed on Phase 2 terrain',
        seamVertices: east.size,
        seamCollision: 'crossed and supported',
        maximumGrade: +maxGrade.toFixed(3),
        tileBuildMs: +left.generationMs.toFixed(2),
        tileBytes: left.byteLength,
      },
      null,
      2,
    ),
  )
} finally {
  await new Promise((resolve) => setTimeout(resolve, 500))
  await server.close()
}

import assert from 'node:assert/strict'
import { Scene } from 'three'
import { createServer } from 'vite'
import { installWorldFixture } from './world-fixture.mjs'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
let world
try {
  const load = path => server.ssrLoadModule('/src/' + path + '.ts')
  const { stops, nearbyStop } = await load('gameplay/activities/stops')
  const { channels, sight, solved, rotate, flow, order } = await load('gameplay/activities/challenges')
  const { Career } = await load('gameplay/missions/Career')
  const { decodeSave } = await load('systems/persistence/checkpoint')
  const { heightAt, inBuilding, nearestRoad } = await load('world/region/index')
  const { generateTile } = await load('world/tiles/generate')
  const { TestWorld, BODY_CLEARANCE } = await load('engine/physics/TestWorld')
  installWorldFixture(generateTile)
  world = await TestWorld.create(new Scene())
  await world.waitForSpawnTile()
  assert.equal(nearbyStop(world.position), stops[0])
  assert.equal(world.colliderStats.filter(c => c.kind === 'stall').length, stops.length)
  const pose = world.snapshot()
  const career = new Career()
  const legacy = { ...career.snapshot(), cash: 771, active: { id: 'post', stage: 1 } }
  delete legacy.stamps
  assert.deepEqual(decodeSave({ version: 4, pose, progress: legacy }).progress, { ...legacy, stamps: [] })
  for (const stamps of [undefined, ['kali', 'kali'], ['nowhere'], 22])
    assert.throws(() => decodeSave({ version: 5, pose, progress: { ...legacy, stamps } }))
  assert.equal(new Set(stops.map(s => s.kind + s.level)).size, 9)
  for (const site of stops) {
    const { position, id, heading, level, kind, stall } = site
    assert.ok(!inBuilding(stall.x, stall.z, 3))
    const road = nearestRoad(stall.x, stall.z)
    assert.ok(road.distance - road.road.width / 2 > 2.5)
    assert.ok(Math.abs(position.y - heightAt(position.x, position.z)) < 0.3)
    await world.restoreCheckpoint({ ...pose, ...position, heading, y: position.y + BODY_CLEARANCE + 0.08 })
    for (let i = 0; i < 90; i++)
      world.step({ forward: 0, steer: 0, boost: false, brake: true })
    assert.equal(nearbyStop(world.position), site)
    assert.ok(Math.abs(world.speed) < 0.85, id)
    assert.ok(world.stream.hasTileAt(position.x, position.z))
    let answer
    if (kind === 'water') {
      const board = channels(level, false)
      assert.ok(flow(board).solved)
      assert.ok(!flow(channels(level)).solved)
      assert.ok(!solved(site, { kind, board: board.map(() => 10) }))
      assert.ok(!flow([10, 10, 10, 10]).solved, 'water cannot wrap rows')
      for (const mask of board) assert.equal(rotate(rotate(rotate(rotate(mask)))), mask)
      answer = { kind, board }
    } else if (kind === 'archery') {
      assert.ok(!solved(site, { kind, shots: Array(3).fill(sight(0, level)) }))
      const shots = []
      for (let i = 0; i < 60 * 20 && shots.length < 3; i++) {
        const shot = sight(i / 60, level)
        if (Math.hypot(shot.x, shot.y) < 25) {
          shots.push(shot)
          i += 30
        }
      }
      answer = { kind, shots }
    } else {
      const goal = order(level)
      assert.ok(!solved(site, { kind, items: Array(goal.count).fill(1) }))
      for (let bits = 0; bits < 2 ** goal.stock; bits++) {
        const items = Array.from({ length: goal.stock }, (_, i) => i).filter(i => bits & (1 << i))
        if (solved(site, { kind, items })) { answer = { kind, items }; break }
      }
    }
    assert.ok(answer && solved(site, answer), id + ' must have a playable solution')
    assert.equal(career.finishStop(id, { kind: 'market', items: [] }), undefined)
    const cash = career.snapshot().cash
    assert.equal(career.finishStop(id, answer), site.reward)
    assert.equal(career.finishStop(id, answer), 0)
    assert.equal(career.snapshot().cash, cash + site.reward)
  }
  const save = { version: 5, pose, progress: career.snapshot() }
  const restored = new Career()
  restored.restore(decodeSave(save).progress)
  save.progress.stamps.pop()
  assert.deepEqual(restored.snapshot(), career.snapshot())
  assert.equal(restored.snapshot().stamps.length, 9)
  console.log('9 stops passed · parking, collisions, solutions, first wins, replay, v4 migration and v5 restore')
} finally {
  world?.dispose()
  await server.close()
}

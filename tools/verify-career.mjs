import assert from 'node:assert/strict'
import { Scene } from 'three'
import { createServer } from 'vite'
import { installWorldFixture } from './world-fixture.mjs'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
let sim
try {
  const load = path => server.ssrLoadModule('/src/' + path + '.ts')
  const { Career, initialProgress, capacity, prices } = await load('gameplay/missions/Career')
  const { jobs, directions, rides } = await load('gameplay/missions/routes')
  const { drive } = await load('gameplay/missions/drive')
  const { decodeSave } = await load('systems/persistence/checkpoint')
  const { TestWorld } = await load('engine/physics/TestWorld')
  const { generateTile } = await load('world/tiles/generate')
  const { heightAt, inBuilding, nearestRoad, sampleRoad } = await load('world/region/index')
  for (const job of jobs) for (const stop of job.stops) {
    assert.ok(!inBuilding(stop.x, stop.z, 3))
    assert.ok(Math.abs(stop.y - heightAt(stop.x, stop.z)) < 1)
  }

  installWorldFixture(generateTile)
  sim = await TestWorld.create(new Scene())
  await sim.waitForSpawnTile()
  const career = new Career()
  assert.equal(career.command('shuttle'), false)
  assert.equal(career.command('tank'), false)
  assert.ok(career.command('post'))
  const idle = { forward: 0, steer: 0, brake: true, boost: false }
  for (let i = 0; i < 120; i++) drive(sim, career, idle)
  assert.deepEqual(career.snapshot().active, { id: 'post', stage: 1 })
  assert.equal(prices(career.snapshot()).fuel, 0, 'stationary settling does not incur a fuel bill')
  const save = { version: 4, pose: sim.snapshot(), progress: career.snapshot() }
  for (const version of [1, 2, 3])
    assert.deepEqual(decodeSave({ version, pose: save.pose }).progress, initialProgress())
  for (const bad of [{ fuel: NaN }, { damage: -1 }, { completed: 10 }, { cash: -5 },
    { active: { id: 'post', stage: 7 } }, { active: { id: 'survey', stage: 0 } }])
    assert.throws(() => decodeSave({ ...save, progress: { ...save.progress, ...bad } }))
  assert.throws(() => decodeSave({ ...save, progress: undefined }))
  const { waitingPassengers } = await load('gameplay/characters/residents')
  const waiting = waitingPassengers(100)
  assert.equal(waiting.length, 10)
  for (const ride of rides) {
    const trip = new Career()
    const [pickup, drop] = ride.stops
    const person = waiting.find(r => r.ride === ride).path[0]
    assert.ok(Math.hypot(person.x - pickup.x, person.z - pickup.z) <= 14)
    assert.ok(trip.command(ride.id))
    assert.equal(trip.passenger(pickup, -2), undefined)
    assert.equal(trip.passenger(drop, 0), undefined)
    assert.equal(trip.passenger({ ...pickup, y: pickup.y+10 }, 0), undefined)
    assert.equal(trip.passenger(pickup, 0).boarded, true)
    assert.equal(trip.command('post'), false)
    assert.equal(trip.passenger(pickup, 0), undefined)
    const record = { version: 5, pose: save.pose, progress: trip.snapshot() }
    trip.restore(decodeSave(structuredClone(record)).progress)
    assert.equal(trip.waypoint, drop)
    for (let i = 0; i < 90; i++) trip.tick(drop, 0, 0, 0, 0)
    assert.equal(trip.passenger(drop, 2), undefined)
    assert.equal(trip.snapshot().cash, 300)
    assert.equal(trip.passenger(drop, 0).boarded, false)
    assert.equal(trip.assignment, null)
    trip.passenger(drop, 0)
    assert.equal(trip.snapshot().cash, 300 + ride.reward)
    assert.equal(trip.snapshot().completed, 0)
    trip.restore(record.progress)
    assert.ok(trip.command('cancel'))
    assert.equal(trip.snapshot().cash, 300)
    assert.throws(() => trip.restore({ ...record.progress, active: { id: ride.id, stage: 2 } }))
  }
  const walkUp = new Career()
  assert.equal(walkUp.passenger(sim.position, 0).ride.passenger, 'Asha')
  assert.equal(walkUp.assignment.stage, 1)
  assert.equal(rides[0].reward, 180)
  assert.ok(directions(walkUp.assignment, sim.position, sim.heading).onRoute)
  assert.equal(career.passenger(sim.position, 0), undefined)
  console.log('Passed all passenger routes, walk-up, stop checks, save/load, cancellation and single payout')
  const workshop = new Career()
  assert.equal(workshop.command('repair'), false)
  assert.equal(workshop.command('patch'), false)
  workshop.restore({ ...initialProgress(), cash: 120, damage: 60, active: { id: 'ride-asha', stage: 1 } })
  assert.equal(workshop.command('repair'), false, 'no overspending')
  assert.equal(workshop.power, 0.64)
  assert.ok(workshop.command('patch'))
  assert.equal(workshop.snapshot().damage, 35)
  assert.equal(workshop.snapshot().cash, 20)
  assert.ok(workshop.command('patch'))
  assert.equal(workshop.snapshot().damage, 30)
  assert.equal(workshop.snapshot().cash, 0)
  assert.equal(workshop.command('patch'), false)
  assert.equal(workshop.assignment.id, 'ride-asha')
  assert.ok(workshop.passenger(rides[0].stops[1], 0))
  assert.ok(workshop.command('repair'))
  assert.equal(workshop.power, 1)
  assert.equal(workshop.snapshot().cash, 60)
  assert.equal(workshop.command('repair'), false)
  const fixed = decodeSave({ ...save, version: 5, progress: workshop.snapshot() }).progress
  assert.equal(fixed.damage, 0)
  assert.equal(fixed.cash, 60)
  console.log('Full and field repairs passed with fare, save, power and cash checks')
  const restored = decodeSave(structuredClone(save))
  const resumed = new Career()
  resumed.restore(restored.progress)
  const far = jobs[2].stops.at(-1)
  await sim.restoreCheckpoint({ ...save.pose, x: far.x, z: far.z, y: far.y + 0.8 })
  assert.ok(sim.stream.hasTileAt(far.x, far.z))
  await sim.restoreCheckpoint(restored.pose)
  assert.ok(sim.stream.hasTileAt(save.pose.x, save.pose.z))
  const end = jobs[0].stops[1]
  await sim.waitForTileAt(end.x, end.z)
  for (let i = 0; i < 2400; i++) {
    const active = resumed.snapshot().active
    if (!active) break
    const nav = directions(active, sim.position, sim.heading)
    const angle = Math.atan2(Math.sin(nav.angle), Math.cos(nav.angle))
    const brake = nav.metres < 7 || sim.speed > Math.min(13, Math.sqrt(nav.metres * 5))
    drive(sim, resumed, { ...idle, forward: brake ? 0 : 1, brake, steer: Math.max(-1, Math.min(1, angle * 2)) })
    if (i % 60 === 0) await sim.waitForTileAt(sim.position.x, sim.position.z)
  }
  console.log('Mail run', sim.distance.toFixed(1), 'm', resumed.snapshot())
  assert.equal(resumed.snapshot().completed, 1)
  assert.ok(resumed.snapshot().fuel < 5)
  for (let i = 0; i < 120; i++) drive(sim, resumed, idle)
  assert.equal(resumed.snapshot().cash, 750, 'one payout')
  if (process.argv.includes('--tour')) {
    const tour = new Career()
    tour.restore(resumed.snapshot())
    for (const job of jobs.slice(1)) {
      assert.ok(tour.command(job.id))
      for (let i = 0; tour.waypoint && i < 24000; i++) {
        const target = tour.waypoint
        const remaining = Math.hypot(sim.position.x - target.x, sim.position.z - target.z)
        const near = nearestRoad(sim.position.x, sim.position.z, 30)
        const chainage = near?.road === job.road ? near.s : 0
        const aim = sampleRoad(job.road, Math.min(target.s, chainage + 10))
        const error = Math.atan2(aim.x - sim.position.x, sim.position.z - aim.z) - sim.heading
        const angle = Math.atan2(Math.sin(error), Math.cos(error))
        const goal = Math.min(11, Math.sqrt(5 * remaining))
        const brake = remaining < 8 || sim.speed > goal + 0.5
        drive(sim, tour, {
          ...idle, forward: sim.speed < goal && !brake ? 1 : 0, brake,
          steer: Math.min(1, Math.max(-1, angle * 1.9)),
        })
        if (i % 30 === 0) {
          await new Promise(resolve => setTimeout(resolve, 0))
          await sim.waitForSpawnTile()
        }
      }
      console.log(job.id, sim.distance.toFixed(1), sim.position.toArray(), tour.snapshot())
      assert.equal(tour.waypoint, undefined, job.title)
    }
  }
  assert.ok(resumed.command('tank'))
  assert.equal(resumed.command('tank'), false)
  assert.equal(capacity(resumed.snapshot()), 8)
  function wait(place, speed = 0, ticks = 65) {
    for (let i = 0; i < ticks; i++) resumed.tick(place, speed, 0, 0, 0)
  }
  for (const job of jobs.slice(1)) {
    assert.ok(resumed.command(job.id))
    wait(job.stops.at(-1))
    assert.equal(resumed.snapshot().active.stage, 0, 'no skipped pickup')
    for (const stop of job.stops) {
      wait(stop, 0, 40)
      wait(stop, 5)
      wait(stop, 0, 30)
      assert.equal(resumed.snapshot().active.stage, job.stops.indexOf(stop))
      wait(stop)
    }
    assert.equal(resumed.snapshot().active, null)
  }
  assert.equal(resumed.snapshot().cash, 2950)
  assert.equal(resumed.snapshot().completed, 3)
  assert.ok(resumed.command('post'))
  assert.ok(resumed.command('cancel'))
  resumed.tick(end, 0, 0, 0, 12)
  assert.ok(resumed.power < 1)
  assert.ok(resumed.command('repair'))
  assert.equal(resumed.power, 1)
  resumed.tick(end, 0, 30000, 1, 0)
  assert.equal(resumed.power, 0)
  sim.resetToSpawn()
  await sim.waitForSpawnTile()
  for (const forward of [1, -1]) {
    for (let i = 0; i < 120; i++) drive(sim, resumed, { ...idle, forward, brake: false })
    assert.ok(Math.abs(sim.speed) < 0.5, 'empty tank prevents forward and reverse acceleration')
  }
  assert.ok(resumed.command('reserve'))
  assert.equal(resumed.command('reserve'), false)
  assert.ok(resumed.command('fuel'))
  assert.equal(resumed.snapshot().fuel, 8)
  assert.deepEqual(decodeSave({ ...save, progress: resumed.snapshot() }).progress, resumed.snapshot())
  console.log('Career checks passed: delivery drive, saves, progression, services and recovery')
} finally {
  sim?.dispose()
  await server.close()
}

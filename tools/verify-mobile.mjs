import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const load = path => server.ssrLoadModule('/src/' + path + '.ts')
  const { TouchDrive } = await load('engine/input/TouchDrive')
  const drive = new TouchDrive()
  const pad = () => ({
    dataset: {}, style: { setProperty() {}, removeProperty() {} },
    getBoundingClientRect: () => ({ left: 10, width: 120 }),
    setPointerCapture(id) { this.id = id },
    hasPointerCapture(id) { return id === this.id },
    releasePointerCapture() { delete this.id },
  })
  const steering = pad(), gas = pad()
  drive.down(1, 'gas', gas, 200, 120)
  drive.down(2, 'steer', steering, 15, 120)
  assert.equal(drive.steering, -1)
  drive.move(2, 70, 120)
  assert.equal(drive.steering, 0)
  drive.move(2, 129, 120)
  drive.move(1, 200, 70)
  assert.equal(drive.steering, 1)
  assert.ok(drive.boosted && drive.held('gas'))
  drive.up(2)
  assert.ok(drive.held('gas') && !drive.steering)
  drive.clear()
  assert.ok(!drive.boosted && !drive.held('gas'))
  assert.equal(gas.id, undefined)
  assert.equal(steering.id, undefined)

  const { createResidents, hosts } = await load('gameplay/characters/residents')
  const { stops } = await load('gameplay/activities/stops')
  const { inBuilding, nearestRoad, heightAt } = await load('world/region/index')
  const { VillageLife } = await load('world/environment/people')
  const { Flocks } = await load('world/environment/flocks')
  const people = createResidents()
  const counts = { host: 0, walker: 0, neighbor: 0 }
  for (const person of people) {
    counts[person.role]++
    if (person.role === 'host') continue
    if (person.role === 'walker') assert.ok(person.path.length >= 6)
    for (const {x,y,z} of person.path) {
      assert.ok(!inBuilding(x,z,0.45))
      assert.equal(y,heightAt(x,z))
      const near = nearestRoad(x,z,20)
      if (near) assert.ok(near.distance > near.road.width / 2 + 0.9)
    }
  }
  assert.ok(counts.walker >= stops.length && counts.neighbor >= 2)
  assert.equal(counts.host, stops.length)
  const scene = new Scene(), life = new VillageLife(scene), birds = new Flocks(scene)
  const batch = scene.getObjectByName('Trail residents'), flock = scene.getObjectByName('Circling kites')
  for (const {id,position} of stops) {
    assert.ok(hosts[id][1] && people.some(p => p.stop === id))
    const eye = new Vector3().copy(position)
    life.update(0,eye,eye)
    const initial = batch.instanceMatrix.array.slice()
    life.update(0.3,eye,eye)
    assert.ok(batch.count >= 22 && batch.count <= batch.instanceMatrix.count)
    assert.ok(batch.instanceMatrix.array.every(Number.isFinite))
    assert.notDeepEqual(batch.instanceMatrix.array, initial)
    birds.update(0.3,eye)
    assert.ok(flock.visible && flock.geometry.drawRange.count >= 90)
  }
  const far = new Vector3(5000,0,5000)
  life.update(1,far,far)
  birds.update(1,far)
  assert.ok(!batch.visible && !flock.visible)
  console.log('Touch steering, boost, release, route clearance, animation and distance culling passed', counts)
} finally {
  await server.close()
}

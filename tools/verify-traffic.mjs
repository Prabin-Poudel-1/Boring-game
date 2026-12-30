import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { createServer } from 'vite'
import { installWorldFixture } from './world-fixture.mjs'

// Oriented rectangle separation in each vehicle's local frame.
function separated(a, b) {
  const x = a.x-b.x, z = a.z-b.z
  if (Math.abs(x)>8 || Math.abs(z)>8) return true
  const cos = Math.abs(a.dx*b.dx + a.dz*b.dz)
  const sin = Math.abs(a.dx*b.dz - a.dz*b.dx)
  const forward = Math.abs(a.dx*x + a.dz*z)
  const side = Math.abs(a.dz*x - a.dx*z)
  return forward >= 0.49*(a.size.length + cos*b.size.length + sin*b.size.width) ||
    side >= 0.49*(a.size.width + cos*b.size.width + sin*b.size.length)
}

function checkCrossings(traffic) {
  const fleet = traffic.fleet
  const far = {x:5000,y:0,z:5000}
  for (let tick=0; tick<60*1300; tick++) {
    traffic.step(1/60, far)
    if (tick%6) continue
    for (let i=0; i<fleet.length; i++) {
      for (let j=i+1; j<fleet.length; j++) {
        if (!separated(fleet[i],fleet[j]) && !separated(fleet[j],fleet[i]))
          assert.fail('Traffic overlap between '+i+' and '+j+' at tick '+tick)
      }
    }
  }
}

const server = await createServer({ server:{middlewareMode:true}, appType:'custom' })
let world
try {
  const load = file => server.ssrLoadModule('/src/' + file + '.ts')
  const { Traffic, dimensions } = await load('gameplay/traffic/Traffic')
  const { TrafficView } = await load('world/environment/traffic')
  const { TrafficContacts } = await load('engine/physics/TrafficContacts')
  const { Chatter } = await load('gameplay/characters/chatter')
  const { nearestRoad, START_SPAWN } = await load('world/region/index')
  const { TestWorld } = await load('engine/physics/TestWorld')
  const { generateTile } = await load('world/tiles/generate')
  checkCrossings(new Traffic())
  const traffic = new Traffic()
  const dt = 1/60
  assert.deepEqual(new Set(traffic.fleet.map(v=>v.kind)), new Set(Object.keys(dimensions)))
  const lanes = new Set(traffic.fleet.map(v=>v.route))
  assert.equal(lanes.size,5)
  for (const {points,length} of lanes) {
    assert.ok(length > 1000)
    let prev = -1
    for (const p of points) {
      assert.ok(p.s>prev)
      const road = nearestRoad(p.x,p.z,10)
      assert.ok(road.distance < road.road.width/2 + 0.55)
      assert.ok(Math.abs(road.y-p.y)<0.56)
      prev = p.s
    }
    assert.deepEqual(points.at(-1),{...points[0],s:length})
  }
  const scene = new Scene()
  const view = new TrafficView(scene,traffic.fleet.length)
  view.update(traffic.fleet,new Vector3().copy(START_SPAWN),1)
  assert.equal(scene.children.length,5)
  for (const batch of scene.children) {
    assert.ok(batch.count>0, batch.name)
    assert.ok(batch.instanceMatrix.array.every(Number.isFinite))
    assert.ok(batch.geometry.getAttribute('position').array.every(Number.isFinite))
  }
  view.update(traffic.fleet,new Vector3(5000,0,5000),1)
  assert.ok(scene.children.every(m=>!m.visible))
  const camera = new PerspectiveCamera(56,1.7,0.1,300)
  camera.position.set(0,2,6)
  camera.updateMatrixWorld()
  const speaker = {id:0,x:-2,y:2,z:-6}, player = {x:0,y:0,z:0}
  const chatter = new Chatter()
  const lines = ['k xa hjr','malai tya samma xodinuna','kati handsome driver','bistarai chala marlas']
  for (const [i,line] of lines.entries()) {
    speaker.id = i
    speaker.rider = i === 1 ? 'woman' : undefined
    assert.ok(chatter.update(8.1,[speaker],camera,player,i===3 ? 16:0,false))
    assert.equal(chatter.text,line)
    if (i < 2) assert.equal(chatter.voice, i ? 'woman' : 'man')
    assert.ok(!chatter.update(3.2,[speaker],camera,player,0,false))
  }
  for (const line of ['bistrai chala, jatha', 'ghumtima horn bajaunus hai', 'agadi ghumti chha hai']) {
    speaker.id++
    assert.ok(chatter.update(13,[speaker],camera,player,16,false))
    assert.equal(chatter.text,line)
  }
  assert.ok(!chatter.update(40,[speaker],camera,player,0,true))
  assert.ok(!chatter.update(1,[{...speaker,z:15}],camera,player,0,false))
  console.log('Fleet, lanes, instancing, greetings and speeding warnings and cooldowns passed')

  installWorldFixture(generateTile)
  world = await TestWorld.create(new Scene())
  await world.waitForSpawnTile()
  const contacts = new TrafficContacts(world.world)
  const parked = world.position.clone()
  const start = traffic.fleet.map(d=>d.s)
  const count = world.world.bodies.len()
  for (let i=0;i<60*23;i++) {
    traffic.step(dt,world.position)
    contacts.update(traffic.fleet,world.position,dt)
    world.step({forward:0,steer:0,boost:false,brake:true})
    assert.ok(world.position.distanceTo(parked) < 0.65,'Traffic displaced parked rover at '+ i/60)
    assert.equal(world.world.bodies.len(),count)
  }
  assert.ok(traffic.fleet.every((d,i)=>d.s !== start[i] && Number.isFinite(d.x+d.y+d.z)))
  const yielding = traffic.fleet.find(d=>d.speed < 0.1 && Math.hypot(d.x-parked.x,d.z-parked.z)<14)
  assert.ok(yielding)
  for (let i=0;i<120;i++) traffic.step(dt,new Vector3(5000,0,5000))
  assert.ok(yielding.speed>2)
  contacts.clear()
  console.log('Parked rover clearance, pooled contacts, yielding and restart passed')
  // Exercise the contact itself, not just the approach. Drive into a stationary
  // car on the centreline. A disabled proxy would let the rover pass through.
  const car = new Traffic().fleet[0]
  const yaw = world.heading
  car.dx = Math.sin(yaw)
  car.dz = -Math.cos(yaw)
  car.x = parked.x + car.dx*11
  car.y = nearestRoad(car.x,parked.z+car.dz*11).y
  car.z = parked.z + car.dz*11
  Object.assign(car.previous,{x:car.x,y:car.y,z:car.z})
  for (let i=0; i<180; i++) {
    contacts.update([car],world.position,dt)
    world.step({forward:1,steer:0,boost:false,brake:false})
  }
  const travel = world.position.distanceTo(parked)
  assert.ok(travel>5 && travel<9, 'contact travel '+travel)
  console.log('Moving rover stopped by pooled car collider at '+travel.toFixed(2)+' m')
} finally {
  world?.dispose()
  await server.close()
}

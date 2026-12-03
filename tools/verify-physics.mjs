// Execute the same TypeScript modules as the browser with Vite's server loader.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
let sim
try {
  const { TestWorld, BODY_CLEARANCE } = await vite.ssrLoadModule('/src/engine/physics/TestWorld.ts')
  const { heightAt, WORLD_BOUNDS } = await vite.ssrLoadModule('/src/world/terrain/elevation.ts')
  sim = await TestWorld.create()
  const spawn = sim.spawn()
  for (const [x, z] of [
    [spawn.x, spawn.z],
    [48, -120],
    [-52, 64],
  ]) {
    const floor = heightAt(x, z)
    sim.restore({ ...spawn, x, z, y: floor + 6 })
    for (let i = 0; i < 15; i++) sim.step()
    assert.ok(sim.position.y < floor + 5.8, 'gravity must lower the body')
    for (let i = 0; i < 250; i++) sim.step()
    assert.ok(
      Math.abs(sim.position.y - floor - BODY_CLEARANCE) < 0.85,
      'heightfield must support the body near the visible ground',
    )
  }
  sim.restore(sim.spawn())
  const drive = { forward: 1, steer: 0, brake: false, boost: true }
  for (let i = 0; i < 180; i++) sim.step(drive)
  assert.ok(sim.speed > 12 && sim.position.z < -10, 'forward input should move the body')
  const before = sim.heading
  for (let i = 0; i < 30; i++) sim.step({ ...drive, steer: 1 })
  assert.ok(sim.heading > before + 0.1, 'steering should change heading')
  for (let i = 0; i < 120; i++) sim.step({ ...drive, brake: true })
  assert.ok(Math.abs(sim.speed) < 0.5, 'braking should halt the test body')
  const z = WORLD_BOUNDS.minZ + 4
  sim.restore({ ...spawn, x: 0, y: heightAt(0, z) + 0.7, z, heading: 0 })
  for (let i = 0; i < 180; i++) sim.step(drive)
  assert.ok(
    sim.position.z > WORLD_BOUNDS.minZ + 1 && sim.position.z < WORLD_BOUNDS.minZ + 3,
    'end wall should block the probe',
  )
  console.log(
    'PASS: Rapier startup, gravity, ground contacts at three locations, drive, steering, braking and boundary contact.',
  )
} finally {
  sim?.dispose()
  await vite.close()
}

import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const surface = await server.ssrLoadModule('/src/engine/vehicle/surface.ts')
  const region = await server.ssrLoadModule('/src/world/region/index.ts')
  const specMod = await server.ssrLoadModule('/src/engine/vehicle/spec.ts')
  const steerMod = await server.ssrLoadModule('/src/engine/vehicle/steering.ts')
  const aeroMod = await server.ssrLoadModule('/src/engine/vehicle/aero.ts')
  const driveMod = await server.ssrLoadModule('/src/engine/vehicle/drivetrain.ts')
  const suspMod = await server.ssrLoadModule('/src/engine/vehicle/suspension.ts')
  const tireMod = await server.ssrLoadModule('/src/engine/vehicle/tire.ts')
  const brakeMod = await server.ssrLoadModule('/src/engine/vehicle/brakes.ts')
  const smoothMod = await server.ssrLoadModule('/src/engine/input/smoothing.ts')
  const effectsMod = await server.ssrLoadModule('/src/engine/vehicle/effects.ts')
  const { TestWorld } = await server.ssrLoadModule('/src/engine/physics/TestWorld.ts')
  const { generateTile } = await server.ssrLoadModule('/src/world/tiles/generate.ts')
  const { runAllHandlingScenarios } = await server.ssrLoadModule('/src/engine/vehicle/scenarios.ts')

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

  // Group B: vehicle specs and presets
  for (const presetId of ["utility", "expedition", "rally"]) {
    const s = specMod.getVehicleSpec(presetId)
    assert.equal(s.id, presetId)
    assert.ok(s.massKg > 900 && s.massKg < 3000)
    assert.equal(s.wheels.length, 4)
    assert.equal(s.wheels.filter((w) => w.steerable).length, 2)
    assert.ok(s.wheelbase > 2.0 && s.wheelbase < 2.5)
    assert.ok(s.trackWidth > 1.4 && s.trackWidth < 1.9)
    assert.ok(s.gearRatios.length === 5)
    for (let i = 1; i < s.gearRatios.length; i++) {
      assert.ok(s.gearRatios[i] < s.gearRatios[i - 1], "gears must strictly descend")
    }
    assert.ok(s.torqueCurve[0].rpm < s.redlineRpm)
    assert.ok(s.redlineRpm < s.maxRpm)
    assert.ok(s.brakeBiasFront > 0.5 && s.brakeBiasFront < 0.8)
    for (const w of s.wheels) {
      assert.ok(w.springRate > 15000 && w.reboundDamping > w.bumpDamping)
      assert.ok(w.maxJounce < w.restLength && w.bumpStopStart < w.maxJounce)
    }
  }
  assert.ok(specMod.EXPEDITION_SPEC.massKg > specMod.TRAIL_SCOUT_SPEC.massKg)
  assert.ok(specMod.RALLY_SPEC.massKg < specMod.TRAIL_SCOUT_SPEC.massKg)
  // Group C: steering geometry and rack dynamics
  const rightTurn = steerMod.computeAckermannAngles(0.4, 2.17, 1.6)
  assert.ok(rightTurn.right > rightTurn.left && rightTurn.left > 0, "inner right wheel steers sharper")
  const leftTurn = steerMod.computeAckermannAngles(-0.4, 2.17, 1.6)
  assert.ok(leftTurn.left < leftTurn.right && leftTurn.right < 0, "inner left wheel steers sharper")
  assert.deepEqual(steerMod.computeAckermannAngles(0, 2.17, 1.6), { left: 0, right: 0 })
  const slowLock = steerMod.maxSteerAngleAtSpeed(2, 0.58, 0.036)
  const fastLock = steerMod.maxSteerAngleAtSpeed(28, 0.58, 0.036)
  assert.ok(slowLock > fastLock, "steering lock narrows with speed")
  let angle = 0
  for (let i = 0; i < 15; i++) angle = steerMod.stepSteeringRack(angle, 1, 0.55, 2.8, 4.2, 1 / 60, 5)
  assert.ok(angle > 0.45 && angle <= 0.55)
  const released = steerMod.stepSteeringRack(angle, 0, 0.55, 2.8, 4.2, 1 / 60, 12)
  assert.ok(released < angle && released > 0, "rack self-centers on release")
  const assisted = steerMod.applyCounterSteerAssist(0.1, 3.0, 12.0, 0.58, 0.14)
  assert.ok(assisted > 0.1, "counter-steer assist dampens rightward slide")
  // Group D: altitude density and aerodynamics
  const sea = aeroMod.airDensityAtAltitude(0)
  const baglung = aeroMod.airDensityAtAltitude(2860)
  const highPass = aeroMod.airDensityAtAltitude(4500)
  assert.ok(sea > baglung && baglung > highPass && highPass > 0.7)
  const aeroSlow = aeroMod.computeAeroForces(10, 2860, 1.05, 0.12)
  const aeroFast = aeroMod.computeAeroForces(20, 2860, 1.05, 0.12)
  assert.ok(Math.abs(aeroFast.dragN / aeroSlow.dragN - 4) < 0.01, "drag scales with speed squared")
  assert.ok(aeroMod.computeAeroForces(-10, 2860, 1.05, 0.12).dragN < 0)
  assert.ok(aeroMod.altitudePowerFactor(2860) < 1 && aeroMod.altitudePowerFactor(2860) > 0.8)
  // Group E: drivetrain, gearbox, engine braking, and differentials
  const scout = specMod.TRAIL_SCOUT_SPEC
  assert.ok(driveMod.sampleTorqueCurve(scout.torqueCurve, 3000) > driveMod.sampleTorqueCurve(scout.torqueCurve, 1000))
  const rHigh = driveMod.effectiveGearRatio("1", "4WD", scout)
  const rLow = driveMod.effectiveGearRatio("1", "4L", scout)
  assert.ok(Math.abs(rLow / rHigh - scout.lowRangeRatio) < 0.001, "4L multiplies torque ratio")
  assert.ok(driveMod.effectiveGearRatio("R", "4WD", scout) < 0)
  assert.equal(driveMod.selectNextGear("1", 4500, 8, 0.9, false, false, scout), "2")
  assert.equal(driveMod.selectNextGear("3", 1200, 7, 0.3, false, false, scout), "2")
  assert.equal(driveMod.selectNextGear("1", 900, 0.1, 0, true, false, scout), "R")
  assert.ok(driveMod.computeEngineTorque(3600, 0, 1, scout) < 0, "lift-off produces engine braking")
  assert.ok(driveMod.computeEngineTorque(5300, 1, 1, scout) < 0, "rev limiter cuts torque")
  const split2wd = driveMod.splitTorqueByDriveMode(1000, "2WD", 0.5)
  assert.equal(split2wd.front, 0)
  assert.equal(split2wd.rear, 1000)
  const diffBias = driveMod.distributeAxleTorque(1000, 20, 10, 0.8)
  assert.ok(diffBias.right > diffBias.left, "LSD transfers torque to slower wheel")
  // Group F: suspension spring, damping, bump stop, and anti-roll
  const flSpec = scout.wheels[0]
  const staticOut = suspMod.computeSpringAndBumpStop(flSpec.restLength - 0.11, flSpec)
  assert.ok(staticOut.springForce > 3500 && staticOut.springForce < 4200)
  assert.equal(staticOut.bumpStopForce, 0)
  const hardHit = suspMod.computeSpringAndBumpStop(flSpec.restLength - 0.23, flSpec)
  assert.ok(hardHit.bumpStopForce > 1000, "bump stop engages near full jounce")
  const bump = suspMod.computeDamperForce(1.0, flSpec.bumpDamping, flSpec.reboundDamping)
  const rebound = suspMod.computeDamperForce(-1.0, flSpec.bumpDamping, flSpec.reboundDamping)
  assert.ok(Math.abs(rebound) > Math.abs(bump), "rebound damping exceeds bump damping")
  const arb = suspMod.computeAntiRollForces(0.18, 0.06, true, true, 14500)
  assert.ok(arb.left > 0 && arb.right < 0 && Math.abs(arb.left + arb.right) < 0.001)
  const cornerHits = {
    fl: { grounded: true, length: 0.2, contactPoint: { x: 0, y: 0, z: 0 }, contactNormal: { x: 0, y: 1, z: 0 }, surface: "asphalt" },
    fr: { grounded: true, length: 0.2, contactPoint: { x: 0, y: 0, z: 0 }, contactNormal: { x: 0, y: 1, z: 0 }, surface: "asphalt" },
    rl: { grounded: true, length: 0.2, contactPoint: { x: 0, y: 0, z: 0 }, contactNormal: { x: 0, y: 1, z: 0 }, surface: "asphalt" },
    rr: { grounded: true, length: 0.2, contactPoint: { x: 0, y: 0, z: 0 }, contactNormal: { x: 0, y: 1, z: 0 }, surface: "asphalt" },
  }
  const solved = suspMod.solveFourCornerSuspension(
    scout.wheels,
    cornerHits,
    { fl: 0.11, fr: 0.11, rl: 0.11, rr: 0.11 },
    scout.antiRollFront,
    scout.antiRollRear,
    scout.massKg,
    1 / 240,
  )
  const totalSupport = solved.fl.normalLoad + solved.fr.normalLoad + solved.rl.normalLoad + solved.rr.normalLoad
  assert.ok(totalSupport > scout.massKg * 8 && totalSupport < scout.massKg * 12)
  // Group G: tire Pacejka model, friction ellipse, load sensitivity, brakes & ABS
  const asphalt = surface.getSurfaceProperties("asphalt")
  const fxPeak = tireMod.computeLongitudinalForce(asphalt.optimalSlipRatio, 4000, 1.0, 0.85, asphalt, 9.2, 1.48)
  assert.ok(fxPeak > 3800 && fxPeak <= 4050, "longitudinal force peaks near mu*load")
  const fyLeft = tireMod.computeLateralForce(0.14, 4000, 1.0, 0.85, asphalt, 7.4, 1.38)
  assert.ok(fyLeft < -3000, "lateral force opposes slip angle")
  const ellipse = tireMod.applyFrictionEllipse(3600, 3600, 4000, 4000)
  assert.ok(Math.hypot(ellipse.longitudinalForce, ellipse.lateralForce) <= 4001, "friction ellipse bounds combined force")
  const lightLoad = tireMod.effectiveSurfaceFriction(2000, asphalt, 0.045, 3800)
  const heavyLoad = tireMod.effectiveSurfaceFriction(7000, asphalt, 0.045, 3800)
  assert.ok(lightLoad.muPeak > heavyLoad.muPeak, "load sensitivity lowers mu at heavy load")
  const absHit = brakeMod.computeWheelBrakeTorque("front", 1.0, false, -0.45, 18, 80, scout)
  const noAbs = brakeMod.computeWheelBrakeTorque("front", 1.0, false, -0.05, 18, 80, scout)
  assert.ok(absHit.absActive && absHit.torqueNm < noAbs.torqueNm, "ABS modulates locked wheel")
  const handbrake = brakeMod.computeWheelBrakeTorque("rear", 0, true, -0.8, 12, 80, scout)
  assert.ok(!handbrake.absActive && handbrake.torqueNm === scout.handbrakeTorqueNm)
  const hot = brakeMod.stepBrakeTemperature(100, 2500, 30, 12, 1.0, scout)
  assert.ok(hot > 100 && brakeMod.computeBrakeFadeFactor(500, scout) < 1)
  // Group I: analog input smoothing and dust emission logic
  const smoother = new smoothMod.InputSmoother()
  const firstStep = smoother.step({ forward: 1, steer: 1, brake: false, boost: false }, 1 / 60)
  assert.ok(firstStep.forward > 0 && firstStep.forward < 0.3, "throttle ramps smoothly")
  assert.ok(firstStep.steer > 0 && firstStep.steer < 0.3, "steering ramps smoothly")
  for (let i = 0; i < 30; i++) smoother.step({ forward: 1, steer: 0, brake: false, boost: false }, 1 / 60)
  const full = smoother.step({ forward: 1, steer: 0, brake: false, boost: false }, 1 / 60)
  assert.equal(full.forward, 1)
  smoother.reset()
  assert.equal(smoother.step({ forward: 0, steer: 0, brake: false, boost: false }, 1 / 60).forward, 0)
  const dirtDust = effectsMod.computeWheelDustEmission({
    id: "rl", steerAngle: 0, spinAngle: 0, angularVelocity: 25,
    suspension: { grounded: true, compression: 0.1, compressionRatio: 0.4, compressionSpeed: 0, springForce: 3000, damperForce: 0, antiRollForce: 0, bumpStopForce: 0, normalLoad: 3000, contactPoint: { x: 0, y: 0, z: 0 }, contactNormal: { x: 0, y: 1, z: 0 }, surface: "dirt" },
    tire: { slipRatio: 0.25, slipAngle: 0.1, longitudinalForce: 1200, lateralForce: 500, rollingDrag: -100, combinedUtilization: 0.65, absActive: false },
    driveTorque: 300, brakeTorque: 0, brakeTempC: 40,
  }, 10)
  assert.ok(dirtDust && dirtDust.intensity > 0.2, "gravel/dirt produces visible dust")
  const calmAsphalt = effectsMod.computeWheelDustEmission({
    id: "rl", steerAngle: 0, spinAngle: 0, angularVelocity: 25,
    suspension: { grounded: true, compression: 0.1, compressionRatio: 0.4, compressionSpeed: 0, springForce: 3000, damperForce: 0, antiRollForce: 0, bumpStopForce: 0, normalLoad: 3000, contactPoint: { x: 0, y: 0, z: 0 }, contactNormal: { x: 0, y: 1, z: 0 }, surface: "asphalt" },
    tire: { slipRatio: 0.03, slipAngle: 0.02, longitudinalForce: 400, lateralForce: 100, rollingDrag: -50, combinedUtilization: 0.2, absActive: false },
    driveTorque: 100, brakeTorque: 0, brakeTempC: 40,
  }, 10)
  assert.equal(calmAsphalt, null, "calm asphalt cruise produces no dust")
  // Full dynamic handling scenario suite
  globalThis.Worker = class InlineTileWorker {
    onmessage = null
    onerror = null
    closed = false
    postMessage(request) {
      setTimeout(() => {
        if (this.closed) return
        try {
          this.onmessage?.({ data: { id: request.id, data: generateTile(request.ix, request.iz, request.lod) } })
        } catch (error) {
          this.onerror?.(error)
        }
      }, 0)
    }
    terminate() {
      this.closed = true
    }
  }
  const canvasCtx = { fillRect() {}, fillText() {}, beginPath() {}, stroke() {}, moveTo() {}, bezierCurveTo() {} }
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => canvasCtx }) }
  const sim = await TestWorld.create(new THREE.Scene())
  try {
    await sim.waitForSpawnTile()
    const results = await runAllHandlingScenarios(sim)
    for (const r of results) {
      console.log((r.passed ? 'PASS' : 'FAIL'), r.name, '-', r.summary)
    }
    for (const r of results) {
      assert.ok(r.passed, r.name + ' failed: ' + r.summary)
    }
  } finally {
    sim.dispose()
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  console.log('PASS: all Phase 3 vehicle unit and handling scenarios')
} finally {
  await server.close()
}

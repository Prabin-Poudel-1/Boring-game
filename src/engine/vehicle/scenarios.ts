import type { TestWorld } from '../physics/TestWorld'
import { bridges, nearestRoad, roads, sampleRoad } from '../../world/region'
import { BODY_RIDE_HEIGHT } from './spec'

export interface ScenarioResult {
  name: string
  passed: boolean
  summary: string
  metrics: Record<string, number | string>
}

export async function runUphillGradeScenario(sim: TestWorld): Promise<ScenarioResult> {
  // Climb the Baglung-Kagbeni road uphill (from bridge west side or spawn reversed up toward Baglung).
  const road = roads[0]
  const start = sampleRoad(road, 1020)
  const back = sampleRoad(road, 1016)
  const heading = Math.atan2(back.x - start.x, -(back.z - start.z))
  sim.setDriveMode('4L')
  sim.restore({ x: start.x, y: start.y + BODY_RIDE_HEIGHT + 0.08, z: start.z, heading, distance: 0 })
  await sim.waitForTileAt(start.x, start.z)
  const startY = sim.position.y
  let maxPitch = -90
  for (let i = 0; i < 360; i++) {
    const near = nearestRoad(sim.position.x, sim.position.z, 32)
    const target = sampleRoad(road, Math.max(0, (near?.s ?? 1020) - 12))
    const targetHeading = Math.atan2(target.x - sim.position.x, -(target.z - sim.position.z))
    const err = Math.atan2(Math.sin(targetHeading - sim.heading), Math.cos(targetHeading - sim.heading))
    sim.step({ forward: 1, steer: Math.max(-1, Math.min(1, err * 2)), brake: false, boost: true })
    maxPitch = Math.max(maxPitch, sim.vehicleTelemetry().pitchDeg)
  }
  const gained = sim.position.y - startY
  return {
    name: 'uphill-grade-4l',
    passed: gained > 2.5 && sim.speed > 2.0,
    summary: `Climbed ${gained.toFixed(2)} m in 6 s (4L), peak pitch ${maxPitch.toFixed(1)} deg`,
    metrics: { elevationGainM: +gained.toFixed(2), endSpeedMs: +sim.speed.toFixed(2), peakPitchDeg: +maxPitch.toFixed(1) },
  }
}

export async function runDownhillEngineBrakeScenario(sim: TestWorld): Promise<ScenarioResult> {
  const road = roads[0]
  const start = sampleRoad(road, 860)
  const ahead = sampleRoad(road, 864)
  const heading = Math.atan2(ahead.x - start.x, -(ahead.z - start.z))
  sim.setDriveMode('4WD')
  sim.restore({ x: start.x, y: start.y + BODY_RIDE_HEIGHT + 0.08, z: start.z, heading, distance: 0 })
  await sim.waitForTileAt(start.x, start.z)
  for (let i = 0; i < 180; i++) sim.step({ forward: 1, steer: 0, brake: false, boost: true })
  const peakSpeed = sim.speed
  for (let i = 0; i < 240; i++) sim.step({ forward: 0, steer: 0, brake: false, boost: false })
  const coastSpeed = sim.speed
  return {
    name: 'downhill-engine-brake',
    passed: coastSpeed < peakSpeed + 4.5 && coastSpeed < 16,
    summary: `Speed changed ${peakSpeed.toFixed(1)} -> ${coastSpeed.toFixed(1)} m/s lifting off downhill`,
    metrics: { entrySpeedMs: +peakSpeed.toFixed(2), endSpeedMs: +coastSpeed.toFixed(2) },
  }
}

export async function runEmergencyBrakingScenario(
  sim: TestWorld,
  surface: 'asphalt' | 'dirt',
): Promise<ScenarioResult> {
  const road =
    surface === 'dirt'
      ? roads.find((r) => r.id === 'north-lookout') ?? roads.find((r) => r.kind === 'dirt')!
      : roads.find((r) => r.kind === surface)!
  const startFrac = surface === 'dirt' ? 0.15 : 0.25
  const start = sampleRoad(road, road.length * startFrac)
  const ahead = sampleRoad(road, road.length * startFrac + 4)
  const heading = Math.atan2(ahead.x - start.x, -(ahead.z - start.z))
  sim.setDriveMode('4WD')
  sim.restore({ x: start.x, y: start.y + BODY_RIDE_HEIGHT + 0.08, z: start.z, heading, distance: 0 })
  await sim.waitForTileAt(start.x, start.z)
  const accelTicks = surface === 'dirt' ? 360 : 240
  const goalSpeed = surface === 'dirt' ? 10.5 : 12
  let targetSpeed = 0
  for (let i = 0; i < accelTicks; i++) {
    const near = nearestRoad(sim.position.x, sim.position.z, 32)
    const target = sampleRoad(road, Math.min(road.length, (near?.s ?? road.length * startFrac) + 14))
    const targetHeading = Math.atan2(target.x - sim.position.x, -(target.z - sim.position.z))
    const err = Math.atan2(Math.sin(targetHeading - sim.heading), Math.cos(targetHeading - sim.heading))
    sim.step({ forward: 1, steer: Math.max(-1, Math.min(1, err * 1.8)), brake: false, boost: true })
    targetSpeed = Math.max(targetSpeed, sim.speed)
    if (sim.speed >= goalSpeed) break
  }
  targetSpeed = Math.max(0, sim.speed)
  const brakeStartX = sim.position.x
  const brakeStartZ = sim.position.z
  let absTriggered = false
  for (let i = 0; i < 240; i++) {
    sim.step({ forward: 0, steer: 0, brake: true, boost: false })
    if (sim.vehicleTelemetry().absActive) absTriggered = true
    if (Math.abs(sim.speed) < 0.25) break
  }
  const stoppingDist = Math.hypot(sim.position.x - brakeStartX, sim.position.z - brakeStartZ)
  return {
    name: `braking-${surface}`,
    passed: targetSpeed >= 8 && Math.abs(sim.speed) < 0.6 && stoppingDist > 2 && stoppingDist < 48,
    summary: `Stopped from ${(targetSpeed * 3.6).toFixed(0)} km/h in ${stoppingDist.toFixed(1)} m on ${surface} (ABS=${absTriggered})`,
    metrics: { entrySpeedMs: +targetSpeed.toFixed(2), stoppingDistanceM: +stoppingDist.toFixed(2), absTriggered: String(absTriggered) },
  }
}

export async function runCorneringScenario(sim: TestWorld): Promise<ScenarioResult> {
  const spawn = sim.start
  sim.setDriveMode('4WD')
  sim.resetToSpawn(spawn)
  await sim.waitForTileAt(spawn.x, spawn.z)
  for (let i = 0; i < 150; i++) sim.step({ forward: 1, steer: 0, brake: false, boost: true })
  const startHeading = sim.heading
  let maxRollDeg = 0
  for (let i = 0; i < 90; i++) {
    sim.step({ forward: 1, steer: 0.85, brake: false, boost: false })
    maxRollDeg = Math.max(maxRollDeg, Math.abs(sim.vehicleTelemetry().rollDeg))
  }
  const yawDelta = Math.abs(Math.atan2(Math.sin(sim.heading - startHeading), Math.cos(sim.heading - startHeading)))
  return {
    name: 'hairpin-cornering',
    passed: yawDelta > 0.45 && maxRollDeg > 0.8 && maxRollDeg < 28,
    summary: `Turned ${((yawDelta * 180) / Math.PI).toFixed(0)} deg with peak roll ${maxRollDeg.toFixed(1)} deg`,
    metrics: { yawDeltaDeg: +((yawDelta * 180) / Math.PI).toFixed(1), peakRollDeg: +maxRollDeg.toFixed(1) },
  }
}

export async function runRoughDirtScenario(sim: TestWorld): Promise<ScenarioResult> {
  const road = roads.find((r) => r.kind === 'dirt')!
  const start = sampleRoad(road, road.length * 0.4)
  const ahead = sampleRoad(road, road.length * 0.4 + 4)
  const heading = Math.atan2(ahead.x - start.x, -(ahead.z - start.z))
  sim.setDriveMode('4WD')
  sim.restore({ x: start.x, y: start.y + BODY_RIDE_HEIGHT + 0.08, z: start.z, heading, distance: 0 })
  await sim.waitForTileAt(start.x, start.z)
  let minComp = 1
  let maxComp = 0
  let dustSeen = false
  for (let i = 0; i < 180; i++) {
    const near = nearestRoad(sim.position.x, sim.position.z, 32)
    const target = sampleRoad(road, Math.min(road.length, (near?.s ?? road.length * 0.4) + 12))
    const targetHeading = Math.atan2(target.x - sim.position.x, -(target.z - sim.position.z))
    const err = Math.atan2(Math.sin(targetHeading - sim.heading), Math.cos(targetHeading - sim.heading))
    sim.step({ forward: 1, steer: Math.max(-1, Math.min(1, err * 1.8)), brake: false, boost: false })
    const tel = sim.vehicleTelemetry()
    if (tel.surface === 'dirt' && tel.maxSlip > 0.1) dustSeen = true
    for (const w of tel.wheels) {
      if (!w.suspension.grounded) continue
      minComp = Math.min(minComp, w.suspension.compressionRatio)
      maxComp = Math.max(maxComp, w.suspension.compressionRatio)
    }
  }
  const travelRange = maxComp - minComp
  return {
    name: 'rough-dirt-suspension',
    passed: travelRange > 0.08 && Math.abs(sim.roll) < 0.65,
    summary: `Suspension travel span ${(travelRange * 100).toFixed(0)}% on dirt (slip active=${dustSeen})`,
    metrics: { travelSpanPct: +(travelRange * 100).toFixed(1), maxRollDeg: +((Math.abs(sim.roll) * 180) / Math.PI).toFixed(1) },
  }
}

export async function runHillHoldScenario(sim: TestWorld): Promise<ScenarioResult> {
  const road = roads[0]
  const start = sampleRoad(road, 960)
  const ahead = sampleRoad(road, 964)
  const heading = Math.atan2(ahead.x - start.x, -(ahead.z - start.z))
  sim.setDriveMode('4WD')
  sim.restore({ x: start.x, y: start.y + BODY_RIDE_HEIGHT + 0.08, z: start.z, heading, distance: 0 })
  await sim.waitForTileAt(start.x, start.z)
  for (let i = 0; i < 60; i++) sim.step({ forward: 0, steer: 0, brake: true, boost: false, handbrake: true })
  const holdX = sim.position.x
  const holdZ = sim.position.z
  for (let i = 0; i < 180; i++) sim.step({ forward: 0, steer: 0, brake: true, boost: false, handbrake: true })
  const drift = Math.hypot(sim.position.x - holdX, sim.position.z - holdZ)
  return {
    name: 'hill-hold-grade',
    passed: drift < 0.15,
    summary: `Drifted ${(drift * 100).toFixed(1)} cm over 3 s on steep grade with handbrake`,
    metrics: { driftCm: +(drift * 100).toFixed(2) },
  }
}

export async function runBridgeCrossingScenario(sim: TestWorld): Promise<ScenarioResult> {
  const bridge = bridges[0]
  const road = roads.find((item) => item.id === bridge.roadId)!
  const start = sampleRoad(road, bridge.startS - 18)
  const a = sampleRoad(road, bridge.startS - 20)
  const b = sampleRoad(road, bridge.startS - 16)
  const heading = Math.atan2(b.x - a.x, -(b.z - a.z))
  const exit = sampleRoad(road, bridge.endS + 18)
  sim.setDriveMode('4WD')
  sim.restore({ ...exit, y: exit.y + BODY_RIDE_HEIGHT + 0.08, heading, distance: 0 })
  await sim.waitForTileAt(exit.x, exit.z)
  sim.restore({ ...start, y: start.y + BODY_RIDE_HEIGHT + 0.08, heading, distance: 0 })
  await sim.waitForTileAt(start.x, start.z)
  let minY = Infinity
  for (let i = 0; i < 720; i++) {
    const nearest = nearestRoad(sim.position.x, sim.position.z, 32)
    const target = sampleRoad(road, Math.min(road.length, (nearest?.s ?? start.s) + 10))
    const targetHeading = Math.atan2(target.x - sim.position.x, -(target.z - sim.position.z))
    const error = Math.atan2(Math.sin(targetHeading - sim.heading), Math.cos(targetHeading - sim.heading))
    sim.step({ forward: 1, steer: Math.max(-1, Math.min(1, error * 2)), brake: false, boost: true })
    if (sim.position.x > -360 && sim.position.x < -210 && sim.position.z > 650 && sim.position.z < 750) {
      minY = Math.min(minY, sim.position.y)
    }
  }
  const dist = Math.hypot(sim.position.x - start.x, sim.position.z - start.z)
  return {
    name: 'seti-bridge-crossing',
    passed: dist > 120 && minY > 20,
    summary: `Crossed ${dist.toFixed(1)} m over Seti bridge (min Y=${minY.toFixed(1)} m)`,
    metrics: { distanceM: +dist.toFixed(1), minElevationM: +minY.toFixed(1) },
  }
}

export async function runAllHandlingScenarios(sim: TestWorld): Promise<ScenarioResult[]> {
  return [
    await runHillHoldScenario(sim),
    await runUphillGradeScenario(sim),
    await runDownhillEngineBrakeScenario(sim),
    await runEmergencyBrakingScenario(sim, 'asphalt'),
    await runEmergencyBrakingScenario(sim, 'dirt'),
    await runCorneringScenario(sim),
    await runRoughDirtScenario(sim),
    await runBridgeCrossingScenario(sim),
  ]
}

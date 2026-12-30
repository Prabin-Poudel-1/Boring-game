import { repaired, rideLines } from '../gameplay/characters/lines'
import { jobFor, nearbyRide, atPlatform, STOP_SPEED } from '../gameplay/missions/routes'
import { ResidentSpeech } from '../systems/audio/ResidentSpeech'
import { Chatter } from '../gameplay/characters/chatter'
import { displaySpeech } from '../ui/Speech'
import { Traffic } from '../gameplay/traffic/Traffic'
import { TrafficView } from '../world/environment/traffic'
import { TrafficContacts } from './physics/TrafficContacts'
import { Flocks } from '../world/environment/flocks'
import { VillageLife } from '../world/environment/people'
import { stops, nearbyStop, type StopId } from '../gameplay/activities/stops'
import type { Attempt } from '../gameplay/activities/challenges'
import { Quaternion, Vector3 } from 'three'
import { Viewport } from './renderer/Viewport'
import { TestWorld, BODY_CLEARANCE } from './physics/TestWorld'
import { Controls } from './input/Controls'
import { InputSmoother } from './input/smoothing'
import { CameraRig } from './camera/CameraRig'
import { FrameMonitor } from './performance/FrameMonitor'
import { GameLoop } from './GameLoop'
import { loadTestRover, type RoverVisual } from '../gameplay/vehicles/testRover'
import { createContactShadow } from '../gameplay/vehicles/contactShadow'
import { DustParticles } from '../gameplay/vehicles/dust'
import { interpolateVehiclePose } from './vehicle/pose'
import { createWaypoint, placeWaypoint } from '../gameplay/missions/Waypoint'
import { drive } from '../gameplay/missions/drive'
import { Career, type Command } from '../gameplay/missions/Career'
import { DATUM_METRES, FIXED_STEP } from '../config/simulation'
import { telemetry, useGame } from '../state/game'
import { Soundscape } from '../systems/audio/Soundscape'
import { readCheckpoint, saveCheckpoint } from '../systems/persistence/checkpoint'
import { nearestRoad, roads, sampleRoad } from '../world/region'
import type { VehiclePresetId } from './vehicle/types'

export class Simulation {
  private occlusion = createContactShadow()
  private sign = createWaypoint()
  private career = new Career()
  private chatter = new Chatter()
  private traffic = new Traffic()
  private trafficView: TrafficView
  private contacts?: TrafficContacts
  private flocks: Flocks
  private residents: VillageLife
  private viewport: Viewport
  private physics?: TestWorld
  private rover?: RoverVisual
  private dust?: DustParticles
  private controls: Controls
  private smoother = new InputSmoother()
  private rig = new CameraRig()
  private monitor = new FrameMonitor()
  private sound = new Soundscape()
  private voices = new ResidentSpeech()
  private lastCue = 0
  private calledStop = false
  private paidTrips = 0
  private repairs = 0
  private position = new Vector3()
  private quaternion = new Quaternion()
  private loop: GameLoop
  private initializing = false
  private closed = false
  private unsubscribe?: () => void
  private soundRequest = 0
  private readonly benchmark = new URLSearchParams(window.location.search).get('benchmark') === '1'
  private benchmarkElapsed = 0
  private benchmarkFrames: number[] = []
  private benchmarkTiles = new Set<string>()
  private benchmarkMaxTiles = 0
  private benchmarkMaxCalls = 0
  private benchmarkMaxMemory = 0
  private benchmarkStartDistance = 0

  constructor(canvas: HTMLCanvasElement, private speech: HTMLElement) {
    this.viewport = new Viewport(canvas)
    this.residents = new VillageLife(this.viewport.scene)
    this.trafficView = new TrafficView(this.viewport.scene, this.traffic.fleet.length)
    this.flocks = new Flocks(this.viewport.scene)
    this.viewport.scene.add(this.sign, this.occlusion.shadow)
    this.controls = new Controls(canvas, {
      onInteract: () => this.interact(),
      onPassenger: () => this.passenger(),
      onReturnToRoad: () => this.returnToRoad(),
      onCycleDriveMode: () => this.cycleDriveMode(),
      onRecoverVehicle: () => this.recoverVehicle(),
      onToggleLights: () => this.toggleHeadlights(),
    })
    this.loop = new GameLoop(
      () => this.step(),
      (dt, alpha, wall) => this.frame(dt, alpha, wall),
    )
  }

  get touch() {
    return this.controls.touch
  }

  async init() {
    this.initializing = true
    try {
      const backend = await this.viewport.init(this.rig.camera)
      if (this.closed) return
      const preset = useGame.getState().vehiclePreset
      this.physics = await TestWorld.create(this.viewport.scene, undefined, preset)
      if (this.closed) return
      this.contacts = new TrafficContacts(this.physics.world)
      await this.physics.waitForSpawnTile()
      if (this.closed) return
      this.rover = await loadTestRover()
      this.rover.setHeadlights(useGame.getState().headlights)
      this.viewport.scene.add(this.rover.root)
      this.dust = new DustParticles(this.viewport.scene)
      if (this.closed) return
      // Prepare the initial camera, shadow casters and materials while the
      // loading screen is still up. Never charge shader startup to driving.
      this.refresh(true)
      await this.viewport.finishLoadingFrame()
      if (this.closed) return
      // Prime the river pass after terrain has arrived so its mirrored
      // materials are compiled before the first bridge crossing.
      this.render(0, 1, true, true)
      await this.viewport.finishLoadingFrame()
      if (this.closed) return
      useGame.setState({
        backend,
        ready: true,
        error: '',
        driveMode: this.physics.driveMode,
        vehiclePreset: this.physics.presetId,
      })
      this.unsubscribe = useGame.subscribe((s, p) => {
        if (s.panel !== p.panel || s.restoring !== p.restoring) {
          this.syncLoop()
          if (s.panel) this.sample()
        }
        if (s.camera === 'Free' && p.camera !== 'Free') this.voices.stop()
        if (s.quality !== p.quality) this.refresh(false)
        if (s.headlights !== p.headlights) this.rover?.setHeadlights(s.headlights)
        if (s.vehiclePreset !== p.vehiclePreset) this.setVehiclePreset(s.vehiclePreset)
        if (s.driveMode !== p.driveMode && this.physics?.driveMode !== s.driveMode) {
          this.physics?.setDriveMode(s.driveMode)
        }
      })
      document.addEventListener('visibilitychange', this.syncLoop)
      this.syncLoop()
    } finally {
      this.initializing = false
      if (this.closed) this.releaseScene()
    }
  }

  private syncLoop = () => {
    this.controls.clear()
    this.smoother.reset()
    this.monitor.reset()
    if (useGame.getState().panel || useGame.getState().restoring || document.hidden) {
      this.loop.stop()
      this.voices.stop()
      this.sound.update(0, false)
    } else {
      this.loop.start()
    }
  }

  private benchmarkInput() {
    const p = this.physics!
    const road = roads[0]
    const near = nearestRoad(p.position.x, p.position.z, 40)
    const target = sampleRoad(road, Math.min(road.length, (near?.s ?? 0) + 14))
    const targetHeading = Math.atan2(target.x - p.position.x, -(target.z - p.position.z))
    const error = Math.atan2(Math.sin(targetHeading - p.heading), Math.cos(targetHeading - p.heading))
    const sharpTurn = Math.abs(error) > 0.35 && Math.abs(p.speed) > 10
    return {
      forward: sharpTurn ? 0 : 1,
      steer: Math.max(-1, Math.min(1, error * 2.1)),
      boost: !sharpTurn,
      brake: sharpTurn,
      handbrake: false,
    }
  }

  private step() {
    const free = useGame.getState().camera === 'Free'
    const p = this.physics!
    p.setFreeCamera(free)
    this.traffic.step(FIXED_STEP, p.position, this.rig.camera.position)
    this.contacts?.update(this.traffic.fleet, p.position, FIXED_STEP)
    if (free) {
      this.physics?.step(undefined)
      return
    }
    if (this.benchmark && this.benchmarkElapsed < 60) {
      this.physics?.step(this.benchmarkInput())
      return
    }
    const smoothed = this.smoother.step(
      {
        forward: this.controls.forward,
        steer: this.controls.steer,
        brake: this.controls.brake,
        handbrake: this.controls.handbrake,
        boost: this.controls.boost,
      },
      FIXED_STEP,
    )
    const input = { ...smoothed, brake: smoothed.brake > 0.15 }
    if (this.benchmark) this.physics!.step(input)
    else drive(this.physics!, this.career, input)
  }

  careerCommand(command: Command) {
    if (!this.physics || useGame.getState().restoring || !this.career.command(command)) return false
    if ((command === 'repair' || command === 'patch') && this.career.snapshot().damage === 0) {
      this.chatter.announce(repaired, this.repairs++ % 2 ? 'man' : 'woman')
    }
    if (command === 'cancel') {
      this.residents.clearTransition()
      this.chatter.reset()
      this.voices.stop()
    }
    if (this.career.waypoint) useGame.setState({ guide: null })
    this.sample()
    return true
  }

  passenger() {
    const state = useGame.getState(), p = this.physics
    if (!p || !state.ready || state.panel || state.restoring || state.camera === 'Free' || document.hidden) return
    const velocity = p.body.linvel()
    const result = this.career.passenger(p.position, Math.hypot(velocity.x, velocity.y, velocity.z))
    if (!result) return
    const { ride, boarded } = result
    this.calledStop = false
    this.residents.transfer(ride, boarded, p.position, p.heading)
    const goodbye = this.paidTrips % 2 ? rideLines.fare : rideLines.thanks
    if (!boarded) this.paidTrips++
    const welcome = this.paidTrips % 2 ? rideLines.seat : rideLines.board
    this.chatter.announce(boarded ? welcome : goodbye, ride.voice)
    useGame.setState({ guide: null })
    this.sample()
  }

  private parked() {
    if (!this.physics || useGame.getState().camera === 'Free') return false
    const v = this.physics.body.linvel()
    return Math.hypot(v.x, v.y, v.z) < 0.85
  }

  interact() {
    if (!this.physics || !this.parked() || useGame.getState().restoring) return
    const site = nearbyStop(this.physics.position)
    if (site) useGame.setState({ panel: 'activity', activity: site.id, guide: null, saveMessage: '' })
  }

  finishActivity(attempt: Attempt) {
    const { panel, activity, restoring } = useGame.getState()
    if (panel !== 'activity' || !activity || restoring || !this.physics || !this.parked() ||
        nearbyStop(this.physics.position)?.id !== activity) return
    const reward = this.career.finishStop(activity, attempt)
    if (reward !== undefined) this.sample()
    return reward
  }

  async visit(id: StopId) {
    const site = stops.find(stop => stop.id === id)
    const state = useGame.getState()
    if (!this.physics || !site || state.panel !== 'map' || state.restoring || this.career.waypoint) return
    const previous = this.physics.snapshot()
    const { x, y, z } = site.position
    useGame.setState({ restoring: true, saveMessage: '' })
    try {
      await this.physics.restoreCheckpoint({ ...previous, x, z, y: y + BODY_CLEARANCE + 0.08, heading: site.heading })
      if (this.closed) return
      this.career.resetMotion()
      this.dust?.clear()
      useGame.setState({ camera: 'Follow', panel: 'activity', activity: id, guide: null })
      this.refresh(true)
    } catch {
      if (this.closed) return
      this.physics.restore(previous)
      useGame.setState({ panel: 'map', saveMessage: 'Could not open this stop. Try again.' })
      this.refresh(true)
    } finally {
      if (!this.closed) useGame.setState({ restoring: false })
    }
  }

  private render(dt: number, alpha: number, snap: boolean, warmReflection = false) {
    const p = this.physics!,
      s = useGame.getState()
    const interp = interpolateVehiclePose(p.vehicle, alpha, this.position, this.quaternion)
    this.rover!.root.position.copy(interp.position)
    this.rover!.root.quaternion.copy(interp.quaternion)
    this.rover!.root.position.y -= BODY_CLEARANCE
    const vTel = p.vehicleTelemetry()
    this.rover!.update(vTel)
    this.occlusion.update(vTel, interp.position)
    this.dust?.update(vTel, dt)
    this.rig.update(dt, s.camera, interp.position, interp.heading, this.controls, p, snap)
    const guided = s.guide && stops.find(stop => stop.id === s.guide)
    placeWaypoint(this.sign, this.career.waypoint ?? (guided ? guided.position : undefined), this.rig.camera.position)
    this.viewport.resolution(this.monitor.pixelRatio(s.quality))
    p.updateExploration(this.rig.camera.position, dt, warmReflection)
    this.flocks.update(dt, this.rig.camera.position)
    this.residents.update(dt, this.rig.camera.position, interp.position, this.career.assignment)
    this.trafficView.update(this.traffic.fleet, this.rig.camera.position, alpha, this.rig.camera)
    this.viewport.draw(
      this.rig.camera,
      s.camera === 'Free' ? this.rig.camera.position : interp.position,
    )
    if (!s.ready || s.panel || s.restoring || document.hidden) return
    const speaking = this.chatter.update(
      dt, this.residents.speakers, this.rig.camera, interp.position, p.speed, s.camera === 'Free',
    )
    displaySpeech(this.speech, this.chatter, speaking)
    if (speaking && this.chatter.sequence !== this.lastCue) {
      this.lastCue = this.chatter.sequence
      if (s.audio) this.voices.play(this.chatter.line, this.chatter.voice)
    }
  }

  private sample() {
    const p = this.physics!,
      vTel = p.vehicleTelemetry(),
      eye = useGame.getState().camera === 'Free' ? this.rig.camera.position : p.position
    const active = this.career.assignment
    const ride = nearbyRide(p.position, active)
    const target = ride?.stops[active?.stage ?? 0]
    const close = !!target && atPlatform(p.position, target)
    const v = p.body.linvel()
    const speed = Math.hypot(v.x, v.y, v.z)
    const distance = target ? Math.hypot(p.position.x-target.x, p.position.z-target.z) : Infinity
    if (!ride || !active?.stage) this.calledStop = false
    if (ride && active?.stage === 1 && !this.calledStop && distance < 34 && !useGame.getState().panel &&
        useGame.getState().camera !== 'Free') {
      this.calledStop = true
      this.chatter.announce(this.paidTrips % 2 ? rideLines.stop : rideLines.here, ride.voice)
    }
    telemetry.publish({
      passenger: ride && distance <= 30 ? { ride, close, ready: close && speed <= STOP_SPEED } : undefined,
      nearby: nearbyStop(p.position)?.id ?? null,
      parked: this.parked(),
      progress: this.career.snapshot(),
      notice: this.career.message,
      vehicleX: p.position.x,
      vehicleZ: p.position.z,
      fps: this.monitor.fps,
      ms: this.monitor.ms,
      speed: vTel.speedKmh,
      reverse: vTel.gear === 'R' || vTel.speedMs < -0.3,
      gear: vTel.gear,
      rpm: vTel.rpm,
      redlineRpm: p.vehicle.currentSpec.redlineRpm,
      driveMode: vTel.driveMode,
      surface: vTel.surface,
      absActive: vTel.absActive,
      handbrake: vTel.handbrake,
      brakeTempC: vTel.brakeTempC,
      pitchDeg: vTel.pitchDeg,
      rollDeg: vTel.rollDeg,
      gradePercent: vTel.gradePercent,
      grip: vTel.averageGrip,
      wheels: vTel.wheels.map((w) => ({
        id: w.id,
        compressionRatio: w.suspension.compressionRatio,
        slip: w.tire.combinedUtilization,
        grounded: w.suspension.grounded,
        absActive: w.tire.absActive,
      })),
      x: eye.x,
      z: eye.z,
      altitude: DATUM_METRES + eye.y,
      heading: p.heading,
      viewHeading: this.rig.viewHeading,
      distance: p.distance,
      stream: p.stats(this.viewport.renderer.info.render.drawCalls),
      drawCalls: this.viewport.renderer.info.render.drawCalls,
      triangles: this.viewport.renderer.info.render.triangles,
    })
  }

  private frame(dt: number, alpha: number, wall: number) {
    this.render(dt, alpha, false)
    if (this.benchmark && this.benchmarkElapsed < 60) {
      const physics = this.physics!
      if (this.benchmarkFrames.length === 0) this.benchmarkStartDistance = physics.distance
      this.benchmarkElapsed += wall
      this.benchmarkFrames.push(wall * 1000)
      this.benchmarkTiles.add(
        `${Math.floor((physics.position.x + 2048) / 256)},${Math.floor((physics.position.z + 2048) / 256)}`,
      )
      const stats = physics.stats(this.viewport.renderer.info.render.drawCalls)
      this.benchmarkMaxTiles = Math.max(this.benchmarkMaxTiles, stats.activeTiles)
      this.benchmarkMaxCalls = Math.max(this.benchmarkMaxCalls, stats.drawCalls)
      this.benchmarkMaxMemory = Math.max(this.benchmarkMaxMemory, stats.memoryMB)
      if (this.benchmarkElapsed >= 60) this.finishBenchmark(physics.distance - this.benchmarkStartDistance)
    }
    if (this.monitor.sample(wall)) {
      this.sample()
      const vTel = this.physics!.vehicleTelemetry()
      this.sound.update(
        {
          speed: vTel.speedMs,
          rpm: vTel.rpm,
          throttle: vTel.throttle,
          slip: vTel.maxSlip,
          surface: vTel.surface,
          absActive: vTel.absActive,
        },
        useGame.getState().audio,
      )
    }
  }

  private finishBenchmark(distance: number) {
    const frames = [...this.benchmarkFrames].sort((a, b) => a - b),
      p95 = frames[Math.ceil(frames.length * 0.95) - 1] ?? 0,
      worst = frames.at(-1) ?? 0,
      averageFps = this.benchmarkFrames.length / this.benchmarkElapsed,
      stutters = this.benchmarkFrames.filter((value) => value > 50).length,
      output = document.getElementById('benchmark-results')
    if (!output) return
    output.textContent = [
      '60-second route benchmark complete',
      `Average ${averageFps.toFixed(1)} FPS · P95 ${p95.toFixed(1)} ms · worst ${worst.toFixed(1)} ms`,
      `Tiles crossed ${this.benchmarkTiles.size} · max active ${this.benchmarkMaxTiles} · peak draw calls ${this.benchmarkMaxCalls}`,
      `Estimated streamed resources ${this.benchmarkMaxMemory.toFixed(1)} MB · >50 ms frames ${stutters} · distance ${(distance / 1000).toFixed(2)} km`,
    ].join('\n')
    output.hidden = false
  }

  private refresh(snap: boolean) {
    if (snap) {
      this.contacts?.clear()
      this.chatter.reset()
      this.residents.clearTransition()
      this.calledStop = false
      this.voices.stop()
    }
    this.render(1 / 60, 1, snap)
    this.sample()
  }

  cycleDriveMode() {
    if (!this.physics) return
    const next = this.physics.cycleDriveMode()
    useGame.setState({ driveMode: next })
    this.sample()
  }

  recoverVehicle() {
    if (!this.physics) return
    this.career.resetMotion()
    this.physics.recoverVehicle()
    this.dust?.clear()
    this.refresh(true)
  }

  toggleHeadlights() {
    useGame.setState((s) => ({ headlights: !s.headlights }))
  }

  setVehiclePreset(presetId: VehiclePresetId) {
    if (!this.physics) return
    this.physics.setPreset(presetId)
    this.sample()
  }

  async toggleSound() {
    const request = ++this.soundRequest,
      enabled = !useGame.getState().audio
    try {
      const ctx = enabled ? await this.sound.enable() : undefined
      if (this.closed || request !== this.soundRequest) return
      if (ctx) {
        void this.voices.enable(
          ctx,
          voiceStatus => useGame.setState({ voiceStatus }),
          () => this.chatter.greetOnEnable(),
        )
      } else {
        this.voices.dispose()
      }
      useGame.setState({ audio: enabled })
      const vTel = this.physics?.vehicleTelemetry()
      this.sound.update(
        vTel
          ? {
              speed: vTel.speedMs,
              rpm: vTel.rpm,
              throttle: vTel.throttle,
              slip: vTel.maxSlip,
              surface: vTel.surface,
              absActive: vTel.absActive,
            }
          : 0,
        enabled && !useGame.getState().panel && !document.hidden,
      )
    } catch {
      useGame.setState({ panel: 'settings', saveMessage: 'Audio is unavailable in this browser.' })
    }
  }

  async checkpoint(action: 'save' | 'load') {
    if (!this.physics || useGame.getState().restoring) return
    useGame.setState({ restoring: true, saveMessage: '' })
    try {
      if (action === 'save') {
        await saveCheckpoint(this.physics.snapshot(), this.career.snapshot())
        useGame.setState({ saveMessage: 'Checkpoint saved on this device.' })
      } else {
        const save = await readCheckpoint()
        if (this.closed) return
        if (save) {
          await this.physics.restoreCheckpoint(save.pose)
          if (this.closed) return
          this.career.restore(save.progress)
          useGame.setState({
            camera: 'Follow',
            guide: null,
            driveMode: this.physics.driveMode,
            vehiclePreset: this.physics.presetId,
            panel: null,
          })
          this.dust?.clear()
          this.refresh(true)
        } else useGame.setState({ saveMessage: 'No checkpoint saved on this device.' })
      }
    } catch {
      useGame.setState({ saveMessage: 'Checkpoint storage is unavailable or the save is invalid.' })
    } finally {
      useGame.setState({ restoring: false })
    }
  }

  returnToRoad() {
    if (!this.physics || useGame.getState().restoring) return
    this.career.resetMotion()
    const active = this.career.assignment
    if (active && jobFor(active.id)?.kind === 'Passenger') this.career.command('cancel')
    this.physics.resetToSpawn()
    this.dust?.clear()
    useGame.setState({ camera: 'Follow', panel: null })
    this.refresh(true)
  }

  private releaseScene() {
    this.dust?.dispose()
    this.rover?.dispose()
    this.physics?.dispose()
    this.viewport.dispose()
  }

  dispose() {
    if (this.closed) return
    this.closed = true
    this.unsubscribe?.()
    document.removeEventListener('visibilitychange', this.syncLoop)
    this.loop.stop()
    this.controls.dispose()
    this.voices.dispose()
    this.sound.dispose()
    if (!this.initializing) this.releaseScene()
    useGame.setState({ ready: false })
  }
}

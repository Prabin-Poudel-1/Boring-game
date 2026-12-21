import { Vector3 } from 'three'
import { Viewport } from './renderer/Viewport'
import { TestWorld, BODY_CLEARANCE } from './physics/TestWorld'
import { Controls } from './input/Controls'
import { CameraRig } from './camera/CameraRig'
import { FrameMonitor } from './performance/FrameMonitor'
import { GameLoop } from './GameLoop'
import { loadTestRover, type RoverVisual } from '../gameplay/vehicles/testRover'
import { DATUM_METRES } from '../config/simulation'
import { telemetry, useGame } from '../state/game'
import { Soundscape } from '../systems/audio/Soundscape'
import { readCheckpoint, saveCheckpoint } from '../systems/persistence/checkpoint'

export class Simulation {
  private viewport: Viewport
  private physics?: TestWorld
  private rover?: RoverVisual
  private controls: Controls
  private rig = new CameraRig()
  private monitor = new FrameMonitor()
  private sound = new Soundscape()
  private position = new Vector3()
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
  constructor(canvas: HTMLCanvasElement) {
    this.viewport = new Viewport(canvas)
    this.controls = new Controls(canvas, () => this.returnToRoad())
    this.loop = new GameLoop(
      () => this.step(),
      (dt, alpha, wall) => this.frame(dt, alpha, wall),
    )
  }
  async init() {
    this.initializing = true
    try {
      const backend = await this.viewport.init(this.rig.camera)
      if (this.closed) return
      this.physics = await TestWorld.create(this.viewport.scene)
      if (this.closed) return
      await this.physics.waitForSpawnTile()
      if (this.closed) return
      this.rover = await loadTestRover()
      this.viewport.scene.add(this.rover.root)
      if (this.closed) return
      useGame.setState({ backend, ready: true, error: '' })
      this.refresh(true)
      this.unsubscribe = useGame.subscribe((s, p) => {
        if (s.panel !== p.panel) this.syncLoop()
        if (s.quality !== p.quality) this.refresh(false)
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
    this.monitor.reset()
    if (useGame.getState().panel || document.hidden) {
      this.loop.stop()
      this.sound.update(0, false)
    } else {
      this.loop.start()
    }
  }
  private step() {
    const free = useGame.getState().camera === 'Free'
    this.physics?.setFreeCamera(free)
    this.physics?.step(
      free
        ? undefined
        : this.benchmark && this.benchmarkElapsed < 60
          ? { forward: 1, steer: 0, boost: true, brake: false }
          : this.controls,
    )
  }
  private render(dt: number, alpha: number, snap: boolean) {
    const p = this.physics!,
      s = useGame.getState()
    this.position.lerpVectors(p.previous, p.position, alpha)
    const angle = p.previousHeading + (p.heading - p.previousHeading) * alpha
    this.rover!.root.position.copy(this.position)
    this.rover!.root.position.y -= BODY_CLEARANCE
    const pitch = p.previousPitch + (p.pitch - p.previousPitch) * alpha
    this.rover!.root.rotation.set(pitch, -angle, p.roll, 'YXZ')
    this.rig.update(dt, s.camera, this.position, angle, this.controls, p, snap)
    this.viewport.resolution(this.monitor.pixelRatio(s.quality))
    this.viewport.draw(
      this.rig.camera,
      s.camera === 'Follow' ? this.position : this.rig.camera.position,
    )
    p.updateExploration(
      s.camera === 'Free' ? this.rig.camera.position.x : p.position.x,
      s.camera === 'Free' ? this.rig.camera.position.z : p.position.z,
      dt,
    )
  }
  private sample() {
    const p = this.physics!,
      eye = useGame.getState().camera === 'Free' ? this.rig.camera.position : p.position
    telemetry.publish({
      fps: this.monitor.fps,
      ms: this.monitor.ms,
      speed: Math.abs(p.speed) * 3.6,
      reverse: p.speed < -0.3,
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
      this.sound.update(this.physics!.speed, useGame.getState().audio)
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
    this.render(1 / 60, 1, snap)
    this.sample()
  }
  async toggleSound() {
    const request = ++this.soundRequest,
      enabled = !useGame.getState().audio
    try {
      if (enabled) await this.sound.enable()
      if (this.closed || request !== this.soundRequest) return
      useGame.setState({ audio: enabled })
      this.sound.update(
        this.physics?.speed ?? 0,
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
        await saveCheckpoint(this.physics.snapshot())
        useGame.setState({ saveMessage: 'Checkpoint saved on this device.' })
      } else {
        const pose = await readCheckpoint()
        if (this.closed) return
        if (pose) {
          this.physics.restore(pose)
          this.refresh(true)
          useGame.setState({ panel: null })
        } else useGame.setState({ saveMessage: 'No checkpoint saved on this device.' })
      }
    } catch {
      useGame.setState({ saveMessage: 'Checkpoint storage is unavailable or the save is invalid.' })
    } finally {
      useGame.setState({ restoring: false })
    }
  }
  returnToRoad() {
    if (!this.physics) return
    this.physics.resetToSpawn()
    useGame.setState({ camera: 'Follow', panel: null })
    this.refresh(true)
  }
  private releaseScene() {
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
    this.sound.dispose()
    if (!this.initializing) this.releaseScene()
    useGame.setState({ ready: false })
  }
}

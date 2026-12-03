import { Group, Vector3 } from 'three'
import { Viewport } from './renderer/Viewport'
import { TestWorld, BODY_CLEARANCE } from './physics/TestWorld'
import { Controls } from './input/Controls'
import { CameraRig } from './camera/CameraRig'
import { FrameMonitor } from './performance/FrameMonitor'
import { GameLoop } from './GameLoop'
import { createLandscape } from '../world/landscape'
import { loadTestRover } from '../gameplay/vehicles/testRover'
import { DATUM_METRES } from '../config/simulation'
import { telemetry, useGame } from '../state/game'
import { Soundscape } from '../systems/audio/Soundscape'
import { readCheckpoint, saveCheckpoint } from '../systems/persistence/checkpoint'

export class Simulation {
  private viewport: Viewport
  private physics?: TestWorld
  private rover?: Group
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
  constructor(canvas: HTMLCanvasElement) {
    this.viewport = new Viewport(canvas)
    this.controls = new Controls(canvas)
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
      this.physics = await TestWorld.create()
      if (this.closed) return
      createLandscape(this.viewport.scene)
      this.rover = await loadTestRover()
      this.viewport.scene.add(this.rover)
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
    this.physics?.step(useGame.getState().camera === 'Follow' ? this.controls : undefined)
  }
  private render(dt: number, alpha: number, snap: boolean) {
    const p = this.physics!,
      s = useGame.getState()
    this.position.lerpVectors(p.previous, p.position, alpha)
    const angle = p.previousHeading + (p.heading - p.previousHeading) * alpha
    this.rover!.position.copy(this.position)
    this.rover!.position.y -= BODY_CLEARANCE
    this.rover!.rotation.y = -angle
    this.rig.update(dt, s.camera, this.position, angle, this.controls, p, snap)
    this.viewport.resolution(this.monitor.pixelRatio(s.quality))
    this.viewport.draw(
      this.rig.camera,
      s.camera === 'Follow' ? this.position : this.rig.camera.position,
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
    })
  }
  private frame(dt: number, alpha: number, wall: number) {
    this.render(dt, alpha, false)
    if (this.monitor.sample(wall)) {
      this.sample()
      this.sound.update(this.physics!.speed, useGame.getState().audio)
    }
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
    this.physics.restore(this.physics.spawn())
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

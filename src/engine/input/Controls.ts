import { TouchDrive } from './TouchDrive'
import { switchCamera, togglePanel, useGame } from '../../state/game'

const motionKeys = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'KeyB',
])

export interface ControlCallbacks {
  onReturnToRoad: () => void
  onCycleDriveMode?: () => void
  onRecoverVehicle?: () => void
  onInteract?: () => void
  onPassenger?: () => void
  onToggleLights?: () => void
}

export class Controls {
  readonly pressed = new Set<string>()
  orbitX = 0
  orbitY = 0
  zoom = 0
  private readonly lifetime = new AbortController()
  readonly touch = new TouchDrive()
  private readonly pointers = new Map<number, { x: number; y: number }>()
  private readonly callbacks: ControlCallbacks

  constructor(canvas: HTMLCanvasElement, onReturnToRoad: (() => void) | ControlCallbacks) {
    this.callbacks =
      typeof onReturnToRoad === 'function' ? { onReturnToRoad } : onReturnToRoad
    const signal = this.lifetime.signal
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || !useGame.getState().ready || useGame.getState().restoring) return
        const panel = useGame.getState().panel
        if (event.code === 'Escape') {
          event.preventDefault()
          if (!event.repeat) panel ? useGame.setState({ panel: null }) : togglePanel('pause')
          return
        }
        if (event.code === 'KeyK' && (!panel || panel === 'repair')) {
          if (!event.repeat) togglePanel('repair')
          return
        }
        if (event.code === 'KeyJ' && (!panel || panel === 'jobs')) {
          if (!event.repeat) togglePanel('jobs')
          return
        }
        if (event.code === 'KeyM' && (!panel || panel === 'map')) {
          if (!event.repeat) togglePanel('map')
          return
        }
        if (panel || (event.code === 'Space' && event.target instanceof HTMLButtonElement)) return
        if (event.code === 'KeyR' && !event.repeat) {
          event.preventDefault()
          this.callbacks.onReturnToRoad()
          return
        }
        if (motionKeys.has(event.code)) {
          event.preventDefault()
          this.pressed.add(event.code)
        }
        if (event.repeat) return
        if (event.code === 'KeyF') this.callbacks.onPassenger?.()
        if (event.code === 'KeyE') this.callbacks.onInteract?.()
        if (event.code === 'KeyC') switchCamera()
        if (event.code === 'KeyH') useGame.setState((s) => ({ diagnostics: !s.diagnostics }))
        if (event.code === 'KeyG') this.callbacks.onCycleDriveMode?.()
        if (event.code === 'KeyV') this.callbacks.onRecoverVehicle?.()
        if (event.code === 'KeyL') this.callbacks.onToggleLights?.()
      },
      { signal },
    )
    window.addEventListener('keyup', (e) => this.pressed.delete(e.code), { signal })
    window.addEventListener('blur', () => this.clear(), { signal })
    window.addEventListener('resize', () => this.clear(), { signal })
    canvas.addEventListener('pointerdown', e => {
      if (useGame.getState().panel || e.button !== 0 || this.pointers.size === 2) return
      canvas.focus({ preventScroll: true })
      canvas.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }, { signal })
    canvas.addEventListener('pointermove', e => {
      const point = this.pointers.get(e.pointerId)
      if (!point) return
      if (this.pointers.size === 2) {
        for (const other of this.pointers.values()) {
          if (other === point) continue
          const before = Math.hypot(point.x - other.x, point.y - other.y)
          const after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
          this.zoom += (before - after) / 28
        }
      } else {
        this.orbitX += e.clientX - point.x
        this.orbitY += e.clientY - point.y
      }
      point.x = e.clientX
      point.y = e.clientY
    }, { signal })
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      canvas.addEventListener(event, e => this.pointers.delete(e.pointerId), { signal })
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (useGame.getState().panel) return
        e.preventDefault()
        this.zoom += Math.sign(e.deltaY)
      },
      { passive: false, signal },
    )
  }
  get forward() {
    return Number(this.has('KeyW', 'ArrowUp') || this.touch.held('gas')) -
      Number(this.has('KeyS', 'ArrowDown') || this.touch.held('reverse'))
  }
  get steer() {
    return this.touch.steering ||
      Number(this.has('KeyD', 'ArrowRight')) - Number(this.has('KeyA', 'ArrowLeft'))
  }
  get boost() {
    return this.touch.boosted || this.has('ShiftLeft', 'ShiftRight')
  }
  get brake() {
    return this.touch.held('brake') || this.pressed.has('Space')
  }
  get handbrake() {
    return this.touch.held('handbrake') || this.pressed.has('KeyB')
  }
  private has(a: string, b: string) {
    return this.pressed.has(a) || this.pressed.has(b)
  }
  clear() {
    this.pressed.clear()
    this.pointers.clear()
    this.touch.clear()
    this.orbitX = this.orbitY = this.zoom = 0
  }
  dispose() {
    this.clear()
    this.lifetime.abort()
  }
}

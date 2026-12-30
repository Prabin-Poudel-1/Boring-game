import type { PointerEvent } from 'react'
import type { Simulation } from '../engine/Simulation'
import type { Pad } from '../engine/input/TouchDrive'
import { CAMERA_LABELS, switchCamera, togglePanel, useGame } from '../state/game'
import { Icon } from './Icon'

export const gestures = [
  ['Slide left / right', 'Steer'],
  ['Hold gas', 'Accelerate'],
  ['Slide gas up', 'Boost'],
  ['Hold R', 'Reverse'],
  ['Hold P', 'Handbrake'],
  ['Drag landscape', 'Look around'],
  ['Pinch', 'Zoom'],
  ['Speaker icon', 'Nepali voices and audio'],
  ['Camera icon', 'Switch camera'],
  ['Circular arrow', 'Right rover'],
  ['Tap fare', 'Pick up or drop off'],
  ['Pause → Vehicle repair', 'Check condition and fix damage'],
  ['Tap job title', 'Jobs and service'],
  ['Tap stop name', 'Play when parked'],
]

type Contact = PointerEvent<HTMLButtonElement>

function Arrow({ angle }: { angle: number }) {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 16L12 8L20 16" transform={'rotate(' + angle + ' 12 12)'} />
  </svg>
}

export function TouchControls({ engine }: { engine: Simulation }) {
  const audio = useGame(s => s.audio)
  const camera = useGame(s => s.camera)
  const restoring = useGame(s => s.restoring)
  const free = camera === 'Free'
  const { touch } = engine
  const release = (e: Contact) => touch.up(e.pointerId)
  function bind(pad: Pad) {
    return {
      'data-pad': pad,
      onPointerDown(e: Contact) {
        if (useGame.getState().panel || restoring || e.button !== 0) return
        e.preventDefault()
        touch.down(e.pointerId, pad, e.currentTarget, e.clientX, e.clientY)
      },
      onPointerMove: (e: Contact) => touch.move(e.pointerId, e.clientX, e.clientY),
      onPointerCancel: release,
      onPointerUp: release,
      onLostPointerCapture: release,
    }
  }
  return <div className="touch-drive" onContextMenu={e => e.preventDefault()} hidden={restoring}>
    <div className="quick-tools">
      <button aria-label="Map and stops" onClick={() => togglePanel('map')}><Icon name="map" /></button>
      <button aria-label={'Switch camera · ' + CAMERA_LABELS[camera]} onClick={switchCamera}><Icon name="camera" /></button>
      <button aria-label="Recover vehicle" onClick={() => engine.recoverVehicle()}><Icon name="reset" /></button>
      <button aria-label="Pause" onClick={() => togglePanel('pause')}><Icon name="pause" /></button>
    </div>
    <button className="touch-sound" aria-label={audio ? 'Mute audio' : 'Enable audio'}
      aria-pressed={audio} onClick={() => void engine.toggleSound()}>
      <Icon name={audio ? 'audio' : 'mute'} />
    </button>
    <button {...bind('steer')} aria-label={free ? 'Strafe' : 'Steer'}>
      <Arrow angle={-90} /><i /><Arrow angle={90} />
    </button>
    <div className="pedals">
      <button {...bind('handbrake')} aria-label="Handbrake" hidden={free}>Ⓟ</button>
      <button {...bind('reverse')} aria-label="Reverse">{free ? 'Back' : 'R'}</button>
      <button {...bind('brake')} aria-label="Brake">{free ? 'Stop' : 'Brake'}</button>
      <button {...bind('gas')} aria-label="Accelerate"><Arrow angle={0} /><span>{free ? 'Move' : 'Gas'}</span></button>
    </div>
  </div>
}

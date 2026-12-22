import { useEffect, useRef } from 'react'
import { useGame, type Quality } from '../state/game'
import type { DriveMode, VehiclePresetId } from '../engine/vehicle/types'
import { Icon } from './Icon'
import type { Simulation } from '../engine/Simulation'
import { RouteMap } from './RouteMap'
import { Dispatch } from './Dispatch'

const bindings = [
  ['J', 'Jobs and roadside service'],
  ['W / ↑', 'Move forward'],
  ['S / ↓', 'Reverse or move back'],
  ['A D / ← →', 'Steer or strafe'],
  ['SHIFT', 'Accelerate'],
  ['SPACE', 'Service brake (ABS)'],
  ['B', 'Handbrake (rear lock)'],
  ['G', 'Cycle 2WD / 4WD / 4L'],
  ['L', 'Toggle headlights'],
  ['V', 'Recover upright'],
  ['DRAG', 'Rotate camera'],
  ['SCROLL', 'Zoom'],
  ['C', 'Cycle camera (Chase/Vista/Hood/Wheel/Free)'],
  ['R', 'Return to road start'],
  ['H', 'Toggle diagnostics'],
  ['M', 'Open the world map'],
  ['ESC', 'Pause or resume'],
]
export function Menu({ engine }: { engine: Simulation | null }) {
  const s = useGame(),
    dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (d && s.panel && !d.open) d.showModal()
    if (d && !s.panel && d.open) {
      d.close()
      document.getElementById('world-view')?.focus({ preventScroll: true })
    }
  }, [s.panel])
  function close() {
    useGame.setState({ panel: null, saveMessage: '' })
  }
  return (
    <dialog
      ref={dialog}
      className={'menu ' + (s.panel === 'map' ? 'map-dialog' : s.panel === 'jobs' ? 'jobs-dialog' : '')}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-labelledby="menu-title"
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <section>
        <div className="menu-heading">
          <div>
            <div className="eyebrow">
              <i /> PROJECT HIMALAYA
            </div>
            <h2 id="menu-title">
              {s.panel === 'controls'
                ? 'Controls'
                : s.panel === 'settings'
                  ? 'Settings'
                  : s.panel === 'map'
                    ? 'Kali Gandaki Region'
                    : s.panel === 'jobs' ? 'Jobs & service' : 'Simulation paused'}
            </h2>
          </div>
          <button onClick={close} className="icon-btn" aria-label="Close menu">
            <Icon name="close" />
          </button>
        </div>
        {s.panel === 'jobs' && <Dispatch engine={engine} />}
        {s.panel === 'map' && (
          <div className="map-body">
            <RouteMap full />
            <p>
              Baglung Bazaar · Kagbeni Ridge · Marpha Ridge <kbd>M</kbd>
            </p>
          </div>
        )}
        {s.panel === 'pause' && (
          <div className="menu-body">
            <button className="main-action" onClick={close}>
              <Icon name="play" />
              Resume driving
            </button>
            <button className="return-road" style={{ marginTop: 12 }} onClick={() => useGame.setState({ panel: 'jobs', saveMessage: '' })}>
              <Icon name="layers" /> Jobs &amp; roadside service <kbd>J</kbd>
            </button>
            <div className="menu-grid">
              <button onClick={() => useGame.setState({ panel: 'settings', saveMessage: '' })}>
                <Icon name="sliders" />
                Settings
              </button>
              <button onClick={() => useGame.setState({ panel: 'controls', saveMessage: '' })}>
                <Icon name="keyboard" />
                Controls
              </button>
              <button disabled={s.restoring} onClick={() => void engine?.checkpoint('save')}>
                <Icon name="save" />
                Save checkpoint
              </button>
              <button disabled={s.restoring} onClick={() => void engine?.checkpoint('load')}>
                <Icon name="map" />
                Load checkpoint
              </button>
            </div>
            <button className="return-road" onClick={() => engine?.returnToRoad()}>
              <Icon name="reset" size={16} />
              Return to road start
            </button>
          </div>
        )}
        {s.panel === 'settings' && (
          <div className="menu-body">
            <label className="setting-label" htmlFor="quality">
              Graphics quality
            </label>
            <select
              id="quality"
              value={s.quality}
              onChange={(e) => useGame.setState({ quality: e.target.value as Quality })}
            >
              {['Adaptive', 'High', 'Balanced', 'Low'].map((q) => (
                <option key={q}>{q}</option>
              ))}
            </select>
            <p className="desc">
              {s.quality === 'Adaptive'
                ? 'Resolution adjusts to the measured frame time.'
                : 'Rendering uses the selected pixel density.'}
            </p>
            <label className="setting-label" htmlFor="vehicle-preset">
              Vehicle setup
            </label>
            <select
              id="vehicle-preset"
              value={s.vehiclePreset}
              onChange={(e) =>
                useGame.setState({ vehiclePreset: e.target.value as VehiclePresetId })
              }
            >
              <option value="utility">Trail Scout (Balanced 4x4)</option>
              <option value="expedition">Mustang Hauler (Long-travel)</option>
              <option value="rally">Annapurna Rally (Stiff gravel)</option>
            </select>
            <p className="desc">Changes suspension springs, damping, gear ratios, and steering.</p>
            <label className="setting-label" htmlFor="drive-mode">
              Drivetrain mode
            </label>
            <select
              id="drive-mode"
              value={s.driveMode}
              onChange={(e) => useGame.setState({ driveMode: e.target.value as DriveMode })}
            >
              <option value="2WD">2WD (Rear-wheel drive)</option>
              <option value="4WD">4WD (All-wheel traction)</option>
              <option value="4L">4L (Low-range crawler)</option>
            </select>
            <div className="setting-row">
              Headlights (L)
              <button
                role="switch"
                aria-label="Headlights"
                aria-checked={s.headlights}
                className={'toggle ' + (s.headlights ? 'on' : '')}
                onClick={() => useGame.setState({ headlights: !s.headlights })}
              >
                <i />
              </button>
            </div>
            <div className="setting-row">
              Developer diagnostics
              <button
                role="switch"
                aria-label="Developer diagnostics"
                aria-checked={s.diagnostics}
                className={'toggle ' + (s.diagnostics ? 'on' : '')}
                onClick={() => useGame.setState({ diagnostics: !s.diagnostics })}
              >
                <i />
              </button>
            </div>
            <div className="setting-row">
              Ambient and engine audio
              <button
                role="switch"
                aria-label="Ambient and engine audio"
                aria-checked={s.audio}
                className={'toggle ' + (s.audio ? 'on' : '')}
                onClick={() => void engine?.toggleSound()}
              >
                <i />
              </button>
            </div>
            <button className="main-action" onClick={close}>
              Resume simulation
            </button>
          </div>
        )}
        {s.panel === 'controls' && (
          <div className="menu-body">
            <div className="binding-list">
              {bindings.map(([key, text]) => (
                <div key={key}>
                  <span>{text}</span>
                  <kbd>{key}</kbd>
                </div>
              ))}
            </div>
            <button className="main-action" onClick={close}>
              Back to simulation
            </button>
          </div>
        )}
        {s.saveMessage && (
          <p role="status" className="save-msg">
            {s.saveMessage}
          </p>
        )}
      </section>
    </dialog>
  )
}

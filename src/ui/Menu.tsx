import { touchDevice } from '../config/device'
import { gestures } from './TouchControls'
import { useEffect, useRef } from 'react'
import { useGame, type Quality } from '../state/game'
import type { DriveMode, VehiclePresetId } from '../engine/vehicle/types'
import { Icon } from './Icon'
import type { Simulation } from '../engine/Simulation'
import { TrailMap } from './TrailMap'
import { Activity } from './Activity'
import { activities, stops } from '../gameplay/activities/stops'
import { Repair } from './Repair'
import { Dispatch } from './Dispatch'

const bindings = [
  ['F', 'Pick up or drop off a passenger'],
  ['E', 'Play at a nearby stop while parked'],
  ['K', 'Vehicle repair'],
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
  ['R', 'Return to start and cancel passenger fare'],
  ['H', 'Toggle diagnostics'],
  ['M', 'Open the world map'],
  ['ESC', 'Pause or resume'],
]
export function Menu({ engine }: { engine: Simulation | null }) {
  const s = useGame(),
    dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (d && s.panel) {
      if (!d.open) d.showModal()
      d.scrollTop = 0
    }
    if (d && !s.panel && d.open) {
      d.close()
      document.getElementById('world-view')?.focus({ preventScroll: true })
    }
  }, [s.panel])
  const site = stops.find(stop => stop.id === s.activity)
  const headings = {
    activity: site && activities[site.kind],
    controls: 'Controls',
    settings: 'Settings',
    map: 'Kali Gandaki Region',
    jobs: 'Jobs & service',
    repair: 'Vehicle repair',
    pause: 'Simulation paused',
  }
  function close() {
    if (s.restoring) return
    useGame.setState({ panel: null, saveMessage: '' })
  }
  return (
    <dialog
      ref={dialog}
      className={'menu ' + (s.panel ? s.panel + '-dialog' : '')}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-labelledby="menu-title"
      onClick={(e) => {
        // Releasing a pedal over the backdrop must not resume the game.
        if (!touchDevice && e.target === dialog.current) close()
      }}
    >
      <section>
        <div className="menu-heading">
          <div>
            <div className="eyebrow">
              <i /> PROJECT HIMALAYA
            </div>
            <h2 id="menu-title">{s.panel && headings[s.panel]}</h2>
          </div>
          <button disabled={s.restoring} onClick={close} className="icon-btn" aria-label="Close menu">
            <Icon name="close" />
          </button>
        </div>
        {s.panel === 'repair' && <Repair engine={engine} />}
        {s.panel === 'jobs' && <Dispatch engine={engine} />}
        {s.panel === 'map' && <TrailMap engine={engine} />}
        {s.panel === 'activity' && site && <Activity key={site.id} site={site} engine={engine} />}
        {s.panel === 'pause' && (
          <div className="menu-body">
            <button className="main-action" onClick={close}>
              <Icon name="play" />
              Resume driving
            </button>
            <button className="return-road" style={{ marginTop: 12 }} onClick={() => useGame.setState({ panel: 'jobs', saveMessage: '' })}>
              <Icon name="layers" /> Jobs &amp; roadside service <kbd>J</kbd>
            </button>
            <button className="return-road" style={{ marginTop: 8 }} disabled={s.restoring} onClick={() => useGame.setState({ panel: 'map', saveMessage: '' })}>
              <Icon name="map" /> Trail stops &amp; fast travel <kbd>M</kbd>
            </button>
            <button className="return-road" style={{ marginTop: 8 }} onClick={() => useGame.setState({ panel: 'repair' })}>
              <Icon name="wrench" /> Vehicle repair <kbd>K</kbd>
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
              Nepali voices and game audio
              <button
                role="switch"
                aria-label="Nepali voices and game audio"
                aria-checked={s.audio}
                className={'toggle ' + (s.audio ? 'on' : '')}
                onClick={() => void engine?.toggleSound()}
              >
                <i />
              </button>
            </div>
            {s.audio && s.voiceStatus && <p className="desc" role="status">{s.voiceStatus}</p>}
            <button className="main-action" onClick={close}>
              Resume simulation
            </button>
          </div>
        )}
        {s.panel === 'controls' && (
          <div className="menu-body">
            <div className="binding-list">
              {(touchDevice ? gestures : bindings).map(([key, text]) => (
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

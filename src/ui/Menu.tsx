import { useEffect, useRef } from 'react'
import { useGame, type Quality } from '../state/game'
import { Icon } from './Icon'
import type { Simulation } from '../engine/Simulation'
import { RouteMap } from './RouteMap'
const bindings = [
  ['W / ↑', 'Move forward'],
  ['S / ↓', 'Reverse or move back'],
  ['A D / ← →', 'Steer or strafe'],
  ['SHIFT', 'Accelerate'],
  ['SPACE', 'Brake'],
  ['DRAG', 'Rotate camera'],
  ['SCROLL', 'Zoom'],
  ['C', 'Switch camera'],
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
    if (d && !s.panel && d.open) d.close()
  }, [s.panel])
  function close() {
    useGame.setState({ panel: null, saveMessage: '' })
  }
  return (
    <dialog
      ref={dialog}
      className={'menu ' + (s.panel === 'map' ? 'map-dialog' : '')}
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
                    : 'Simulation paused'}
            </h2>
          </div>
          <button onClick={close} className="icon-btn" aria-label="Close menu">
            <Icon name="close" />
          </button>
        </div>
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

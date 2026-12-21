import { useEffect, useRef } from 'react'
import { telemetry, useGame, switchCamera, togglePanel } from '../state/game'
import { RouteMap } from './RouteMap'
import { Icon } from './Icon'
import { nearestRoad, settlements } from '../world/region'

export function Masthead({ sound }: { sound: () => void }) {
  const audio = useGame((s) => s.audio),
    ready = useGame((s) => s.ready)
  return (
    <header className="masthead">
      <div className="brand">
        <svg width="48" height="40" viewBox="0 0 54 44" aria-hidden="true">
          <path fill="#eabb68" d="M1 35 16 12l7 10L33 5l20 30H42L33 21l-9 15h-9l4-7-3-5-8 11Z" />
          <path fill="#fff1cd" d="m33 5 7 10-5-2-2 3-3-3-5 5Z" />
        </svg>
        <div>
          <strong>PROJECT HIMALAYA</strong>
          <small>DRIVING SIMULATOR</small>
        </div>
      </div>
      <div className="build-mark">
        <span className="chipdot" />
        VEHICLE SIM <b>/</b> PHASE 03
      </div>
      <nav aria-label="Simulation controls">
        <button
          disabled={!ready}
          className="icon-btn"
          title="World map (M)"
          aria-label="World map"
          onClick={() => togglePanel('map')}
        >
          <Icon name="map" />
        </button>
        <button
          disabled={!ready}
          className="icon-btn"
          title={audio ? 'Mute audio' : 'Enable audio'}
          aria-label={audio ? 'Mute audio' : 'Enable audio'}
          onClick={sound}
        >
          <Icon name={audio ? 'audio' : 'mute'} />
        </button>
        <button
          disabled={!ready}
          className="icon-btn"
          title="Graphics settings"
          aria-label="Graphics settings"
          onClick={() => togglePanel('settings')}
        >
          <Icon name="sliders" />
        </button>
        <span className="nav-rule" />
        <button disabled={!ready} className="pause-btn" onClick={() => togglePanel('pause')}>
          <Icon name="pause" size={14} />
          Pause
        </button>
      </nav>
    </header>
  )
}
export function Hud() {
  const hud = useRef<HTMLDivElement>(null)
  const diagnostics = useGame((s) => s.diagnostics),
    backend = useGame((s) => s.backend),
    camera = useGame((s) => s.camera)
  useEffect(() => {
    const item = (id: string) => hud.current!.querySelector<HTMLElement>(`[data-read="${id}"]`)!
    const [
      fps,
      ms,
      speed,
      gear,
      alt,
      trip,
      heading,
      bars,
      tape,
      tiles,
      calls,
      triangles,
      vegetation,
      colliders,
      generation,
      memory,
      location,
      road,
    ] = [
      'fps',
      'ms',
      'speed',
      'gear',
      'alt',
      'trip',
      'heading',
      'bars',
      'tape',
      'tiles',
      'calls',
      'triangles',
      'vegetation',
      'colliders',
      'generation',
      'memory',
      'location',
      'road',
    ].map(item)
    return telemetry.subscribe((s) => {
      fps.textContent = s.fps > 0 ? String(Math.round(s.fps)) : '—'
      ms.textContent = s.ms > 0 ? s.ms.toFixed(1) : '—'
      speed.textContent = String(Math.round(s.speed)).padStart(2, '0')
      gear.textContent = s.reverse ? 'R' : s.speed > 0.9 ? 'D' : 'N'
      alt.textContent = Math.round(s.altitude).toLocaleString('en-US')
      trip.textContent = (s.distance / 1000).toFixed(2)
      const deg = ((((s.viewHeading * 180) / Math.PI) % 360) + 360) % 360
      heading.textContent = String(Math.round(deg) % 360).padStart(3, '0') + '°'
      const signed = deg > 180 ? deg - 360 : deg
      tape.style.transform = `translateX(${-signed * 2.4}px)`
      bars.style.setProperty('--fill', Math.min(100, Math.max(4, (s.speed / 88) * 100)) + '%')
      tiles.textContent = String(s.stream.activeTiles)
      calls.textContent = String(s.drawCalls)
      triangles.textContent = s.triangles.toLocaleString('en-US')
      vegetation.textContent = s.stream.vegetation.toLocaleString('en-US')
      colliders.textContent = String(s.stream.colliders)
      generation.textContent = s.stream.generatedMs.toFixed(1)
      memory.textContent = s.stream.memoryMB.toFixed(1)
      location.textContent = settlements.reduce(
        (a, b) => (Math.hypot(s.x - b.x, s.z - b.z) < Math.hypot(s.x - a.x, s.z - a.z) ? b : a),
        settlements[0],
      ).name
      road.textContent = nearestRoad(s.x, s.z, 200)?.road.name ?? 'Open terrain'
    })
  }, [])
  const labels = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']
  return (
    <div className="hud" ref={hud}>
      <output id="benchmark-results" className="benchmark-results" hidden aria-live="polite" />
      <div className="route-title">
        <div className="eyebrow">
          <i /> WESTERN NEPAL · OPEN WORLD
        </div>
        <h1 data-read="location">Baglung Bazaar</h1>
        <div className="locality">
          <Icon name="pin" size={13} /> Annapurna foothills <span>/</span>{' '}
          <span data-read="road">Seti River Viewpoint</span>
        </div>
      </div>
      <div className="compass" aria-label="Camera bearing">
        <div className="compass-window">
          <div className="tape" data-read="tape">
            {Array.from({ length: 33 }, (_, i) => {
              const k = i - 16
              return (
                <span key={k} style={{ left: k * 54 }}>
                  {k % 2 === 0 ? labels[(((k / 2 + 4) % 8) + 8) % 8] : '·'}
                </span>
              )
            })}
          </div>
        </div>
        <i />
        <strong data-read="heading">000°</strong>
      </div>
      <div className="diag glass" hidden={!diagnostics}>
        <div className="card-cap">
          <span>
            <Icon name="pulse" size={14} /> DIAGNOSTICS
          </span>
          <i className="live-dot" />
        </div>
        <dl>
          <div>
            <dt>Frame rate</dt>
            <dd>
              <b data-read="fps">—</b> <small>FPS</small>
            </dd>
          </div>
          <div>
            <dt>Frame time</dt>
            <dd>
              <b data-read="ms">—</b> <small>ms</small>
            </dd>
          </div>
          <div>
            <dt>Renderer</dt>
            <dd className="backend">{backend}</dd>
          </div>
          <div>
            <dt>Active tiles</dt>
            <dd>
              <b data-read="tiles">0</b>
              <small> / 81</small>
            </dd>
          </div>
          <div>
            <dt>Draw calls</dt>
            <dd data-read="calls">0</dd>
          </div>
          <div>
            <dt>Triangles</dt>
            <dd data-read="triangles">0</dd>
          </div>
          <div>
            <dt>Vegetation</dt>
            <dd data-read="vegetation">0</dd>
          </div>
          <div>
            <dt>Colliders</dt>
            <dd data-read="colliders">0</dd>
          </div>
          <div>
            <dt>Tile build avg.</dt>
            <dd>
              <b data-read="generation">0</b>
              <small> ms</small>
            </dd>
          </div>
          <div>
            <dt>Tile memory</dt>
            <dd>
              <b data-read="memory">0</b>
              <small> MB</small>
            </dd>
          </div>
        </dl>
      </div>
      <div className="navigation glass">
        <div className="card-cap">
          <span>
            <Icon name="map" size={14} /> REGION MAP
          </span>
          <em>N ↑</em>
        </div>
        <div className="map-wrap">
          <RouteMap />
        </div>
        <div className="map-bottom">
          <Icon name="peak" size={15} />
          <span>ELEV.</span>
          <b>
            <span data-read="alt">2,860</span> m
          </b>
        </div>
      </div>
      <div className="instruments glass">
        <div className="card-cap">
          <span>
            <Icon name="gauge" size={15} /> TELEMETRY
          </span>
          <strong className="gear" title="Drive direction" data-read="gear">
            N
          </strong>
        </div>
        <div className="speed">
          <b data-read="speed">00</b>
          <span>KM/H</span>
        </div>
        <div className="meter" data-read="bars">
          <i />
        </div>
        <div className="trip">
          <span>TRIP</span>
          <strong>
            <b data-read="trip">0.00</b> km
          </strong>
        </div>
        <button className="cam-row" title="Switch camera (C)" onClick={switchCamera}>
          <Icon name="camera" size={14} />
          {camera === 'Follow' ? 'Follow camera' : 'Free camera'}
          <kbd>C</kbd>
        </button>
      </div>
    </div>
  )
}
export function CommandBar() {
  const diag = useGame((s) => s.diagnostics),
    ready = useGame((s) => s.ready)
  return (
    <footer className="commandbar">
      <div className="live-status">
        <i className="live-dot" />
        {ready ? 'SIMULATION LIVE' : 'INITIALIZING'}
      </div>
      <div className="shortcuts">
        <span>
          <kbd>W A S D</kbd> Move
        </span>
        <span>
          <kbd>SHIFT</kbd> Boost
        </span>
        <span>
          <kbd>SPACE</kbd> Brake
        </span>
        <span>
          <kbd>DRAG</kbd> Look
        </span>
      </div>
      <button
        className="diag-toggle"
        aria-pressed={diag}
        onClick={() => useGame.setState({ diagnostics: !diag })}
      >
        <kbd>H</kbd> Diagnostics
      </button>
      <button className="controls-btn" onClick={() => togglePanel('map')}>
        <Icon name="map" size={15} /> Map
      </button>
      <button className="controls-btn" onClick={() => togglePanel('controls')}>
        <Icon name="keyboard" size={16} /> Controls
      </button>
    </footer>
  )
}

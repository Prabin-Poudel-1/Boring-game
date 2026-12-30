import { touchDevice } from '../config/device'
import { useEffect, useRef, useState } from 'react'
import type { Simulation } from '../engine/Simulation'
import { activities, stops, type Activity, type StopId } from '../gameplay/activities/stops'
import { telemetry, useGame, type Readout } from '../state/game'
import { RouteMap } from './RouteMap'

function Badge({ kind }: { kind: Activity }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === 'archery' ? <>
      <circle cx="11" cy="13" r="9" /><circle cx="11" cy="13" r="5" />
      <path d="M11 13 22 2m-5 5V3m0 4h4" />
    </> : kind === 'water' ? <>
      <path d="M12 2Q5 11 5 14a7 7 0 0 0 14 0Q19 11 12 2ZM8.5 14q0 3 3.5 3.5" />
    </> : <path d="M3 7 12 2l9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M7 5l9 5v4" />}
  </svg>
}

export function StopPrompt({ interact }: { interact: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLElement>(null), hint = useRef<HTMLSpanElement>(null)
  const guide = useGame(s => s.guide), free = useGame(s => s.camera === 'Free')
  useEffect(() => telemetry.subscribe(sample => {
    const site = stops.find(stop => stop.id === (guide ?? sample.nearby))
    const el = button.current!
    el.hidden = !site || free
    if (!site) return
    const here = site.id === sample.nearby
    const dx = site.position.x - sample.vehicleX, dz = site.position.z - sample.vehicleZ
    const bearing = Math.atan2(dx, -dz) - sample.heading
    const arrow = '↑↗→↘↓↙←↖'[(Math.round(bearing * 4 / Math.PI) + 8) % 8]
    const complete = sample.progress.stamps.includes(site.id)
    title.current!.textContent = here ? activities[site.kind] : site.name
    hint.current!.textContent = !here ? arrow + ' ' + Math.round(Math.hypot(dx, dz)) + (touchDevice ? ' m · Map' : ' m · M Map') :
      !sample.parked ? 'Brake to play' : complete ? (touchDevice ? 'Tap to replay' : 'E  Replay') + ' · ✓ Complete' :
      (touchDevice ? 'Tap to play' : 'E  Play') + ' · +Rs ' + site.reward
    el.dataset.play = String(here && sample.parked)
    el.disabled = here && !sample.parked
  }), [guide, free])
  return <button hidden ref={button} className="stop-prompt" onClick={() => {
    if (button.current?.dataset.play === 'true') interact()
    else useGame.setState({ panel: 'map' })
  }}>
    <strong ref={title} /><span ref={hint} />
  </button>
}

export function TrailMap({ engine }: { engine: Simulation | null }) {
  const [sample, setSample] = useState<Readout>()
  const [choice, select] = useState<StopId>()
  const { guide, restoring } = useGame()
  useEffect(() => telemetry.subscribe(setSample), [])
  if (!sample) return null
  const p = sample.progress
  const current = choice ?? guide ?? sample.nearby
  const site = stops.find(s => s.id === current) ?? stops[0]
  const here = site.id === sample.nearby && sample.parked
  const complete = p.stamps.includes(site.id)
  const distance = Math.hypot(site.position.x - sample.vehicleX, site.position.z - sample.vehicleZ)
  const distanceLabel = distance > 1000 ? (distance / 1000).toFixed(1) + ' km' : Math.round(distance) + ' m'
  return <div className="trail-map">
    <div className="atlas">
      <RouteMap full />
      {stops.map(stop => <button key={stop.id} aria-label={stop.name}
        className={'trail-pin ' + stop.kind} title={stop.name + ' · ' + activities[stop.kind]}
        aria-pressed={stop === site} onClick={() => select(stop.id)}
        style={{ left: 50 + stop.position.x / 40.96 + '%', top: 50 + stop.position.z / 40.96 + '%' }}>
        <Badge kind={stop.kind} />
        {p.stamps.includes(stop.id) && <b>✓</b>}
      </button>)}
    </div>
    <div className="trail-directory">
      <div className="stamp-total">Trail stops <b>{p.stamps.length} / {stops.length} complete</b></div>
      <div className="trail-rows">
        {stops.map(stop => <button key={stop.id} onClick={() => select(stop.id)}
          aria-pressed={stop === site} className={stop.kind}>
          <Badge kind={stop.kind} />{stop.name}
          <small>{p.stamps.includes(stop.id) ? '✓' : stop.id === sample.nearby ? 'Here' : 'L' + stop.level}</small>
        </button>)}
      </div>
      <div className="trail-pick">
        <div className="eyebrow">{site.name} · {distanceLabel}</div>
        <strong>{activities[site.kind]}</strong>
        <span>Level {site.level} · {complete ? 'Stamp earned' : 'First win +Rs ' + site.reward}</span>
        {!here && p.active ? <p>Finish or cancel your job to fast travel.</p> :
          <button className="main-action" disabled={restoring} onClick={() => {
            if (here) engine?.interact()
            else void engine?.visit(site.id)
          }}>{restoring ? 'Travelling…' : here ? (complete ? 'Replay' : 'Play here') : 'Travel & play'}</button>}
        {!p.active && (!here || guide) && <button className="guide-btn" disabled={restoring}
          onClick={() => useGame.setState({ guide: guide === site.id ? null : site.id, camera: 'Follow', panel: null })}>
          {guide === site.id ? 'Remove marker' : 'Mark for driving'}
        </button>}
      </div>
    </div>
  </div>
}

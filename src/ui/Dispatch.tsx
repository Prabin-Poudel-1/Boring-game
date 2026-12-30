import { useEffect, useRef, useState } from 'react'
import type { Simulation } from '../engine/Simulation'
import { capacity, prices, type Command } from '../gameplay/missions/Career'
import { destination, directions, rides, jobs, jobFor, type Job } from '../gameplay/missions/routes'
import { telemetry, togglePanel, useGame, type Readout } from '../state/game'
import { Icon } from './Icon'

function distance(metres: number) {
  return metres >= 1000 ? (metres / 1000).toFixed(2) + ' km' : Math.round(metres) + ' m'
}

export function Navigator() {
  const title = useRef<HTMLElement>(null)
  const hint = useRef<HTMLSpanElement>(null)
  const arrow = useRef<HTMLSpanElement>(null)
  const status = useRef<HTMLSpanElement>(null)
  useEffect(() => telemetry.subscribe(s => {
    const p = s.progress
    const nav = p.active && directions(p.active, { x: s.vehicleX, z: s.vehicleZ }, s.heading)
    const passenger = p.active && jobFor(p.active.id)?.kind === 'Passenger'
    const free = useGame.getState().camera === 'Free'
    const empty = p.fuel <= 0
    title.current!.textContent = empty ? 'Request fuel' : nav ? nav.target.name :
      s.notice ? 'Balance Rs ' + p.cash : p.completed === jobs.length ? 'All routes complete' : jobs[p.completed].title
    hint.current!.textContent = empty ? 'Open roadside service' : !nav ? s.notice || 'Choose a job' :
      free ? 'Return to driving view' :
      nav.close ? (passenger ? 'Stop · ' : 'Stop for 1 s · ') + nav.target.action :
      distance(nav.metres) + ' · ' + (nav.metres < 50 ? 'Brake ahead' : nav.onRoute ? nav.target.action : 'Off route')
    arrow.current!.style.transform = 'rotate(' + (nav && !nav.close ? nav.angle : 0) + 'rad)'
    arrow.current!.hidden = !nav || empty || free
    status.current!.textContent = p.fuel.toFixed(2) + ' L · ' + Math.round(p.damage) + '% damage'
    status.current!.classList.toggle('warn', p.fuel < 1 || p.damage > 50)
  }), [])
  return (
    <button className="navigator" onClick={() => togglePanel('jobs')} aria-label="Jobs and service (J)">
      <span className="card-cap"><span><Icon name="layers" size={15} /> JOBS</span><kbd>J</kbd></span>
      <span className="nav-target"><span ref={arrow} hidden>↑</span><strong ref={title} /></span>
      <span className="nav-hint" ref={hint} aria-live="off" />
      <span className="nav-status" ref={status} />
    </button>
  )
}

function RouteSummary({ job }: { job: Job }) {
  return (
    <span className="job-summary">
      <span className="eyebrow">{job.kind} · {distance(Math.abs(job.stops.at(-1)!.s - job.stops[0].s))}</span>
      <strong>{job.title}</strong>
      <span>{job.stops.map(stop => stop.name).join(' → ')}</span>
    </span>
  )
}

export function Dispatch({ engine }: { engine: Simulation | null }) {
  const [sample, setSample] = useState<Readout>()
  // Mounted only in the paused menu. Service commands publish a new snapshot.
  useEffect(() => telemetry.subscribe(setSample), [])
  if (!sample) return null
  const p = sample.progress
  const current = p.active && jobFor(p.active.id)
  const costs = prices(p)
  const fromPlayer = (r: typeof rides[number]) =>
    Math.hypot(r.stops[0].x - sample.vehicleX, r.stops[0].z - sample.vehicleZ)
  const nearest = [...rides].sort((a,b) => fromPlayer(a) - fromPlayer(b))
  const command = (value: Command) => engine?.careerCommand(value)
  const drive = () => useGame.setState({ panel: null, camera: 'Follow' })
  return (
    <div className="dispatch">
      <div className="career-strip">
        <span>{p.completed} / {jobs.length} routes complete</span>
        <strong>Rs {p.cash.toLocaleString('en-US')}</strong>
      </div>
      {sample.notice && <div role="status" className="receipt">{sample.notice}</div>}
      {current && p.active ? (
        <>
          <RouteSummary job={current} />
          {current.kind === 'Passenger' && <p>{p.active.stage ? 'On board' : 'Waiting'} · Rs {current.reward} on arrival</p>}
          <ol className="stops">
            {current.stops.map((stop, i) => (
              <li key={stop.name} aria-current={i === p.active!.stage ? 'step' : undefined}>
                {i < p.active!.stage ? '✓ ' : ''}{stop.action} · {stop.name}
              </li>
            ))}
          </ol>
          <button className="main-action" onClick={drive}>
            Drive to {destination(p.active).name}
          </button>
          <button className="cancel-job" onClick={() => command('cancel')}>{current.kind === 'Passenger' ? 'Cancel ride · No fare' : 'Cancel job'}</button>
        </>
      ) : (
        <div className="job-list">
          {jobs.map((job, i) => (
            <button key={job.id} disabled={i > p.completed} onClick={() => {
              command(job.id)
              drive()
            }}>
              <RouteSummary job={job} />
              <span>{i > p.completed ? 'Locked' : i < p.completed ? 'Replay' : 'Start'}<b>Rs {job.reward}</b></span>
            </button>
          ))}
        </div>
      )}
      {!p.active && <details className="passenger-list">
        <summary>Passenger fares · Nearest pickups first</summary>
        <div className="job-list">
          {nearest.map(ride => <button key={ride.id} onClick={() => { command(ride.id); drive() }}>
            <span className="job-summary">
              <strong>{ride.passenger} · {ride.stops[0].name}</strong>
              <span>To {ride.stops[1].name} · {distance(Math.abs(ride.stops[1].s - ride.stops[0].s))}</span>
            </span>
            <span>{distance(fromPlayer(ride))} away<b>Rs {ride.reward}</b></span>
          </button>)}
        </div>
      </details>}
      <p>{current?.kind === 'Passenger'
        ? 'Park within 14 m and tap the green fare button or press F at both ends. Payment arrives at drop-off.'
        : 'Stop for one second at each job marker. Save progress from the pause menu.'}</p>
      <div className="service">
        <strong>Roadside service</strong>
        <span>{p.fuel.toFixed(2)} / {capacity(p)} L · {Math.round(p.damage)}% damage</span>
      </div>
      <div className="service-actions">
        <button disabled={!costs.fuel || costs.fuel > p.cash} onClick={() => command('fuel')}>
          {costs.fuel ? 'Fill · Rs ' + costs.fuel : 'Tank full'}
        </button>
        <button disabled={!costs.repair || costs.repair > p.cash} onClick={() => command('repair')}>
          {costs.repair ? 'Repair · Rs ' + costs.repair : 'No damage'}
        </button>
        <button disabled={p.tank || costs.tank > p.cash} onClick={() => command('tank')}>
          {p.tank ? '8 L installed' : '8 L tank · Rs ' + costs.tank}
        </button>
      </div>
      {!p.fuel && <button className="main-action" onClick={() => command('reserve')}>Emergency litre · Free</button>}
    </div>
  )
}

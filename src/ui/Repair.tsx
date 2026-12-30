import { useEffect, useState } from 'react'
import type { Simulation } from '../engine/Simulation'
import { engineOutput, prices } from '../gameplay/missions/Career'
import { telemetry, useGame, type Readout } from '../state/game'
import { Icon } from './Icon'

export function Repair({ engine }: { engine: Simulation | null }) {
  const [sample, setSample] = useState<Readout>()
  const [paid, setPaid] = useState(0)
  useEffect(() => telemetry.subscribe(setSample), [])
  if (!sample) return null
  const { progress: p } = sample
  const { repair, patch } = prices(p)
  const condition = Math.floor(100 - p.damage)
  const power = Math.round(engineOutput(p.damage) * 100)
  function fix(action: 'patch' | 'repair') {
    if (engine?.careerCommand(action)) setPaid(value => value + (action === 'patch' ? patch : repair))
  }
  return (
    <div className="repair-shop">
      <div className="repair-summary">
        <span><Icon name="wrench" /> Condition</span>
        <strong>{condition}%</strong>
      </div>
      <progress aria-label="Vehicle condition" max="100" value={condition} />
      <div className="repair-info">
        <span>Engine power <b>{power}%</b></span>
        <span>Balance <b>Rs {p.cash}</b></span>
      </div>
      <p role="status">
        {paid > 0 && <>Paid Rs {paid}. </>}
        {!repair ? (paid ? 'Fully repaired. Ready to drive.' : 'No damage. Your vehicle is ready to drive.')
          : !p.cash ? 'Earn money from a fare or trail stop to pay for repairs.'
          : 'Rs 4 restores 1% condition. A field repair spends up to Rs 100.'}
      </p>
      {repair > 0 && <>
        <button className="main-action" disabled={repair > p.cash} onClick={() => fix('repair')}>
          Full repair · Rs {repair}
        </button>
        {patch > 0 && patch < repair && <button className="return-road" onClick={() => fix('patch')}>
          Field repair · Rs {patch}
        </button>}
      </>}
      <button className={repair ? 'return-road' : 'main-action'} onClick={() => useGame.setState({ panel: null })}>
        <Icon name="play" /> Resume driving
      </button>
    </div>
  )
}

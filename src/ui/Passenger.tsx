import { useEffect, useRef } from 'react'
import { touchDevice } from '../config/device'
import { telemetry, useGame } from '../state/game'
import { Icon } from './Icon'

export function Passenger({ interact }: { interact: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLElement>(null)
  const hint = useRef<HTMLSpanElement>(null)
  const free = useGame(s => s.camera === 'Free')
  useEffect(() => telemetry.subscribe(sample => {
    const el = button.current!
    const offer = sample.passenger
    el.hidden = !offer || free
    if (!offer) return
    const { ride, ready } = offer
    const boarded = sample.progress.active?.stage === 1
    const action = boarded ? 'Drop off ' : 'Pick up '
    el.disabled = !ready
    title.current!.textContent = action + ride.passenger
    hint.current!.textContent = (ready ? ride.stops[1].name : offer.close ? 'Brake to stop' : 'Move closer') +
      ' · Rs ' + ride.reward
  }), [free])
  return <button className="fare-button" ref={button} hidden onClick={interact}>
    <Icon name="passenger" size={19} />
    <span><strong ref={title} /><span ref={hint} /></span>
    {!touchDevice && <kbd>F</kbd>}
  </button>
}

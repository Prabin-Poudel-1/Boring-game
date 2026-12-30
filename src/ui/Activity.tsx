import { hosts } from '../gameplay/characters/residents'
import { useEffect, useRef, useState } from 'react'
import type { Simulation } from '../engine/Simulation'
import { archeryGoal, channels, flow, goods, loadTotals, order, points, rotate, sight,
  type Attempt, type Shot } from '../gameplay/activities/challenges'
import { stops, type Stop } from '../gameplay/activities/stops'
import { telemetry, useGame } from '../state/game'


interface ChallengeProps {
  site: Stop
  submit: (answer: Attempt) => void
  done: boolean
}

function Archery({ site, submit, done }: ChallengeProps) {
  const [shots, setShots] = useState<Shot[]>([])
  const range = useRef<HTMLButtonElement>(null)
  const cursor = useRef<SVGGElement>(null)
  const aim = useRef<Shot>({ x: 128, y: 0 })
  const ended = shots.length === 3
  const total = shots.reduce((n, shot) => n + points(shot), 0)
  useEffect(() => {
    if (ended) return
    let frame: number, elapsed = 0, last = performance.now()
    function move(now: number) {
      elapsed += Math.min(50, now - last) / 1000
      last = now
      const pos = aim.current = sight(elapsed, site.level)
      cursor.current?.setAttribute('transform', 'translate(' + pos.x + ' ' + pos.y + ')')
      frame = requestAnimationFrame(move)
    }
    frame = requestAnimationFrame(now => {
      range.current?.focus({ preventScroll: true })
      move(now)
    })
    return () => cancelAnimationFrame(frame)
  }, [site, ended])
  function shoot() {
    if (ended || done) return
    const next = [...shots, aim.current]
    setShots(next)
    if (next.length === 3) submit({ kind: 'archery', shots: next })
  }
  return <>
    <p>Time each shot as the sight crosses the gold centre. Score {archeryGoal(site.level)} points with three arrows. A bullseye is worth 5.</p>
    <button className="range" onClick={shoot} disabled={ended} aria-label="Shoot arrow"
      ref={range} onKeyDown={e => {
        if (e.code === 'Space') {
          e.preventDefault()
          if (!e.repeat) shoot()
        }
      }}>
      <svg viewBox="-200 -112 400 222" aria-hidden="true">
        <rect x="-200" y="-112" width="400" height="222" fill="#92b8c1" />
        <circle cx="123" cy="-64" r="25" fill="#ffe7ac" />
        <path fill="#718993" d="M-200-18l51-55 29 22 39-46 67 71 92-54 27 25 13-7 82 58V70H-200Z"/>
        <path fill="#e7ede6" d="M-200-18l51-55 29 22 39-46 49 52-45-30 8 20-17-14-19 16 9-16-26 27-28-18Z M32-53l46-27 27 25-26-12-18 15 4-10Z"/>
        <path fill="#476b69" d="M-200-28l145 55L81 5l119-48V90H-200Z"/>
        <path fill="#748655" d="M-200 24Q-105-22 0 24T200 7V110H-200Z"/>
        {[-190, -168, -112, 98, 118, 176, 190].map((x, i) =>
          <path key={x} transform={'translate(' + x + ' ' + (i * 9 % 26) + ')'}
            fill="#294b40" d="M-11 14-5-4H-9L0-31 9-4H5L11 14Z"/>)}
        <path d="M-200 77Q-110 30 25 65T200 47V110H-200Z" fill="#a7a16a"/>
        <path d="M-44 92 0-20 44 92" stroke="#513729" strokeWidth="9" fill="none"/>
        <circle r="74" fill="#392d23"/>
        {['#f4edda', '#263336', '#327b8d', '#ba4739', '#ffca50'].map((fill, i) =>
          <circle key={fill} r={70 - 14 * i} fill={fill} stroke="#27312c" strokeWidth=".6"/>)}
        {shots.map(({ x, y }, i) => <g key={i} transform={'translate(' + x + ' ' + y + ')'}>
          <circle r="4.5" stroke="#fff4cc" fill="#18211f"/>
          <path d="M0 0 13-17l7-3-7 9Z" fill="#202725" stroke="#fff4cc" strokeWidth="1.2"/>
        </g>)}
        {!ended && <g ref={cursor} fill="none">
          {['#16211c', '#ffffff'].map((stroke, i) =>
            <g key={i} stroke={stroke} strokeWidth={i ? 2 : 4}>
              <circle r="10"/><path d="M-17 0H-5M17 0H5M0-17V-5M0 17V5"/>
            </g>)}
        </g>}
      </svg>
    </button>
    <div className="score"><span>{shots.length} / 3 arrows</span>
      <b>{total} pts · Goal {archeryGoal(site.level)}</b><span>{ended ? (done ? 'Qualified' : 'Try again') : 'Space or tap'}</span>
    </div>
    {ended && !done && <button className="main-action" onClick={() => setShots([])}>Shoot again</button>}
  </>
}

function Irrigation({ site, submit, done }: ChallengeProps) {
  const [board, setBoard] = useState(() => channels(site.level))
  const [turns, setTurns] = useState(0)
  const { wet } = flow(board)
  function turn(index: number) {
    const next = board.map((mask, i) => i === index ? rotate(mask) : mask)
    setTurns(turns + 1)
    setBoard(next)
    if (flow(next).solved) submit({ kind: 'water', board: next })
  }
  return <>
    <p>Tap a tile to rotate it clockwise. Carry water from the spring at the top left to the fields at the bottom right.</p>
    <div className="canals" style={{
      gridTemplateColumns: 'repeat(' + (site.level + 2) + ', 1fr)',
      gridTemplateRows: 'repeat(' + (site.level + 2) + ', 1fr)',
    }}>
      {board.map((mask, index) => {
        const ends = ['50 0', '100 50', '50 100', '0 50'].filter((_, i) => mask & (1 << i))
        const d = 'M' + ends[0] + ' Q50 50 ' + ends[1]
        return <button key={index} aria-label={'Turn tile ' + (index + 1)} disabled={done}
          className={wet.has(index) ? 'wet' : ''} onClick={() => turn(index)}>
          <svg viewBox="0 0 100 100" fill="none">
            <path d={d} stroke="#172722" strokeWidth="35"/>
            <path d={d} stroke="currentColor" strokeWidth="23"/>
            {wet.has(index) && <path d={d} stroke="#bcf5ec" strokeWidth="3" strokeDasharray="9 12"/>}
          </svg>
        </button>
      })}
    </div>
    <div className="score"><span>Spring → Fields</span><b>{turns} turns</b></div>
  </>
}

// Simple screen-printed silhouettes for the nine goods at the roadside markets.
const labels = {
  Rice: ['#e9d8aa', 'M4 14h24l-5 12H9ZM6 11Q16-2 26 11Z'],
  Apples: ['#f08e71', 'M16 10C3 3 2 21 11 28L16 27 21 28C30 21 29 3 16 10M16 8Q16 2 24 2Q23 8 16 8'],
  Tea: ['#9bcc97', 'M4 11H23V20Q22 26 13 26Q4 26 4 20ZM23 12H27Q33 20 23 21M10 8Q6 4 10 1M16 8Q12 4 16 1'],
  Salt: ['#b2d6dc', 'M3 24 10 8 14 18 20 4 29 24ZM18 15 20 22 24 22Z'],
  Lentils: ['#e8a762', 'M3 15H29L22 26H10ZM6 12l3-5 4 5M12 7l4-5 4 5M19 12l4-5 3 5'],
  Wool: ['#d8c8e8', 'M5 20Q1 8 15 5Q22 3 27 12ZM7 23 28 15Q29 24 21 26L29 28H15Q10 28 7 23'],
  Millet: ['#f1c769', 'M16 29V9M16 10Q11 5 16 1Q21 5 16 10M16 17Q7 16 7 8Q16 9 16 17M16 24Q7 24 7 17Q16 17 16 24M16 20Q16 11 25 10Q25 18 16 20'],
  Copper: ['#e3a57f', 'M10 5H22L20 11Q31 18 22 27H10Q1 18 12 11ZM8 18H24V20H8Z'],
  Butter: ['#ffe589', 'M3 16 19 7 29 12 13 21ZM3 19 12 23V29L3 25ZM15 23 29 15V21L15 29Z'],
}
function Caravan({ site, submit, done }: ChallengeProps) {
  const [items, setItems] = useState<number[]>([])
  const load = loadTotals(items), goal = order(site.level)
  function toggle(i: number) {
    const next = items.includes(i) ? items.filter(j => j !== i) : [...items, i]
    setItems(next)
    if (next.length === goal.count) submit({ kind: 'market', items: next })
  }
  return <>
    <p>Choose {goal.count} crates weighing exactly {goal.kg} kg. Spend at most Rs {goal.budget} from the caravan’s budget. Tap again to unpack.</p>
    <div className="crates">
      {goods.slice(0, goal.stock).map((item, i) => <button key={i} aria-pressed={items.includes(i)}
        disabled={done} onClick={() => toggle(i)}>
        <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
          <path d={labels[item.name][1]} stroke={labels[item.name][0]} strokeLinejoin="round"
            fill={labels[item.name][0]} fillRule="evenodd" />
        </svg>
        <strong>{item.name}</strong>
        <span>{item.kg} kg · Rs {item.price}</span>
      </button>)}
    </div>
    <div className="score">
      <span>{items.length} / {goal.count} crates</span>
      <b>{load.kg} / {goal.kg} kg</b>
      <span>Rs {load.price} / {goal.budget}</span>
    </div>
    {!done && items.length >= goal.count && <p role="status">{items.length > goal.count ?
      'Unpack a crate.' : load.kg !== goal.kg ? 'Adjust the weight.' : 'Over budget. Try a cheaper load.'}</p>}
  </>
}

export function Activity({ site, engine }: { site: Stop; engine: Simulation | null }) {
  const [reward, setReward] = useState<number>()
  const [stamps, setStamps] = useState<string[]>([])
  useEffect(() => telemetry.subscribe(sample => setStamps(sample.progress.stamps)), [])
  const done = reward !== undefined
  function submit(attempt: Attempt) {
    if (!done) setReward(engine?.finishActivity(attempt))
  }
  const [host, tip] = hosts[site.id]
  const Game = { archery: Archery, water: Irrigation, market: Caravan }[site.kind]
  return <div className="activity">
    <div className="stamp-total">Level {site.level} · {site.name}
      <b>{stamps.includes(site.id) ? '✓ Stamped' : 'First win +Rs ' + site.reward}</b>
    </div>
    {!done && <details className="local-tip">
      <summary>Ask {host} for a tip</summary>
      <p>{tip}</p>
    </details>}
    <Game site={site} done={done} submit={submit} />
    {done && <div className="result" role="status">
      <strong>{reward ? 'Stamp earned · +Rs ' + reward : 'Replay complete'}</strong>
      <span>{stamps.length === stops.length ? 'All nine stops complete!' : stamps.length + ' / ' + stops.length + ' stops complete'}</span>
      <button className="main-action" onClick={() => useGame.setState({ panel: 'map' })}>Explore trail stops</button>
      <button className="return-road" onClick={() => useGame.setState({ panel: null })}>Back to driving</button>
    </div>}
  </div>
}

import { touchDevice } from './config/device'
import { TouchControls } from './ui/TouchControls'
import { createRoot } from 'react-dom/client'
import { useEffect, useRef } from 'react'
import { Simulation } from './engine/Simulation'
import { useGame } from './state/game'
import { Masthead, Hud, CommandBar } from './ui/Hud'
import { Menu } from './ui/Menu'
import './ui/style.css'
import './ui/dispatch.css'
import './ui/trail.css'
import './ui/touch.css'
import { StopPrompt } from './ui/TrailMap'

function App() {
  const canvas = useRef<HTMLCanvasElement>(null),
    speech = useRef<HTMLDivElement>(null),
    engine = useRef<Simulation | null>(null)
  const ready = useGame((s) => s.ready),
    error = useGame((s) => s.error)
  useEffect(() => {
    let mounted = true
    async function start() {
      try {
        engine.current = new Simulation(canvas.current!, speech.current!)
        await engine.current.init()
      } catch (e) {
        if (mounted) {
          console.error(e)
          engine.current?.dispose()
          useGame.setState({ error: e instanceof Error ? e.message : String(e) })
        }
      }
    }
    void start()
    return () => {
      mounted = false
      engine.current?.dispose()
    }
  }, [])
  return (
    <main data-touch={touchDevice || undefined}>
      <Masthead sound={() => void engine.current?.toggleSound()} />
      <div className="world">
        <canvas
          ref={canvas}
          tabIndex={0}
          id="world-view"
          aria-label="Interactive 3D mountain driving environment"
        />
        <div className="world-shade" />
        <div className="local-speech" hidden ref={speech} lang="ne-Latn" role="status" />
        <Hud passenger={() => engine.current?.passenger()} />
        {ready && <StopPrompt interact={() => engine.current?.interact()} />}
        {ready && touchDevice && engine.current && <TouchControls engine={engine.current} />}
        {!ready && (
          <div className="boot">
            <div className="eyebrow">
              <i /> PROJECT HIMALAYA
            </div>
            <h2>{error ? 'Engine unavailable' : 'Opening the pass…'}</h2>
            <p>{error || 'Initializing terrain, physics and graphics'}</p>
            {error && (
              <button className="main-action" onClick={() => location.reload()}>
                Retry
              </button>
            )}
          </div>
        )}
      </div>
      <CommandBar />
      <Menu engine={engine.current} />
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

import { stops, type StopId } from '../gameplay/activities/stops'
import { useEffect, useRef, useState } from 'react'
import { heightAt, riverAt, roads, settlements, landmarks, WORLD_BOUNDS } from '../world/region'
import { field, ramp } from '../world/tiles/field'
import { telemetry, useGame } from '../state/game'
import { destination, jobFor, type Assignment } from '../gameplay/missions/routes'
import { Icon } from './Icon'

const SIZE = 640
let atlas: HTMLCanvasElement | undefined

function buildAtlas() {
  if (atlas) return atlas
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(SIZE, SIZE)
  const block = 4
  for (let y = 0; y < SIZE; y += block) {
    for (let x = 0; x < SIZE; x += block) {
      const wx = WORLD_BOUNDS.minX + (x / SIZE) * 4096
      const wz = WORLD_BOUNDS.minZ + (y / SIZE) * 4096
      const elevation = heightAt(wx, wz)
      const relief = field(wx / 110, wz / 104, 3701) * 0.6 + field(wx / 31, wz / 35, 3717) * 0.4
      const slope =
        Math.hypot(
          heightAt(wx + 16, wz) - heightAt(wx - 16, wz),
          heightAt(wx, wz + 16) - heightAt(wx, wz - 16),
        ) / 32
      const snow = ramp(350, 540, elevation)
      const shade =
        0.82 +
        0.27 * relief -
        0.42 * ramp(0.35, 0.9, slope) +
        0.13 * Math.sin(wx * 0.006 + wz * 0.003)
      const low = [77, 88, 64]
      const high = [134, 143, 125]
      const white = [213, 218, 209]
      const value = (a: number[], b: number[], t: number) => a.map((n, i) => n + (b[i] - n) * t)
      const rgb = value(value(low, high, ramp(100, 350, elevation)), white, snow)
      for (let py = y; py < y + block; py++)
        for (let px = x; px < x + block; px++) {
          const i = (py * SIZE + px) * 4
          pixels.data[i] = rgb[0] * shade
          pixels.data[i + 1] = rgb[1] * shade
          pixels.data[i + 2] = rgb[2] * shade
          pixels.data[i + 3] = 255
        }
    }
  }
  ctx.putImageData(pixels, 0, 0)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let z = -2048; z <= 2048; z += 4) {
    const river = riverAt(z)
    const x = ((river.x - WORLD_BOUNDS.minX) / 4096) * SIZE
    const y = ((z - WORLD_BOUNDS.minZ) / 4096) * SIZE
    if (z === -2048) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.strokeStyle = '#294d4c'
  ctx.lineWidth = 7
  ctx.stroke()
  ctx.strokeStyle = '#8db4ab'
  ctx.lineWidth = 3
  ctx.stroke()
  for (const road of roads) {
    ctx.beginPath()
    road.points.forEach((point, i) => {
      const x = ((point.x - WORLD_BOUNDS.minX) / 4096) * SIZE
      const y = ((point.z - WORLD_BOUNDS.minZ) / 4096) * SIZE
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.strokeStyle = 'rgba(32, 36, 31, .9)'
    ctx.lineWidth = 2.6 + (road.width / 4096) * SIZE
    ctx.stroke()
    ctx.strokeStyle =
      road.kind === 'asphalt' ? '#ead8ae' : road.kind === 'gravel' ? '#d3bd8e' : '#b09a72'
    ctx.lineWidth = road.kind === 'asphalt' ? 2 : 1.4
    ctx.stroke()
  }
  atlas = canvas
  return canvas
}
function xy(x: number, z: number, w: number, h: number, scale: number, cx: number, cz: number) {
  return { x: w / 2 + (x - cx) * scale, y: h / 2 + (z - cz) * scale }
}
function drawMap(
  canvas: HTMLCanvasElement,
  player: { x: number; z: number; heading: number },
  zoom: number,
  full: boolean,
  active: Assignment | null,
  stamps: StopId[],
) {
  const ctx = canvas.getContext('2d')!
  const w = canvas.width,
    h = canvas.height
  ctx.clearRect(0, 0, w, h)
  const map = buildAtlas()
  let scale: number, cx: number, cz: number
  if (full) {
    const square = Math.min(w, h)
    ctx.fillStyle = '#202b27'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(map, (w - square) / 2, (h - square) / 2, square, square)
    scale = square / 4096
    cx = 0
    cz = 0
  } else {
    const spanX = 1400 / zoom,
      spanZ = spanX * (h / w),
      sourceX = (spanX / 4096) * SIZE,
      sourceZ = (spanZ / 4096) * SIZE
    const sx = ((player.x - WORLD_BOUNDS.minX) / 4096) * SIZE
    const sy = ((player.z - WORLD_BOUNDS.minZ) / 4096) * SIZE
    ctx.drawImage(map, sx - sourceX / 2, sy - sourceZ / 2, sourceX, sourceZ, 0, 0, w, h)
    scale = w / spanX
    cx = player.x
    cz = player.z
  }
  if (full) {
    ctx.fillStyle = '#edf0e8'
    ctx.font = '600 25px monospace'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    ctx.fillText('N ↑', w - 20, 20)
  }
  for (const town of settlements) {
    const p = xy(town.x, town.z, w, h, scale, cx, cz)
    if (p.x < -40 || p.y < -25 || p.x > w + 40 || p.y > h + 25) continue
    if (full) {
      ctx.font = 'bold 26px Arial'
      ctx.textAlign = town.x < 0 ? 'left' : 'right'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 6
      ctx.strokeStyle = '#1b2921'
      ctx.fillStyle = '#fff2c9'
      const labelX = p.x + (town.x < 0 ? 61 : -58)
      ctx.strokeText(town.name, labelX, p.y)
      ctx.fillText(town.name, labelX, p.y)
      continue
    }
    ctx.beginPath()
    ctx.arc(p.x, p.y, full ? 6 : 5, 0, Math.PI * 2)
    ctx.fillStyle = '#edc27a'
    ctx.fill()
    ctx.strokeStyle = '#25302b'
    ctx.lineWidth = 2
    ctx.stroke()
    if (scale > 0.55) {
      ctx.fillStyle = '#f3f0e6'
      ctx.font = '600 10px Arial'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(town.name, p.x + 9, p.y - 8)
    }
  }
  for (const landmark of landmarks) {
    const p = xy(landmark.x, landmark.z, w, h, scale, cx, cz)
    if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue
    ctx.beginPath()
    ctx.moveTo(p.x, p.y - 4)
    ctx.lineTo(p.x + 4, p.y)
    ctx.lineTo(p.x, p.y + 4)
    ctx.lineTo(p.x - 4, p.y)
    ctx.closePath()
    ctx.fillStyle = '#d8ded0'
    ctx.fill()
  }
  if (!full) for (const stop of stops) {
    const p = xy(stop.position.x, stop.position.z, w, h, scale, cx, cz)
    if (Math.hypot(p.x - w / 2, p.y - h / 2) < 28) continue
    const marked = useGame.getState().guide === stop.id
    ctx.beginPath()
    ctx.arc(p.x, p.y, marked ? 17 : 12, 0, Math.PI * 2)
    ctx.fillStyle = stamps.includes(stop.id) ? '#94e7bd' : '#ffd180'
    ctx.fill()
    ctx.strokeStyle = '#1d2a27'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#1d2a27'
    ctx.font = 'bold 17px Arial'
    ctx.fillText(stamps.includes(stop.id) ? '✓' : '★', p.x, p.y)
  }
  if (active) {
    const job = jobFor(active.id)!
    const target = destination(active)
    const project = (point: { x: number; z: number }) => xy(point.x, point.z, w, h, scale, cx, cz)
    const first = job.stops[0], last = job.stops.at(-1)!
    const [start,end] = first.s < last.s ? [first,last] : [last,first]
    const from = project(start)
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    for (const point of job.road.points) {
      if (point.s <= start.s || point.s >= end.s) continue
      const at = project(point)
      ctx.lineTo(at.x, at.y)
    }
    const to = project(end)
    ctx.lineTo(to.x, to.y)
    ctx.strokeStyle = '#112d29'
    ctx.lineWidth = 8
    ctx.stroke()
    ctx.strokeStyle = '#82ead3'
    ctx.lineWidth = 4
    ctx.stroke()
    const pin = project(target)
    ctx.beginPath()
    ctx.arc(pin.x, pin.y, 13, 0, Math.PI * 2)
    ctx.lineWidth = 5
    ctx.strokeStyle = '#ffe09c'
    ctx.stroke()
    ctx.restore()
  }
  if (full) {
    const p = xy(player.x, player.z, w, h, scale, 0, 0)
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.rotate(player.heading)
    ctx.scale(2.6, 2.6)
    ctx.beginPath()
    ctx.arc(0, 0, 21, 0, Math.PI * 2)
    ctx.strokeStyle = '#fff5d9'
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, -9)
    ctx.lineTo(6, 7)
    ctx.lineTo(0, 4)
    ctx.lineTo(-6, 7)
    ctx.closePath()
    ctx.fillStyle = '#f6cb7d'
    ctx.fill()
    ctx.restore()
  } else {
    ctx.save()
    ctx.translate(w / 2, h / 2)
    ctx.rotate(player.heading)
    ctx.beginPath()
    ctx.arc(0, 0, 11, 0, Math.PI * 2)
    ctx.fillStyle = '#edbd7438'
    ctx.fill()
    ctx.strokeStyle = '#edbd74'
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, -7)
    ctx.lineTo(5, 5)
    ctx.lineTo(0, 3)
    ctx.lineTo(-5, 5)
    ctx.closePath()
    ctx.fillStyle = '#ffe0a1'
    ctx.fill()
    ctx.restore()
  }
}
export function RouteMap({ full = false }: { full?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null),
    scaleRef = useRef<HTMLElement>(null)
  const [zoom, setZoom] = useState(1)
  const stamps = useRef<StopId[]>([])
  const active = useRef<Assignment | null>(null)
  const player = useRef({ x: 650, z: 1350, heading: 0 })
  useEffect(() => {
    const render = () => ref.current && drawMap(ref.current, player.current, zoom, full, active.current, stamps.current)
    render()
    return telemetry.subscribe((sample) => {
      stamps.current = sample.progress.stamps
      active.current = sample.progress.active
      player.current = { x: sample.x, z: sample.z, heading: sample.viewHeading }
      render()
    })
  }, [zoom, full])
  useEffect(() => {
    const updateScale = () => {
      const width = ref.current?.clientWidth ?? 0,
        span = full ? 4096 : 1400 / zoom,
        metres = full ? 1000 : 100
      if (scaleRef.current) scaleRef.current.style.width = `${(metres * width) / span}px`
    }
    updateScale()
    const observer = new ResizeObserver(updateScale)
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [zoom, full])
  return (
    <div className={full ? 'world-map' : 'mini-map'}>
      <canvas
        ref={ref}
        width={full ? 900 : 444}
        height={full ? 900 : 208}
        aria-label={full ? 'Topographic map of the Himalayan region' : 'Local road map'}
      />
      {!full && (
        <div className="map-zoom">
          <button
            aria-label="Zoom map out"
            onClick={() => setZoom((value) => Math.max(0.65, value * 0.82))}
          >
            −
          </button>
          <button
            aria-label="Zoom map in"
            onClick={() => setZoom((value) => Math.min(2.6, value * 1.22))}
          >
            +
          </button>
          <button
            aria-label="Open full world map"
            onClick={() => useGame.setState({ panel: 'map' })}
          >
            <Icon name="map" size={14} />
          </button>
        </div>
      )}
      <div className="map-scale" aria-label={full ? 'Scale: one kilometre' : 'Scale: one hundred metres'}>
        {full ? '1 km' : '100 m'}<i ref={scaleRef} />
      </div>
      {full && (
        <div className="map-legend">
          <span className="legend-road" />
          Roads <span className="legend-river" />
          Seti River <span className="legend-town" />
          You
        </div>
      )}
    </div>
  )
}

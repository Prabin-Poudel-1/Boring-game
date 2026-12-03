import { useEffect, useRef } from 'react'
import { heightAt, roadCenter } from '../world/landscape'
import { telemetry } from '../state/game'

// Marching squares over the same height function as the engine. Contour tiles
// are baked to a small canvas once. Only the crop and position marker move.
function bakeMap() {
  const map = document.createElement('canvas')
  map.width = 600
  map.height = 720
  const ctx = map.getContext('2d')!,
    ox = 300,
    oz = 480,
    spacing = 6
  ctx.fillStyle = '#263230'
  ctx.fillRect(0, 0, map.width, map.height)
  const at = (x: number, z: number) => heightAt(x - ox, z - oz)
  ctx.lineWidth = 0.85
  for (let z = 0; z < map.height; z += spacing)
    for (let x = 0; x < map.width; x += spacing) {
      const corners = [
        [x, z],
        [x + spacing, z],
        [x + spacing, z + spacing],
        [x, z + spacing],
      ]
      const v = corners.map(([a, b]) => at(a, b))
      for (
        let level = Math.ceil(Math.min(...v) / 1.75) * 1.75;
        level <= Math.max(...v);
        level += 1.75
      ) {
        const points: number[][] = []
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4
          if (v[i] < level === v[j] < level) continue
          const f = (level - v[i]) / (v[j] - v[i])
          points.push([
            corners[i][0] + (corners[j][0] - corners[i][0]) * f,
            corners[i][1] + (corners[j][1] - corners[i][1]) * f,
          ])
        }
        ctx.strokeStyle = level % 7 === 0 ? '#68736a' : '#49594f'
        for (let i = 0; i + 1 < points.length; i += 2) {
          ctx.beginPath()
          ctx.moveTo(points[i][0], points[i][1])
          ctx.lineTo(points[i + 1][0], points[i + 1][1])
          ctx.stroke()
        }
      }
    }
  ctx.beginPath()
  for (let z = -300; z <= 100; z++) {
    const x = ox + roadCenter(z)
    if (z === -300) ctx.moveTo(x, z + oz)
    else ctx.lineTo(x, z + oz)
  }
  ctx.lineWidth = 4
  ctx.strokeStyle = '#172120'
  ctx.stroke()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#eabd66'
  ctx.stroke()
  return map
}
export function RouteMap() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!,
      map = bakeMap()
    const draw = (x: number, z: number, yaw: number) => {
      const w = canvas.width / 2,
        h = canvas.height / 2
      ctx.setTransform(2, 0, 0, 2, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(map, 300 + x - w * 0.48, 480 + z - h * 0.56, w, h, 0, 0, w, h)
      ctx.strokeStyle = 'rgba(213,224,206,.09)'
      ctx.lineWidth = 0.6
      for (let n = 0; n < w; n += 24) {
        ctx.beginPath()
        ctx.moveTo(n, 0)
        ctx.lineTo(n, h)
        ctx.stroke()
      }
      for (let n = 0; n < h; n += 24) {
        ctx.beginPath()
        ctx.moveTo(0, n)
        ctx.lineTo(w, n)
        ctx.stroke()
      }
      ctx.save()
      ctx.translate(w * 0.48, h * 0.56)
      ctx.rotate(yaw)
      ctx.beginPath()
      ctx.arc(0, 0, 12, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(244,179,71,.2)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(244,179,71,.6)'
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, -7)
      ctx.lineTo(5, 5)
      ctx.lineTo(0, 3)
      ctx.lineTo(-5, 5)
      ctx.closePath()
      ctx.fillStyle = '#ffca70'
      ctx.fill()
      ctx.restore()
    }
    draw(roadCenter(0), 0, 0)
    return telemetry.subscribe((s) => draw(s.x, s.z, s.viewHeading))
  }, [])
  return (
    <canvas
      width="444"
      height="208"
      ref={ref}
      aria-label="Local topographic map with road and current position"
    />
  )
}

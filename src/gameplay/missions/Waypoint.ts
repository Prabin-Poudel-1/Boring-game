import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace, type Vector3 } from 'three'
import type { GroundPoint } from '../../world/region'

// A single depth-tested sign, sized for both distant approaches and parked views.
// The viewport owns its texture and material along with the other scene resources.
export function createWaypoint() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.beginPath()
  ctx.moveTo(64, 120)
  ctx.lineTo(27, 70)
  ctx.arc(64, 46, 44, Math.PI * 0.82, Math.PI * 2.18)
  ctx.closePath()
  ctx.fillStyle = '#ffce7c'
  ctx.fill()
  ctx.strokeStyle = '#27322b'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.moveTo(41, 39)
  ctx.lineTo(64, 60)
  ctx.lineTo(87, 39)
  ctx.stroke()
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const sign = new Sprite(new SpriteMaterial({ map, toneMapped: false, depthWrite: false }))
  sign.center.set(0.5, 0)
  sign.visible = false
  return sign
}

export function placeWaypoint(sign: Sprite, point: GroundPoint | undefined, eye: Vector3) {
  sign.visible = false
  if (!point) return
  sign.position.set(point.x, point.y + 2.8, point.z)
  const distance = eye.distanceTo(sign.position)
  if (distance > 320 || distance < 4) return
  sign.visible = true
  sign.scale.setScalar(Math.max(1.1, distance * 0.055))
  sign.material.opacity = Math.min(1, (320 - distance) / 70)
}

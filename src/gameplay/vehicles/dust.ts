import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  PointsMaterial,
  type Scene,
} from 'three'
import { collectDustEmissions } from '../../engine/vehicle/effects'
import type { VehicleTelemetry } from '../../engine/vehicle/types'

const MAX_PARTICLES = 180

export class DustParticles {
  readonly points: Points
  private readonly geometry = new BufferGeometry()
  private readonly material: PointsMaterial
  private readonly positions = new Float32Array(MAX_PARTICLES * 3)
  private readonly colors = new Float32Array(MAX_PARTICLES * 3)
  private readonly velocities = new Float32Array(MAX_PARTICLES * 3)
  private readonly ages = new Float32Array(MAX_PARTICLES)
  private readonly lives = new Float32Array(MAX_PARTICLES)
  private readonly tempColor = new Color()
  private cursor = 0

  constructor(private readonly scene: Scene) {
    this.positions.fill(-9999)
    this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3))
    this.geometry.setAttribute('color', new BufferAttribute(this.colors, 3))
    this.material = new PointsMaterial({
      size: 0.72,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      sizeAttenuation: true,
    })
    this.points = new Points(this.geometry, this.material)
    this.points.frustumCulled = false
    scene.add(this.points)
  }

  private spawn(x: number, y: number, z: number, colorHex: string, intensity: number) {
    const i = this.cursor
    this.cursor = (this.cursor + 1) % MAX_PARTICLES
    const i3 = i * 3
    this.positions[i3] = x + (Math.random() - 0.5) * 0.28
    this.positions[i3 + 1] = y + Math.random() * 0.14
    this.positions[i3 + 2] = z + (Math.random() - 0.5) * 0.28
    this.velocities[i3] = (Math.random() - 0.5) * (0.9 + intensity * 1.4)
    this.velocities[i3 + 1] = 0.55 + Math.random() * (0.8 + intensity)
    this.velocities[i3 + 2] = (Math.random() - 0.5) * (0.9 + intensity * 1.4)
    this.tempColor.set(colorHex)
    this.colors[i3] = this.tempColor.r
    this.colors[i3 + 1] = this.tempColor.g
    this.colors[i3 + 2] = this.tempColor.b
    this.ages[i] = 0
    this.lives[i] = 0.65 + intensity * 0.85
  }

  update(telemetry: VehicleTelemetry, dt: number) {
    const emissions = collectDustEmissions(telemetry)
    for (const item of emissions) {
      if (Math.random() < item.intensity * Math.min(1, dt * 45)) {
        this.spawn(item.x, item.y, item.z, item.color, item.intensity)
      }
    }
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.lives[i] <= 0) continue
      this.ages[i] += dt
      const i3 = i * 3
      if (this.ages[i] >= this.lives[i]) {
        this.lives[i] = 0
        this.positions[i3 + 1] = -9999
        continue
      }
      this.positions[i3] += this.velocities[i3] * dt
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt
      this.velocities[i3] *= Math.max(0, 1 - dt * 1.6)
      this.velocities[i3 + 1] *= Math.max(0, 1 - dt * 0.9)
      this.velocities[i3 + 2] *= Math.max(0, 1 - dt * 1.6)
    }
    ;(this.geometry.attributes.position as BufferAttribute).needsUpdate = true
    ;(this.geometry.attributes.color as BufferAttribute).needsUpdate = true
  }

  clear() {
    this.lives.fill(0)
    for (let i = 0; i < MAX_PARTICLES; i++) this.positions[i * 3 + 1] = -9999
    ;(this.geometry.attributes.position as BufferAttribute).needsUpdate = true
  }

  dispose() {
    this.scene.remove(this.points)
    this.geometry.dispose()
    this.material.dispose()
  }
}

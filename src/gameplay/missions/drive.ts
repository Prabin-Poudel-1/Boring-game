import type { TestWorld, DriveInput } from '../../engine/physics/TestWorld'
import type { Career } from './Career'

export function drive(world: TestWorld, career: Career, input: DriveInput) {
  const before = world.body.linvel()
  const distance = world.distance
  const forward = input.forward * career.power
  world.step({ ...input, forward })
  const velocity = world.body.linvel()
  const deltaV = Math.hypot(velocity.x - before.x, velocity.y - before.y, velocity.z - before.z)
  // Ignore millimetre-scale suspension jitter at rest.
  const travelled = world.distance - distance
  career.tick(
    world.position, Math.hypot(velocity.x, velocity.y, velocity.z), travelled > 0.0005 ? travelled : 0,
    input.brake ? 0 : Math.abs(forward), deltaV,
  )
}

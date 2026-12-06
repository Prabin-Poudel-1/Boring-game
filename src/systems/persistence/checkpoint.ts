import type { Pose } from '../../engine/physics/TestWorld'
import { heightAt, WORLD_BOUNDS } from '../../world/region'

export interface StoredCheckpoint {
  version: number
  pose: Pose
}
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('himalaya-sandbox', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('saves')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
function validPosition(pose: Pose, minimumHeight: number): boolean {
  const bounds = WORLD_BOUNDS
  return (
    [pose.x, pose.y, pose.z, pose.heading, pose.distance].every(Number.isFinite) &&
    pose.x >= bounds.minX &&
    pose.x <= bounds.maxX &&
    pose.z >= bounds.minZ &&
    pose.z <= bounds.maxZ &&
    pose.distance >= 0 &&
    pose.y >= minimumHeight
  )
}
export async function saveCheckpoint(pose: Pose) {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('saves', 'readwrite')
      transaction.objectStore('saves').put({ version: 2, pose }, 'checkpoint')
      transaction.oncomplete = () => resolve()
      transaction.onabort = transaction.onerror = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}
export function normalizeCheckpoint(record: StoredCheckpoint | undefined): Pose | undefined {
  if (!record) return
  const pose = record.pose
  if (!pose || ![1, 2].includes(record.version) || !validPosition(pose, -100))
    throw new Error('Invalid checkpoint')
  if (record.version === 1) {
    // Phase 1 used the same local coordinates but a different, much smaller terrain tile.
    // Preserve location, heading and trip progress, placing the vehicle on Phase 2 terrain.
    const migrated = { ...pose, y: heightAt(pose.x, pose.z) + 0.58 }
    if (!validPosition(migrated, -100)) throw new Error('Invalid legacy checkpoint')
    return migrated
  }
  if (pose.y - heightAt(pose.x, pose.z) > 220) throw new Error('Invalid checkpoint height')
  return pose
}
export async function readCheckpoint(): Promise<Pose | undefined> {
  const db = await openDatabase()
  try {
    const record = await new Promise<StoredCheckpoint | undefined>((resolve, reject) => {
      const request = db.transaction('saves').objectStore('saves').get('checkpoint')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    return normalizeCheckpoint(record)
  } finally {
    db.close()
  }
}

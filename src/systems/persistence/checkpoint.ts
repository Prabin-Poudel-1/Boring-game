import type { Pose } from '../../engine/physics/TestWorld'
import { heightAt, WORLD_BOUNDS } from '../../world/landscape'
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('himalaya-sandbox', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('saves')
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
export async function saveCheckpoint(pose: Pose) {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction('saves', 'readwrite')
      t.objectStore('saves').put({ version: 1, pose }, 'checkpoint')
      t.oncomplete = () => resolve()
      t.onabort = t.onerror = () => reject(t.error)
    })
  } finally {
    db.close()
  }
}
export async function readCheckpoint(): Promise<Pose | undefined> {
  const db = await openDatabase()
  try {
    const record = await new Promise<{ version: number; pose: Pose } | undefined>(
      (resolve, reject) => {
        const r = db.transaction('saves').objectStore('saves').get('checkpoint')
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
      },
    )
    if (!record) return
    const p = record.pose,
      b = WORLD_BOUNDS
    if (
      record.version !== 1 ||
      !p ||
      ![p.x, p.y, p.z, p.heading, p.distance].every(Number.isFinite) ||
      p.x < b.minX ||
      p.x > b.maxX ||
      p.z < b.minZ ||
      p.z > b.maxZ ||
      p.distance < 0 ||
      Math.abs(p.y - heightAt(p.x, p.z)) > 20
    )
      throw new Error('Invalid checkpoint')
    return p
  } finally {
    db.close()
  }
}

import { initialProgress, validateProgress, type Progress } from '../../gameplay/missions/Career'
import type { Pose } from '../../engine/physics/TestWorld'
import type { DriveMode, VehiclePresetId } from '../../engine/vehicle/types'
import { heightAt, WORLD_BOUNDS } from '../../world/region'

const VALID_DRIVE_MODES = new Set<DriveMode>(['2WD', '4WD', '4L'])
const VALID_PRESETS = new Set<VehiclePresetId>(['utility', 'expedition', 'rally'])

export interface StoredCheckpoint {
  version: number
  pose: Pose
  progress?: Progress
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

export async function saveCheckpoint(pose: Pose, progress: Progress) {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('saves', 'readwrite')
      transaction.objectStore('saves').put({ version: 5, pose, progress }, 'checkpoint')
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
  if (!pose || ![1, 2, 3, 4, 5].includes(record.version) || !validPosition(pose, -100))
    throw new Error('Invalid checkpoint')
  if (record.version === 1) {
    const migrated: Pose = {
      ...pose,
      y: heightAt(pose.x, pose.z) + 0.58,
      driveMode: '4WD',
      presetId: 'utility',
    }
    if (!validPosition(migrated, -100)) throw new Error('Invalid legacy checkpoint')
    return migrated
  }
  if (pose.y - heightAt(pose.x, pose.z) > 220) throw new Error('Invalid checkpoint height')
  const driveMode: DriveMode =
    pose.driveMode && VALID_DRIVE_MODES.has(pose.driveMode) ? pose.driveMode : '4WD'
  const presetId: VehiclePresetId =
    pose.presetId && VALID_PRESETS.has(pose.presetId) ? pose.presetId : 'utility'
  return { ...pose, driveMode, presetId }
}

export function decodeSave(record: StoredCheckpoint | undefined) {
  const pose = normalizeCheckpoint(record)
  if (!record || !pose) return
  if (record.version < 4) return { pose, progress: initialProgress() }
  if (!record.progress) throw new Error('Missing career')
  const progress = record.version === 4 ? { ...record.progress, stamps: [] } : record.progress
  return { pose, progress: validateProgress(progress) }
}

export async function readCheckpoint() {
  const db = await openDatabase()
  try {
    const record = await new Promise<StoredCheckpoint | undefined>((resolve, reject) => {
      const request = db.transaction('saves').objectStore('saves').get('checkpoint')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    return decodeSave(record)
  } finally {
    db.close()
  }
}

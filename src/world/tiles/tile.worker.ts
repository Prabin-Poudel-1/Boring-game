import { generateTile } from './generate'
import type { TileRequest, TileResponse } from './types'

interface TileWorkerScope {
  onmessage: ((event: MessageEvent<TileRequest>) => void) | null
  postMessage(message: TileResponse, transfer?: Transferable[]): void
}
const scope = self as unknown as TileWorkerScope
scope.onmessage = (event: MessageEvent<TileRequest>) => {
  const { id, ix, iz, lod } = event.data
  try {
    const data = generateTile(ix, iz, lod)
    const transfer: Transferable[] = [
      data.positions.buffer,
      data.normals.buffer,
      data.colors.buffer,
      data.uvs.buffer,
      data.indices.buffer,
      data.vegetation.pine.buffer,
      data.vegetation.shrub.buffer,
      data.vegetation.grass.buffer,
      data.vegetation.rock.buffer,
    ]
    scope.postMessage({ id, data }, transfer)
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
}

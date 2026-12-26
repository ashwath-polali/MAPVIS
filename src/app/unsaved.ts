import type { Spot } from '../../server/client.ts'
import type { Was } from './parts.ts'

/** work the server doesn't have yet. it stays in this browser, so a closed lid or a dead wifi costs nothing */
export interface Unsaved { base: number; files: Record<string, string | Blob | null>; spots: Spot[] | null; /** the sums of everything that went out without an answer */ sent?: Sums[]; /** how the island was before he changed something */ was?: Was; /** and the drawing and the idea of back then */ old?: Record<string, Blob> }
/** the sha256 of each file, and nothing for one that was taken away */
export type Sums = Record<string, string>

const BOX = 'unsaved'
let shelf: Promise<IDBDatabase> | undefined

const open = () => (shelf ??= new Promise((ok, no) => {
  const r = indexedDB.open('mapvis', 1)
  r.onupgradeneeded = () => r.result.createObjectStore(BOX)
  r.onsuccess = () => ok(r.result)
  r.onerror = () => no(r.error)
}))

async function box<T>(how: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await open()
    return await new Promise<T>((ok, no) => {
      const r = f(db.transaction(BOX, how).objectStore(BOX))
      r.onsuccess = () => ok(r.result)
      r.onerror = () => no(r.error)
    })
  } catch {
    // a browser that keeps nothing still saves to the server
    return undefined
  }
}

export const unsaved = (key: string) => box<Unsaved | undefined>('readonly', (s) => s.get(key))
export const keepUnsaved = (key: string, u: Unsaved) => box('readwrite', (s) => s.put(u, key))
export const forgetUnsaved = (key: string) => box('readwrite', (s) => s.delete(key))

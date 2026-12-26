import type { Plan } from '../blocks/plan.ts'

/** everything undo and redo can go to, also after the page was closed */
export interface Past { tab: string; when: number; before: Plan[]; plan: Plan; after: Plan[] }

// the name has to be another one than the frame's, or the first one of them to open it leaves no place for the other
const open = () => new Promise<IDBDatabase>((yes, no) => {
  const q = indexedDB.open('mapvis past', 1)
  q.onupgradeneeded = () => q.result.createObjectStore('past', { keyPath: 'tab' })
  q.onsuccess = () => yes(q.result)
  q.onerror = () => no(q.error)
})
const ask = <T>(q: IDBRequest<T>) => new Promise<T>((yes, no) => {
  q.onsuccess = () => yes(q.result)
  q.onerror = () => no(q.error)
})

/** the page he is on. undo on one page never takes back what he did on another one */
const way = () => location.pathname.split('/').pop() ?? ''

/** a browser that doesn't allow this only loses undo after a reload, and never the island */
export async function savePast(p: Past) {
  try {
    const shelf = (await open()).transaction('past', 'readwrite').objectStore('past')
    await ask(shelf.put({ ...p, way: way() }))
    const all = (await ask(shelf.getAll())) as Past[]
    for (const old of all.sort((a, b) => b.when - a.when).slice(5)) shelf.delete(old.tab)
  } catch (e) {
    console.warn(e)
  }
}

export async function loadPast(tab: string): Promise<Past | null> {
  try {
    const p = (await ask((await open()).transaction('past').objectStore('past').get(tab))) as (Past & { way?: string }) | undefined
    return p && (p.way ?? way()) === way() ? p : null
  } catch {
    return null
  }
}

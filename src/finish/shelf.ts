// how far python got with an island. it stays in this browser, so a page that was closed goes on there, and a new stroke on the floor a day later doesn't start over

const WEEK = 7 * 24 * 3600e3
let shelf: Promise<IDBDatabase> | undefined
const open = () => (shelf ??= new Promise((ok, no) => {
  const r = indexedDB.open('mapvis-work', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('work')
  r.onsuccess = () => ok(r.result)
  r.onerror = () => no(r.error)
}))
const done = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
type Work = { key: string; at: number; state: Blob }

let line: Promise<unknown> = Promise.resolve()
/** key says out of what it was made. a browser that keeps nothing just starts over */
export function keepWork(id: string, key: string, state: Uint8Array<ArrayBuffer>) {
  line = line.then(async () => {
    // about 40 MB, and a tenth of that when it's zipped
    const zip = await new Response(new Blob([state]).stream().pipeThrough(new CompressionStream('gzip'))).blob(), s = (await open()).transaction('work', 'readwrite').objectStore('work'), all = await done(s.getAllKeys())
    for (const k of all) if (Date.now() - ((await done(s.get(k))) as Work).at > WEEK) s.delete(k)
    await done(s.put({ key, at: Date.now(), state: zip } satisfies Work, id))
  }).catch((e) => console.warn('the work of python stays only on this page', e))
}
export async function workOf(id: string, key: string): Promise<Blob | null> {
  try {
    const w = (await done((await open()).transaction('work').objectStore('work').get(id))) as Work | undefined
    return w?.key === key ? w.state : null
  } catch {
    return null
  }
}

let worker: Worker | undefined, last = 0
const asks = new Map<number, (pic: Blob | null) => void>()

function start(): Worker {
  const w = new Worker(new URL('./small.worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = ({ data: [no, pic] }: MessageEvent<[number, Blob | null]>) => asks.get(no)?.(pic)
  w.onerror = () => { worker = undefined; for (const done of [...asks.values()]) done(null) }
  return w
}

/** the picture of an island for the lists: the painting when there is one, and the drawing until then. another thread makes it, and it's null when that takes longer than somebody wants to wait */
export function smallOf(painting: Blob | null, plan: string | null, most = 60_000): Promise<Blob | null> {
  if (!painting && !plan) return Promise.resolve(null)
  worker ??= start()
  return new Promise((ok) => {
    const no = ++last, late = setTimeout(() => done(null), most), done = (pic: Blob | null) => { clearTimeout(late); asks.delete(no); ok(pic) }
    asks.set(no, done)
    worker!.postMessage([no, painting, plan])
  })
}

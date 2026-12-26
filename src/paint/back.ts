import type { Job } from '../../server/client.ts'
import { read } from '../blocks/file.ts'
import { unwritten, type Guide } from './letters.ts'
import type { Ask } from './letters.worker.ts'
import type { Pix } from './pics.ts'

// what goes back onto a painting after it came in, before anybody sees it

let helper: Worker | undefined, no = 0
const waits = new Map<number, (d: Uint8ClampedArray<ArrayBuffer> | null) => void>()
/** the painting with the words somebody wrote on his island. it's the same picture when there are none */
export async function wordsOn(p: Pix, job: Pick<Job, 'what' | 'from'>): Promise<Pix> {
  if (job.what !== 'island' || !job.from['plan.json']) return p
  const [plan, guide] = await Promise.all(['plan.json', 'guide.json'].map((n) => (job.from[n] ? fetch(job.from[n].url).then((r) => (r.ok ? r.text() : '')) : ''))), own = plan ? read(plan) : null
  if (!own || !unwritten(own)) return p
  const w = (helper ??= Object.assign(new Worker(new URL('./letters.worker.ts', import.meta.url), { type: 'module' }), { onmessage: ({ data }: MessageEvent<{ no: number; data: Uint8ClampedArray<ArrayBuffer> | null }>) => { waits.get(data.no)?.(data.data); waits.delete(data.no) }, onerror: () => { for (const f of waits.values()) f(null); waits.clear(); helper = undefined } }))
  const got = await new Promise<Uint8ClampedArray<ArrayBuffer> | null>((ok) => { waits.set(++no, ok); w.postMessage({ no, width: p.width, height: p.height, data: p.data as Uint8ClampedArray<ArrayBuffer>, plan, guide: JSON.parse(guide || 'null') as Guide } satisfies Ask) })
  return got ? new ImageData(got, p.width, p.height) : p
}

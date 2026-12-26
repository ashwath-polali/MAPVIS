import type { Job } from '../../server/client.ts'
import { read } from '../blocks/file.ts'
import { unwritten, type Guide } from './letters.ts'
import type { Ask } from './letters.worker.ts'
import { extras, saidOf, without, type Extra, type Said } from './extra.ts'
import { cutOut, pixOf, type Pix } from './pics.ts'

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

const found = new WeakMap<Pix, Extra[]>(), bared = new WeakMap<Pix, Map<string, Pix>>()
/** what's on a painting that nobody drew, once somebody looked for it */
export const foundOn = (cut: Pix): Extra[] => found.get(cut) ?? []
/** looks for what nobody drew on a painting without its sea. it's the same painting afterwards, because somebody gets asked first */
export async function withExtras(cut: Pix, job: Pick<Job, 'what' | 'from'>): Promise<Pix> {
  const drawing = job.what === 'island' && job.from['guide.png']
  if (drawing) found.set(cut, extras(cut, await pixOf(drawing.url)))
  return cut
}
/** the same painting without what somebody took out. it's the same picture every time, so nothing gets painted twice */
export function cleared(cut: Pix, said: Said[string]): Pix {
  const gone = foundOn(cut).filter((e) => saidOf(said, e)), key = gone.map((e) => e.box).join('|'), all = bared.get(cut) ?? new Map<string, Pix>()
  if (!gone.length) return cut
  if (!all.has(key)) bared.set(cut, all.set(key, new ImageData(without(cut, gone)!, cut.width, cut.height)))
  return all.get(key)!
}
/** and the whole painting, the way it gets kept: the flat blue of the sea is where those things were */
export async function takenOut(p: Pix, job: Pick<Job, 'what' | 'from'>, said: Said[string]): Promise<Pix> {
  if (!said.some((s) => s.out)) return p
  const d = without(p, foundOn(await withExtras(cutOut(p), job)).filter((e) => saidOf(said, e)))
  return d ? new ImageData(d, p.width, p.height) : p
}

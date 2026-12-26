import { PAPER, both, isEmpty } from '../blocks/draw/space.ts'
import type { Rect } from '../blocks/draw/space.ts'
import type { ShotAsk } from './shot.worker.ts'

let worker: Worker | null = null, count = 0
const waits = new Map<number, (pic: string) => void>()

/** a small picture of what's on the paper, made by a helper */
export function shot(pixels: Uint8ClampedArray, bounds: Rect, wide: number, high: number, then: (pic: string) => void) {
  const b = both(bounds, { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.h })
  if (isEmpty(b)) return then('')
  if (!worker) {
    worker = new Worker(new URL('./shot.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data: [no, pic] }: MessageEvent<[number, string]>) => (waits.get(no)?.(pic), waits.delete(no))
  }
  const w = b.x1 - b.x0, h = b.y1 - b.y0, all = new Uint32Array(pixels.buffer), out = new Uint32Array(w * h), ask: ShotAsk = { no: ++count, w, h, wide, high, rgba: out.buffer }
  for (let y = 0; y < h; y++) out.set(all.subarray((b.y0 + y) * PAPER.w + b.x0, (b.y0 + y) * PAPER.w + b.x1), y * w)
  waits.set(ask.no, then)
  worker.postMessage(ask, [ask.rgba])
}

import { PAPER, around, isEmpty, nothing } from './draw/space.ts'
import type { Drawing } from './drawing.ts'

/** the pixels round what can be seen of some blocks, every one once and row after row. what stands on them doesn't get a line of its own */
export function edgeOf(d: Drawing, which: number[]): number[] {
  const mine = new Set(which.map((i) => d.blocks[i]?.who)), { who, part } = d.sheet, out: number[] = [], W = PAPER.w
  let r = nothing()
  for (const p of [...d.pieces, ...d.floors]) if (mine.has(p.who)) r = around(r, p.s)
  if (isEmpty(r)) return out
  const x0 = Math.max(1, r.x0 - 1), y0 = Math.max(1, r.y0 - 1), x1 = Math.min(W - 1, r.x1 + 1), y1 = Math.min(PAPER.h - 1, r.y1 + 1), w = x1 - x0 + 2, h = y1 - y0 + 2
  if (x1 <= x0 || y1 <= y0) return out
  // first which pixels are his, so nobody has to ask that five times for every one of them
  const on = new Uint8Array(w * h)
  for (let y = 0, last = NaN, his = false; y < h; y++)
    for (let x = 0, i = (y0 - 1 + y) * W + x0 - 1, k = y * w; x < w; x++, i++, k++) {
      if (!part[i]) continue
      if (who[i] !== last) his = mine.has((last = who[i]))
      if (his) on[k] = 1
    }
  // everything the outside reaches. a flower in the middle of the lawn isn't an edge of the lawn, but the sea in the middle of a ring is one
  const left = new Int32Array(w * h), go = (k: number) => { if (!on[k]) (on[k] = 2), (left[many++] = k) }
  let many = 0
  for (let x = 0; x < w; x++) go(x), go((h - 1) * w + x)
  for (let y = 0; y < h; y++) go(y * w), go(y * w + w - 1)
  while (many) { const k = left[--many], x = k % w; if (x) go(k - 1); if (x < w - 1) go(k + 1); if (k >= w) go(k - w); if (k < w * (h - 1)) go(k + w) }
  for (let y = 1; y < h - 1; y++)
    for (let x = 1, k = y * w + 1, i = (y0 - 1 + y) * W + x0; x < w - 1; x++, k++, i++) if (on[k] !== 1 && (on[k] || !part[i]) && (on[k - 1] === 1 || on[k + 1] === 1 || on[k - w] === 1 || on[k + w] === 1)) out.push(i)
  return out
}

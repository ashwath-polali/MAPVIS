import { SKY, Wrong } from './draw/colors.ts'
import { even } from './draw/lines.ts'
import { PAPER, both, isEmpty } from './draw/space.ts'
import type { Drawing } from './drawing.ts'
import type { Plan } from './plan.ts'
import type { Rect } from './draw/space.ts'

export const SHEET: [number, number] = [688, 384]
export const BIG: [number, number][] = [[512, 512], [560, 464], [600, 432], [640, 408], SHEET, [464, 560], [432, 600]]
export const GAP = 8
/** the painter does this many pixels at once, however long or tall they lie */
export const MOST = SHEET[0] * SHEET[1]
/** a dock may stick out of the paper of a painted island this far */
const OUT = 24

export interface Picture { w: number; h: number; rgba: Uint8ClampedArray; origin: [number, number] }

/** the pixels something is drawn on */
export function inked(d: Drawing): Rect {
  const { part } = d.sheet, b = both(d.bounds, { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.h }), some = (y: number, x0: number, x1: number) => { for (let i = y * PAPER.w + x0, z = y * PAPER.w + x1; i < z; i++) if (part[i] !== 0) return i - y * PAPER.w; return -1 }
  let { y0, y1 } = b, x0 = b.x1, x1 = b.x0
  while (y0 < y1 && some(y0, b.x0, b.x1) < 0) y0++
  while (y1 > y0 && some(y1 - 1, b.x0, b.x1) < 0) y1--
  if (isEmpty(b) || y1 <= y0) return { x0: PAPER.w, y0: PAPER.h, x1: 0, y1: 0 }
  // from both sides, and only up to where something was found already
  for (let y = y0; y < y1; y++) {
    const x = some(y, b.x0, x0)
    if (x >= 0) x0 = x
    for (let i = b.x1 - 1; i >= x1; i--) if (part[y * PAPER.w + i] !== 0) { x1 = i + 1; break }
  }
  return { x0, y0, x1, y1 }
}

export function paperFor(r: Rect, small: boolean): [number, number] {
  const w = r.x1 - r.x0, h = r.y1 - r.y0, papers = small ? ([[SHEET[0] / 2 + 70, SHEET[1]]] as [number, number][]) : BIG
  let size = papers.find(([a, b]) => w <= a - GAP * 2 && h <= b - GAP * 2)
  // an island that misses all of them by a hair gets a paper that's cut for it
  const [a, b] = [w, h].map((n) => 2 * Math.ceil(n / 2) + GAP * 2)
  if (!size && !small && a * b <= MOST && Math.max(a, b) <= SHEET[0]) size = [a, b]
  if (!size) throw new Wrong(`the island comes out ${w} by ${h} pixels and there is room for ${papers.map(([a, b]) => `${a - GAP * 2} by ${b - GAP * 2}`).join(' or ')}. make it smaller${small ? ', or make its size big' : ''}`)
  return small ? [Math.floor((w + GAP * 2 + 1) / 2) * 2, size[1]] : size
}

/** the paper an island was painted on already. somebody who makes it much bigger needs another one */
export function ownPaper({ origin, paper = BIG[0] }: Plan, r: Rect) {
  if (!origin) return null
  const x = PAPER.cx - origin[0], y = PAPER.cy - origin[1]
  return r.x0 >= x - OUT && r.y0 >= y - OUT && r.x1 <= x + paper[0] + OUT && r.y1 <= y + paper[1] + OUT ? { size: paper, origin } : null
}

/** how many times too big an island is for one painting, and in which way. nothing when it fits */
export function tooBig(d: Drawing): { times: number; how: 'wide' | 'tall' | 'big' } | null {
  const r = inked(d), w = r.x1 - r.x0, h = r.y1 - r.y0, small = d.plan.size === 'small', gap = GAP * 2
  if (w <= 0 || ownPaper(d.plan, r)) return null
  // so many times smaller, the paper that's cut for it has as many pixels as the painter can do
  const p = GAP * (w + h), all = (w * h) / (Math.sqrt(p * p + w * h * (MOST - gap * gap)) - p), wide = w / ((small ? SHEET[0] / 2 + 70 : SHEET[0]) - gap), tall = h / ((small ? SHEET[1] : SHEET[0]) - gap)
  const times = Math.max(small ? 0 : all, wide, tall)
  try { paperFor(r, small); return null } catch { return { times: Math.max(times, 1.001), how: times === wide ? 'wide' : times === tall ? 'tall' : 'big' } }
}

/** how many pixels are left over an island on its painting */
export function roomUp(d: Drawing): number {
  const r = inked(d), own = ownPaper(d.plan, r), w = 2 * Math.ceil((r.x1 - r.x0) / 2) + GAP * 2
  return own ? r.y0 - PAPER.cy + own.origin[1] : (d.plan.size === 'small' ? SHEET[1] : Math.min(SHEET[0], Math.floor(MOST / w))) - GAP * 2 - (r.y1 - r.y0)
}

/** the drawing the painter gets, on its own paper */
export function picture(d: Drawing, back: readonly number[] | null = SKY): Picture {
  const { plan } = d, r = inked(d), own = ownPaper(plan, r)
  let size: [number, number], origin: [number, number]
  if (own) ({ size, origin } = own)
  else {
    size = paperFor(r, plan.size === 'small')
    origin = [even(PAPER.cx - (r.x0 + r.x1) / 2 + size[0] / 2), even(PAPER.cy - (r.y0 + r.y1) / 2 + size[1] / 2)]
  }
  const [w, h] = size, rgba = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const px = x - origin[0] + PAPER.cx, py = y - origin[1] + PAPER.cy, q = 4 * (y * w + x), p = 4 * (py * PAPER.w + px)
      const on = px >= 0 && py >= 0 && px < PAPER.w && py < PAPER.h && d.pixels[p + 3] > 0
      if (on) for (let z = 0; z < 4; z++) rgba[q + z] = d.pixels[p + z]
      else if (back) {
        for (let z = 0; z < 3; z++) rgba[q + z] = back[z]
        rgba[q + 3] = 255
      }
    }
  return { w, h, rgba, origin }
}

/** a part of the paper made so small that it fits in a box. every new pixel is the middle of the ones it stands for */
export function shrunk(pixels: Uint8ClampedArray, r: Rect, w: number, h: number, wide = PAPER.w): { w: number; h: number; rgba: Uint8ClampedArray<ArrayBuffer> } {
  const rw = r.x1 - r.x0, rh = r.y1 - r.y0, k = Math.max(1, rw / w, rh / h), nw = Math.ceil(rw / k), nh = Math.ceil(rh / k), sum = new Float32Array(nw * nh * 4), many = new Float32Array(nw * nh), rgba = new Uint8ClampedArray(nw * nh * 4)
  for (let y = 0; y < rh; y++)
    for (let x = 0; x < rw; x++) {
      const p = 4 * ((r.y0 + y) * wide + r.x0 + x), q = Math.floor(y / k) * nw + Math.floor(x / k), a = pixels[p + 3]
      many[q]++
      sum[4 * q] += pixels[p] * a
      sum[4 * q + 1] += pixels[p + 1] * a
      sum[4 * q + 2] += pixels[p + 2] * a
      sum[4 * q + 3] += a
    }
  for (let q = 0; q < many.length; q++) {
    const a = sum[4 * q + 3]
    if (!a) continue
    for (let z = 0; z < 3; z++) rgba[4 * q + z] = sum[4 * q + z] / a
    rgba[4 * q + 3] = a / many[q]
  }
  return { w: nw, h: nh, rgba }
}

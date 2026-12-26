import type { Rect } from './draw/space.ts'
import { GAP, MOST, SHEET } from './picture.ts'

/** the painting round an island: its edge in pixels of the paper, where something sticks out, and if there's only a little left */
export interface Room { box: Rect; over: boolean; near: boolean }

/** six steps. a small tree is that high */
const CLOSE = 48
const [LONG, HALF] = [SHEET[0] - GAP * 2, { w: SHEET[0] / 2 + 70 - GAP * 2, h: SHEET[1] - GAP * 2 }]

/** how high an island can be that is so wide, or how wide when it is so high */
export const most = (n: number) => Math.min(LONG, 2 * Math.floor(MOST / (2 * Math.ceil(n / 2) + GAP * 2) / 2) - GAP * 2)

/** how much of one painting is used, from 0 to 1. more than 1 is too big */
export function usedOf(r: Rect, small = false): { part: number; near: boolean } {
  const w = Math.max(0, r.x1 - r.x0), h = Math.max(0, r.y1 - r.y0)
  if (!w || !h) return { part: 0, near: false }
  const part = small ? Math.max(w / HALF.w, h / HALF.h) : Math.max(w / LONG, h / LONG, ((w + GAP * 2) * (h + GAP * 2)) / MOST)
  return { part, near: part > 0.88 }
}

/** the painter can do so many pixels at once, so a wide island can't be as high as a slim one. the edge stays away from its sides for as long as it can */
export function roomFor(r: Rect, small = false): Room {
  const w = r.x1 - r.x0, h = r.y1 - r.y0, mid = (r.x0 + r.x1) / 2
  const wide = small ? HALF.w : Math.min(LONG, Math.max(w, Math.min(w + CLOSE, most(h)))), high = small ? HALF.h : most(wide)
  const left = Math.min((small ? HALF.h : most(w)) - h, (small ? HALF.w : LONG) - w)
  return { box: { x0: mid - wide / 2, x1: mid + wide / 2, y0: r.y1 - high, y1: r.y1 }, over: w > wide || h > high, near: left < CLOSE }
}
